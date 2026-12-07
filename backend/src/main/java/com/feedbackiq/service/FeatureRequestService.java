package com.feedbackiq.service;

import com.feedbackiq.domain.FeatureRequest;
import com.feedbackiq.domain.enums.Priority;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Urgency;
import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.FeatureRequestRepository;
import com.feedbackiq.util.TextUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
public class FeatureRequestService {

    private final FeatureRequestRepository featureRequestRepository;
    private final FeedbackMapper feedbackMapper;
    private final ProductAccessService productAccessService;

    public FeatureRequestService(FeatureRequestRepository featureRequestRepository, FeedbackMapper feedbackMapper,
                                 ProductAccessService productAccessService) {
        this.featureRequestRepository = featureRequestRepository;
        this.feedbackMapper = feedbackMapper;
        this.productAccessService = productAccessService;
    }

    @Transactional(readOnly = true)
    public List<AnalyticsDtos.FeatureDto> list(Long productId, Instant from) {
        productAccessService.requireProduct(productId);
        Instant now = Instant.now();
        return featureRequestRepository.aggregate(productId, Sentiment.NEGATIVE, from).stream()
                .map(aggregate -> toDto(productId, aggregate, now))
                .sorted(Comparator.comparingDouble(AnalyticsDtos.FeatureDto::priorityScore).reversed()
                        .thenComparing(Comparator.comparingLong(AnalyticsDtos.FeatureDto::requestCount).reversed()))
                .toList();
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.FeatureDetailDto detail(Long productId, String key) {
        productAccessService.requireProduct(productId);
        List<FeatureRequest> requests =
                featureRequestRepository.findByProductIdAndNormalizedKeyOrderByCreatedAtDesc(productId, key);
        if (requests.isEmpty()) {
            throw new NotFoundException("Feature request not found");
        }
        FeatureRequest first = requests.get(0);
        long negative = requests.stream().filter(request -> request.getSentiment() == Sentiment.NEGATIVE).count();
        double averageUrgency = requests.stream()
                .map(FeatureRequest::getUrgency)
                .filter(java.util.Objects::nonNull)
                .mapToInt(Urgency::ordinal)
                .average()
                .orElse(0);
        int urgencyIndex = Math.max(0, Math.min(Urgency.values().length - 1, (int) Math.round(averageUrgency)));
        double score = priorityScore(requests.size(), negative, averageUrgency, first.getCreatedAt());
        AnalyticsDtos.FeatureDto feature = new AnalyticsDtos.FeatureDto(
                key,
                first.getName(),
                requests.size(),
                negative,
                percent(negative, requests.size()),
                priorityFor(score),
                round(score),
                Urgency.values()[urgencyIndex],
                requests.stream().map(FeatureRequest::getCreatedAt).max(Comparator.naturalOrder()).orElse(null),
                requests.stream().limit(3).map(request -> TextUtils.truncate(
                        request.getFeedback().getOriginalText(), 240)).toList());
        List<FeedbackDtos.FeedbackDto> related = requests.stream()
                .map(FeatureRequest::getFeedback)
                .distinct()
                .limit(50)
                .map(feedback -> feedbackMapper.toDto(feedback, true))
                .toList();
        return new AnalyticsDtos.FeatureDetailDto(feature, related);
    }

    private AnalyticsDtos.FeatureDto toDto(Long productId,
                                           FeatureRequestRepository.FeatureAggregate aggregate, Instant now) {
        long count = aggregate.getRequestCount() == null ? 0 : aggregate.getRequestCount();
        long negative = aggregate.getNegativeCount() == null ? 0 : aggregate.getNegativeCount();
        List<FeatureRequest> rows = featureRequestRepository
                .findByProductIdAndNormalizedKeyOrderByCreatedAtDesc(productId, aggregate.getNormalizedKey());
        double averageUrgency = rows.stream()
                .map(FeatureRequest::getUrgency)
                .filter(java.util.Objects::nonNull)
                .mapToInt(Urgency::ordinal)
                .average()
                .orElse(0);
        int urgencyIndex = Math.max(0, Math.min(Urgency.values().length - 1, (int) Math.round(averageUrgency)));
        double score = priorityScore(count, negative, averageUrgency,
                aggregate.getLastSeen() == null ? now : aggregate.getLastSeen());
        return new AnalyticsDtos.FeatureDto(
                aggregate.getNormalizedKey(),
                aggregate.getName(),
                count,
                negative,
                percent(negative, count),
                priorityFor(score),
                round(score),
                Urgency.values()[urgencyIndex],
                aggregate.getLastSeen(),
                rows.stream().limit(3).map(row -> TextUtils.truncate(
                        row.getFeedback().getOriginalText(), 240)).toList());
    }

    /**
     * Feature request priority: request volume 40%, negative context 30%,
     * average urgency 20%, and recency 10%. The same transparent weights are
     * used for recurring issues.
     */
    private double priorityScore(long count, long negative, double averageUrgencyOrdinal, Instant lastSeen) {
        double frequency = Math.min(1.0, Math.log1p(count) / Math.log1p(25));
        double negativeRatio = count == 0 ? 0 : negative / (double) count;
        double urgency = Math.min(1.0, averageUrgencyOrdinal / (Urgency.values().length - 1.0));
        double days = lastSeen == null ? 999 : Math.max(0, Duration.between(lastSeen, Instant.now()).toHours() / 24.0);
        double recency = Math.exp(-days / 30.0);
        return 40 * frequency + 30 * negativeRatio + 20 * urgency + 10 * recency;
    }

    private Priority priorityFor(double score) {
        if (score >= 80) {
            return Priority.CRITICAL;
        }
        if (score >= 60) {
            return Priority.HIGH;
        }
        if (score >= 40) {
            return Priority.MEDIUM;
        }
        return Priority.LOW;
    }

    private double percent(long value, long total) {
        return total == 0 ? 0 : round(value * 100.0 / total);
    }

    private double round(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
