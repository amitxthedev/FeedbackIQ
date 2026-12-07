package com.feedbackiq.service;

import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.IssueGroup;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.domain.enums.IssueStatus;
import com.feedbackiq.domain.enums.Priority;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.IssueGroupRepository;
import com.feedbackiq.repository.ProductRepository;
import com.feedbackiq.util.TextUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class IssueGroupService {

    private static final Logger log = LoggerFactory.getLogger(IssueGroupService.class);

    private final FeedbackRepository feedbackRepository;
    private final IssueGroupRepository issueGroupRepository;
    private final ProductRepository productRepository;
    private final TextSimilarityService similarityService;
    private final FeedbackMapper feedbackMapper;
    private final ProductAccessService productAccessService;

    public IssueGroupService(FeedbackRepository feedbackRepository, IssueGroupRepository issueGroupRepository,
                             ProductRepository productRepository, TextSimilarityService similarityService,
                             FeedbackMapper feedbackMapper, ProductAccessService productAccessService) {
        this.feedbackRepository = feedbackRepository;
        this.issueGroupRepository = issueGroupRepository;
        this.productRepository = productRepository;
        this.similarityService = similarityService;
        this.feedbackMapper = feedbackMapper;
        this.productAccessService = productAccessService;
    }

    /**
     * Rebuilds recurring issue groups for a product. Grouping uses the analysed category + topic
     * as a stable semantic key and computes a documented priority score from frequency, negative
     * context, severity and recency. Text-similarity clustering is exposed separately through the
     * duplicate-complaint endpoint.
     */
    @Transactional
    public AnalyticsDtos.RebuildIssuesResult rebuild(Long productId) {
        long start = System.currentTimeMillis();
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new NotFoundException("Product not found"));
        List<Feedback> complaints = feedbackRepository.findByProductIdOrderBySubmittedAtDesc(
                        productId, PageRequest.of(0, 5000)).stream()
                .filter(feedback -> feedback.getStatus() == FeedbackStatus.ANALYZED)
                .filter(feedback -> feedback.getSentiment() == Sentiment.NEGATIVE
                        || feedback.getSentiment() == Sentiment.NEUTRAL)
                .filter(feedback -> feedback.getCategory() != FeedbackCategory.FEATURE_REQUEST)
                .toList();

        Map<String, List<Feedback>> buckets = new LinkedHashMap<>();
        for (Feedback feedback : complaints) {
            if (feedback.getTopic() == null || feedback.getTopic().isBlank()) {
                continue;
            }
            String key = (feedback.getCategory() == null ? "OTHER" : feedback.getCategory().name())
                    + "|" + feedback.getTopic().trim().toLowerCase(Locale.ROOT);
            buckets.computeIfAbsent(key, k -> new ArrayList<>()).add(feedback);
        }

        Map<String, IssueGroup> existing = issueGroupRepository
                .findByProductIdOrderByPriorityScoreDescLastSeenAtDesc(productId).stream()
                .collect(Collectors.toMap(IssueGroup::getNormalizedTitle, group -> group, (a, b) -> a, LinkedHashMap::new));
        feedbackRepository.clearIssueGroups(productId);

        Map<String, IssueGroup> active = new LinkedHashMap<>();
        int feedbackGrouped = 0;
        int created = 0;
        int updated = 0;
        Instant now = Instant.now();
        for (Map.Entry<String, List<Feedback>> entry : buckets.entrySet()) {
            List<Feedback> members = entry.getValue();
            boolean severe = members.stream().anyMatch(feedback -> feedback.getSeverity() == Severity.HIGH
                    || feedback.getSeverity() == Severity.CRITICAL);
            if (members.size() < 2 && !severe) {
                continue;
            }
            String topic = mostCommonTopic(members);
            FeedbackCategory category = members.stream().map(Feedback::getCategory)
                    .filter(java.util.Objects::nonNull)
                    .findFirst().orElse(FeedbackCategory.OTHER);
            String normalized = normalizeTitle(category, topic);
            IssueGroup group = existing.get(normalized);
            boolean isNew = group == null;
            if (group == null) {
                group = new IssueGroup();
                group.setProduct(product);
                group.setStatus(IssueStatus.OPEN);
                created++;
            } else {
                updated++;
            }
            long negative = members.stream().filter(f -> f.getSentiment() == Sentiment.NEGATIVE).count();
            double avgSeverity = members.stream()
                    .mapToInt(f -> severityWeight(f.getSeverity())).average().orElse(1.0);
            Severity dominant = dominantSeverity(members);
            Instant firstSeen = members.stream().map(Feedback::getSubmittedAt)
                    .min(Comparator.naturalOrder()).orElse(now);
            Instant lastSeen = members.stream().map(Feedback::getSubmittedAt)
                    .max(Comparator.naturalOrder()).orElse(now);
            double priorityScore = priorityScore(members.size(), negative, avgSeverity, lastSeen, now);
            group.setTitle(topic);
            group.setNormalizedTitle(normalized);
            group.setDescription(buildDescription(topic, members.size(), negative));
            group.setCategory(category);
            group.setPriority(priorityFor(priorityScore));
            group.setPriorityScore(round(priorityScore));
            group.setFeedbackCount(members.size());
            group.setNegativeCount(negative);
            group.setAvgSeverity(round(avgSeverity));
            group.setDominantSeverity(dominant);
            group.setFirstSeenAt(firstSeen);
            group.setLastSeenAt(lastSeen);
            group = issueGroupRepository.save(group);
            active.put(normalized, group);
            for (Feedback feedback : members) {
                feedback.setIssueGroup(group);
            }
            feedbackRepository.saveAll(members);
            feedbackGrouped += members.size();
            if (isNew && group.getPriority() == Priority.CRITICAL) {
                log.info("Critical issue group detected for product {}: {}", productId, group.getTitle());
            }
        }

        int archived = 0;
        for (Map.Entry<String, IssueGroup> entry : existing.entrySet()) {
            if (!active.containsKey(entry.getKey()) && entry.getValue().getStatus() == IssueStatus.OPEN) {
                issueGroupRepository.delete(entry.getValue());
                archived++;
            }
        }
        long elapsed = System.currentTimeMillis() - start;
        log.info("Issue rebuild product={} groups={} created={} updated={} feedback={} staleRemoved={} in {} ms",
                productId, active.size(), created, updated, feedbackGrouped, archived, elapsed);
        return new AnalyticsDtos.RebuildIssuesResult(created, updated, feedbackGrouped, archived, elapsed);
    }

    @Transactional(readOnly = true)
    public List<AnalyticsDtos.IssueDto> list(Long productId) {
        productAccessService.requireProduct(productId);
        return issueGroupRepository.findByProductIdOrderByPriorityScoreDescLastSeenAtDesc(productId).stream()
                .map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.IssueDetailDto detail(Long productId, Long issueId) {
        productAccessService.requireProduct(productId);
        IssueGroup group = issueGroupRepository.findByIdAndProductId(issueId, productId)
                .orElseThrow(() -> new NotFoundException("Issue group not found"));
        List<Feedback> feedback = feedbackRepository.findByProductIdOrderBySubmittedAtDesc(
                productId, PageRequest.of(0, 5000)).stream()
                .filter(item -> item.getIssueGroup() != null && item.getIssueGroup().getId().equals(issueId))
                .limit(100)
                .toList();
        return new AnalyticsDtos.IssueDetailDto(toDto(group),
                feedback.stream().map(item -> feedbackMapper.toDto(item, true)).toList(),
                topPhrases(feedback));
    }

    @Transactional
    public AnalyticsDtos.IssueDto updateStatus(Long productId, Long issueId, IssueStatus status) {
        productAccessService.requireProduct(productId);
        IssueGroup group = issueGroupRepository.findByIdAndProductId(issueId, productId)
                .orElseThrow(() -> new NotFoundException("Issue group not found"));
        group.setStatus(status);
        issueGroupRepository.save(group);
        return toDto(group);
    }

    @Transactional(readOnly = true)
    public List<AnalyticsDtos.DuplicateClusterDto> duplicateClusters(Long productId, double threshold, int limit) {
        productAccessService.requireProduct(productId);
        List<Feedback> candidates = feedbackRepository.findByProductIdOrderBySubmittedAtDesc(
                        productId, PageRequest.of(0, 1200)).stream()
                .filter(feedback -> feedback.getStatus() == FeedbackStatus.ANALYZED)
                .filter(feedback -> feedback.getSentiment() == Sentiment.NEGATIVE
                        || feedback.getSentiment() == Sentiment.NEUTRAL)
                .toList();
        return similarityService.cluster(candidates, Math.max(0.15, Math.min(0.9, threshold)), 800).stream()
                .limit(Math.max(1, limit))
                .map(cluster -> new AnalyticsDtos.DuplicateClusterDto(
                        similarityService.suggestedTitle(cluster.feedback()),
                        cluster.feedback().get(0).getCategory(),
                        cluster.feedback().size(),
                        cluster.averageSimilarity(),
                        cluster.maxSimilarity(),
                        cluster.feedback().stream().limit(30)
                                .map(item -> feedbackMapper.toDto(item, false)).toList()))
                .toList();
    }

    private double priorityScore(int count, long negative, double averageSeverity, Instant lastSeen, Instant now) {
        double frequencyScore = Math.min(1.0, Math.log1p(count) / Math.log1p(20));
        double negativeRatio = count == 0 ? 0 : negative / (double) count;
        double severityScore = Math.max(0, Math.min(1, averageSeverity / 4.0));
        double days = Math.max(0, Duration.between(lastSeen, now).toHours() / 24.0);
        double recencyScore = Math.exp(-days / 30.0);
        return 40 * frequencyScore + 30 * negativeRatio + 20 * severityScore + 10 * recencyScore;
    }

    private Priority priorityFor(double score) {
        if (score >= 82) {
            return Priority.CRITICAL;
        }
        if (score >= 62) {
            return Priority.HIGH;
        }
        if (score >= 40) {
            return Priority.MEDIUM;
        }
        return Priority.LOW;
    }

    private int severityWeight(Severity severity) {
        if (severity == null) {
            return 1;
        }
        return switch (severity) {
            case CRITICAL -> 4;
            case HIGH -> 3;
            case MEDIUM -> 2;
            default -> 1;
        };
    }

    private Severity dominantSeverity(List<Feedback> members) {
        Map<Severity, Long> counts = members.stream()
                .map(Feedback::getSeverity)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.groupingBy(s -> s, Collectors.counting()));
        return counts.entrySet().stream().max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey).orElse(Severity.LOW);
    }

    private String mostCommonTopic(List<Feedback> members) {
        Map<String, Long> counts = members.stream()
                .map(Feedback::getTopic)
                .filter(java.util.Objects::nonNull)
                .collect(Collectors.groupingBy(topic -> topic, Collectors.counting()));
        return counts.entrySet().stream().max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey).orElse("Recurring Issue");
    }

    private String normalizeTitle(FeedbackCategory category, String topic) {
        String raw = category.name() + " " + topic;
        return raw.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "").substring(0, Math.min(240,
                        raw.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-")
                                .replaceAll("^-+|-+$", "").length()));
    }

    private String buildDescription(String topic, int count, long negative) {
        return count + " related feedback item" + (count == 1 ? "" : "s") + " grouped under \"" + topic
                + "\". " + negative + " carry negative sentiment. Priority is calculated from frequency, "
                + "negative context, severity and recency.";
    }

    private List<String> topPhrases(List<Feedback> feedback) {
        Map<String, Integer> counts = new HashMap<>();
        for (Feedback item : feedback) {
            for (String token : similarityService.tokenize(item.getCleanedText())) {
                if (token.length() > 3) {
                    counts.merge(token, 1, Integer::sum);
                }
            }
        }
        return counts.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(10)
                .map(Map.Entry::getKey)
                .toList();
    }

    private AnalyticsDtos.IssueDto toDto(IssueGroup group) {
        return new AnalyticsDtos.IssueDto(
                group.getId(),
                group.getProduct().getId(),
                group.getTitle(),
                group.getDescription(),
                group.getCategory(),
                group.getPriority(),
                group.getPriorityScore(),
                group.getStatus(),
                group.getFeedbackCount(),
                group.getNegativeCount(),
                group.getFeedbackCount() == 0 ? 0 : round(group.getNegativeCount() * 100.0 / group.getFeedbackCount()),
                group.getAvgSeverity(),
                group.getDominantSeverity(),
                group.getFirstSeenAt(),
                group.getLastSeenAt());
    }

    private double round(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
