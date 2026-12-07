package com.feedbackiq.service;

import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.FeedbackAnalysis;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Urgency;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.event.AnalysisCompletedEvent;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.FeatureRequestRepository;
import com.feedbackiq.repository.FeedbackAnalysisRepository;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.security.CurrentUserService;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
public class FeedbackService {

    private final FeedbackRepository feedbackRepository;
    private final FeedbackAnalysisRepository analysisRepository;
    private final FeatureRequestRepository featureRequestRepository;
    private final ProductAccessService productAccessService;
    private final FeedbackMapper feedbackMapper;
    private final TextSimilarityService similarityService;
    private final CurrentUserService currentUserService;
    private final ApplicationEventPublisher eventPublisher;
    private final AuditService auditService;

    public FeedbackService(FeedbackRepository feedbackRepository, FeedbackAnalysisRepository analysisRepository,
                           FeatureRequestRepository featureRequestRepository, ProductAccessService productAccessService,
                           FeedbackMapper feedbackMapper, TextSimilarityService similarityService,
                           CurrentUserService currentUserService, ApplicationEventPublisher eventPublisher,
                           AuditService auditService) {
        this.feedbackRepository = feedbackRepository;
        this.analysisRepository = analysisRepository;
        this.featureRequestRepository = featureRequestRepository;
        this.productAccessService = productAccessService;
        this.feedbackMapper = feedbackMapper;
        this.similarityService = similarityService;
        this.currentUserService = currentUserService;
        this.eventPublisher = eventPublisher;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public CommonDtos.PagedResponse<FeedbackDtos.FeedbackDto> search(Long productId, String q, Sentiment sentiment,
                                                                     FeedbackCategory category, FeedbackSourceType sourceType,
                                                                     Urgency priority, Instant from, Instant to,
                                                                     Boolean analyzed, int page, int size, String sort) {
        productAccessService.requireProduct(productId);
        Sort sorting = "oldest".equalsIgnoreCase(sort)
                ? Sort.by(Sort.Direction.ASC, "submittedAt")
                : Sort.by(Sort.Direction.DESC, "submittedAt");
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), sorting);
        Specification<Feedback> specification = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("product").get("id"), productId));
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("originalText")), like),
                        cb.like(cb.lower(root.get("summary")), like),
                        cb.like(cb.lower(root.get("topic")), like)));
            }
            if (sentiment != null) {
                predicates.add(cb.equal(root.get("sentiment"), sentiment));
            }
            if (category != null) {
                predicates.add(cb.equal(root.get("category"), category));
            }
            if (sourceType != null) {
                Join<Object, Object> source = root.join("source", JoinType.INNER);
                predicates.add(cb.equal(source.get("type"), sourceType));
            }
            if (priority != null) {
                predicates.add(cb.equal(root.get("urgency"), priority));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("submittedAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThan(root.get("submittedAt"), to));
            }
            if (analyzed != null) {
                predicates.add(analyzed
                        ? cb.equal(root.get("status"), FeedbackStatus.ANALYZED)
                        : cb.notEqual(root.get("status"), FeedbackStatus.ANALYZED));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        Page<Feedback> result = feedbackRepository.findAll(specification, pageable);
        return CommonDtos.PagedResponse.from(result, feedback -> feedbackMapper.toDto(feedback, false));
    }

    @Transactional(readOnly = true)
    public FeedbackDtos.FeedbackDetailDto getDetail(Long feedbackId) {
        Feedback feedback = feedbackRepository.findById(feedbackId)
                .orElseThrow(() -> new NotFoundException("Feedback not found"));
        productAccessService.requireProduct(feedback.getProduct().getId());
        return buildDetail(feedback);
    }

    @Transactional(readOnly = true)
    public List<FeedbackDtos.FeedbackDto> recentNegative(Long productId, int limit) {
        productAccessService.requireProduct(productId);
        return feedbackRepository.findRecentBySentiment(productId, Sentiment.NEGATIVE, null, null,
                        PageRequest.of(0, Math.min(Math.max(limit, 1), 50))).stream()
                .map(feedback -> feedbackMapper.toDto(feedback, false))
                .toList();
    }

    @Transactional
    public FeedbackDtos.FeedbackDetailDto updateClassification(Long feedbackId,
                                                               FeedbackDtos.FeedbackClassificationRequest request) {
        Feedback feedback = feedbackRepository.findById(feedbackId)
                .orElseThrow(() -> new NotFoundException("Feedback not found"));
        productAccessService.requireProduct(feedback.getProduct().getId());
        analysisRepository.findByFeedbackIdOrderByCreatedAtDesc(feedbackId)
                .forEach(existing -> {
                    if (existing.isPrimaryAnalysis()) {
                        existing.setPrimaryAnalysis(false);
                        analysisRepository.save(existing);
                    }
                });
        feedback.setSentiment(request.sentiment());
        feedback.setCategory(request.category());
        if (request.severity() != null) {
            feedback.setSeverity(request.severity());
        }
        if (request.urgency() != null) {
            feedback.setUrgency(request.urgency());
        }
        if (request.summary() != null && !request.summary().isBlank()) {
            feedback.setSummary(request.summary().trim());
        }
        feedback.setStatus(FeedbackStatus.ANALYZED);
        feedback.setAnalyzedAt(Instant.now());
        feedback.setAnalysisProvider(feedback.getAnalysisProvider() == null
                ? AnalysisProvider.RULE_BASELINE : feedback.getAnalysisProvider());
        feedback.setAnalysisMode(feedback.getAnalysisMode() == null ? AnalysisMode.RULE_BASED : feedback.getAnalysisMode());
        feedbackRepository.save(feedback);

        FeedbackAnalysis history = new FeedbackAnalysis();
        history.setFeedback(feedback);
        history.setProvider(feedback.getAnalysisProvider());
        history.setMode(feedback.getAnalysisMode());
        history.setModelName("manual-override");
        history.setSuccess(true);
        history.setSentiment(feedback.getSentiment());
        history.setCategory(feedback.getCategory());
        history.setTopic(feedback.getTopic());
        history.setSubtopic(feedback.getSubtopic());
        history.setEmotion(feedback.getEmotion());
        history.setUrgency(feedback.getUrgency());
        history.setSeverity(feedback.getSeverity());
        history.setSummary(feedback.getSummary());
        history.setBugDescription(feedback.getBugDescription());
        history.setFeatureRequestsJson("[]");
        history.setConfidence(1.0);
        history.setPrimaryAnalysis(true);
        history.setRawResponse("{\"source\":\"manual_override\"}");
        analysisRepository.save(history);
        auditService.log("FEEDBACK_RECLASSIFIED", "Feedback", feedbackId, "Manual classification override");
        return buildDetail(feedback);
    }

    @Transactional
    public void delete(Long feedbackId) {
        Feedback feedback = feedbackRepository.findById(feedbackId)
                .orElseThrow(() -> new NotFoundException("Feedback not found"));
        Long productId = feedback.getProduct().getId();
        productAccessService.requireProduct(productId);
        analysisRepository.deleteByFeedbackId(feedbackId);
        featureRequestRepository.deleteByFeedbackId(feedbackId);
        feedbackRepository.delete(feedback);
        auditService.log("FEEDBACK_DELETED", "Feedback", feedbackId, "Deleted feedback and dependent analysis");
        eventPublisher.publishEvent(new AnalysisCompletedEvent(productId));
    }

    @Transactional(readOnly = true)
    public FeedbackDtos.FeedbackDetailDto buildDetail(Feedback feedback) {
        List<FeedbackDtos.FeedbackAnalysisDto> analyses = analysisRepository
                .findByFeedbackIdOrderByCreatedAtDesc(feedback.getId()).stream()
                .map(feedbackMapper::toAnalysisDto)
                .toList();
        List<Feedback> candidates = feedbackRepository.findByProductIdAndIdNotOrderBySubmittedAtDesc(
                feedback.getProduct().getId(), feedback.getId(), PageRequest.of(0, 300));
        List<FeedbackDtos.FeedbackDto> similar = similarityService
                .findSimilar(feedback, candidates, 5, 0.18).stream()
                .map(result -> feedbackMapper.toDto(result.feedback(), false))
                .toList();
        return new FeedbackDtos.FeedbackDetailDto(feedbackMapper.toDto(feedback, true), analyses, similar);
    }
}
