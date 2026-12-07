package com.feedbackiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.feedbackiq.ai.AiAnalysisInput;
import com.feedbackiq.ai.AiAnalysisResult;
import com.feedbackiq.ai.AiProvider;
import com.feedbackiq.ai.AiProviderRouter;
import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.AiModelRun;
import com.feedbackiq.domain.AnalysisJob;
import com.feedbackiq.domain.FeatureRequest;
import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.FeedbackAnalysis;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.AnalysisJobStatus;
import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.domain.enums.NotificationType;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.event.AnalysisCompletedEvent;
import com.feedbackiq.event.AnalysisJobRequestedEvent;
import com.feedbackiq.exception.ApiException;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.AiModelRunRepository;
import com.feedbackiq.repository.AnalysisJobRepository;
import com.feedbackiq.repository.FeatureRequestRepository;
import com.feedbackiq.repository.FeedbackAnalysisRepository;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.ProductRepository;
import com.feedbackiq.security.CurrentUserService;
import com.feedbackiq.util.TextUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class AnalysisService {

    private static final Logger log = LoggerFactory.getLogger(AnalysisService.class);

    private final FeedbackRepository feedbackRepository;
    private final FeedbackAnalysisRepository analysisRepository;
    private final FeatureRequestRepository featureRequestRepository;
    private final AnalysisJobRepository analysisJobRepository;
    private final AiModelRunRepository modelRunRepository;
    private final ProductRepository productRepository;
    private final ProductAccessService productAccessService;
    private final AiProviderRouter providerRouter;
    private final CurrentUserService currentUserService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final ApplicationEventPublisher eventPublisher;
    private final AppProperties properties;
    private final ObjectMapper objectMapper;
    private final FeedbackMapper feedbackMapper;
    private final SseService sseService;

    public AnalysisService(FeedbackRepository feedbackRepository, FeedbackAnalysisRepository analysisRepository,
                           FeatureRequestRepository featureRequestRepository, AnalysisJobRepository analysisJobRepository,
                           AiModelRunRepository modelRunRepository, ProductRepository productRepository,
                           ProductAccessService productAccessService, AiProviderRouter providerRouter,
                           CurrentUserService currentUserService, NotificationService notificationService,
                           AuditService auditService, ApplicationEventPublisher eventPublisher, AppProperties properties,
                           ObjectMapper objectMapper, FeedbackMapper feedbackMapper, SseService sseService) {
        this.feedbackRepository = feedbackRepository;
        this.analysisRepository = analysisRepository;
        this.featureRequestRepository = featureRequestRepository;
        this.analysisJobRepository = analysisJobRepository;
        this.modelRunRepository = modelRunRepository;
        this.productRepository = productRepository;
        this.productAccessService = productAccessService;
        this.providerRouter = providerRouter;
        this.currentUserService = currentUserService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.eventPublisher = eventPublisher;
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.feedbackMapper = feedbackMapper;
        this.sseService = sseService;
    }

    @Transactional
    public FeedbackDtos.AnalysisJobDto startJob(Long productId, FeedbackDtos.AnalysisRequest request) {
        Product product = productAccessService.requireProduct(productId);
        AiProvider provider = providerRouter.resolve(request.provider());
        int batchSize = request.batchSize() == null
                ? properties.getAi().getBatchSize()
                : request.batchSize();
        batchSize = Math.max(1, Math.min(batchSize, properties.getAi().getMaxBatchSize()));
        List<Long> ids = feedbackRepository.findIdsForAnalysis(productId, request.scope(),
                FeedbackStatus.PENDING, FeedbackStatus.FAILED);

        AnalysisJob job = new AnalysisJob();
        job.setProduct(product);
        job.setProvider(provider.provider());
        job.setMode(provider.mode());
        job.setStatus(AnalysisJobStatus.QUEUED);
        job.setScope(request.scope());
        job.setBatchSize(batchSize);
        job.setTotalItems(ids.size());
        job.setCreatedBy(currentUserService.requireUser());
        if (ids.isEmpty()) {
            job.setStatus(AnalysisJobStatus.COMPLETED);
            job.setStartedAt(Instant.now());
            job.setCompletedAt(Instant.now());
            job.setErrorMessage("No feedback matched the selected scope.");
        }
        job = analysisJobRepository.save(job);
        auditService.log("ANALYSIS_JOB_CREATED", "AnalysisJob", job.getId(),
                "Provider " + provider.provider() + ", scope " + request.scope() + ", items " + ids.size());
        if (!ids.isEmpty()) {
            eventPublisher.publishEvent(new AnalysisJobRequestedEvent(job.getId()));
        }
        return toJobDto(job);
    }

    /**
     * Queues a single bulk analysis job for a product after a file import. Called from inside the
     * import transaction so the job row and the {@link AnalysisJobRequestedEvent} commit atomically
     * with the imported feedback. The event is handled asynchronously after commit, so a large
     * import never waits on AI calls (or on one cloud publish per imported row) while still
     * honouring the product's auto-analyze setting.
     */
    @Transactional
    public AnalysisJob enqueueImportJob(Product product, User actor) {
        AiProvider provider = providerRouter.activeProvider();
        int batchSize = Math.max(1, Math.min(properties.getAi().getBatchSize(), properties.getAi().getMaxBatchSize()));
        List<Long> ids = feedbackRepository.findIdsForAnalysis(product.getId(), "PENDING",
                FeedbackStatus.PENDING, FeedbackStatus.FAILED);

        AnalysisJob job = new AnalysisJob();
        job.setProduct(product);
        job.setProvider(provider.provider());
        job.setMode(provider.mode());
        job.setStatus(AnalysisJobStatus.QUEUED);
        job.setScope("PENDING");
        job.setBatchSize(batchSize);
        job.setTotalItems(ids.size());
        job.setCreatedBy(actor);
        if (ids.isEmpty()) {
            job.setStatus(AnalysisJobStatus.COMPLETED);
            job.setStartedAt(Instant.now());
            job.setCompletedAt(Instant.now());
            job.setErrorMessage("No feedback matched the selected scope.");
        }
        job = analysisJobRepository.save(job);
        auditService.log("ANALYSIS_JOB_CREATED", "AnalysisJob", job.getId(),
                "Provider " + provider.provider() + ", scope PENDING, items " + ids.size() + " (file import)");
        if (!ids.isEmpty()) {
            eventPublisher.publishEvent(new AnalysisJobRequestedEvent(job.getId()));
        }
        return job;
    }

    /**
     * Runs a queued job. Intentionally not wrapped in a single transaction so progress is durable
     * and a provider failure cannot roll back already-valid results.
     */
    public void runJob(Long jobId) {
        AnalysisJob job = analysisJobRepository.findById(jobId).orElse(null);
        if (job == null || job.getStatus() != AnalysisJobStatus.QUEUED) {
            return;
        }
        AiProvider provider = providerRouter.get(job.getProvider());
        if (provider == null) {
            failJob(job, "AI provider is no longer available: " + job.getProvider());
            return;
        }
        job.setStatus(AnalysisJobStatus.RUNNING);
        job.setStartedAt(Instant.now());
        job = analysisJobRepository.save(job);
        String lastError = null;
        try {
            List<Long> ids = feedbackRepository.findIdsForAnalysis(job.getProduct().getId(), job.getScope(),
                    FeedbackStatus.PENDING, FeedbackStatus.FAILED);
            job.setTotalItems(ids.size());
            job = analysisJobRepository.save(job);
            if (ids.isEmpty()) {
                job.setStatus(AnalysisJobStatus.COMPLETED);
                job.setCompletedAt(Instant.now());
                job = analysisJobRepository.save(job);
                return;
            }
            int batchSize = Math.max(1, job.getBatchSize());
            int processed = 0;
            int failed = 0;
            for (int start = 0; start < ids.size(); start += batchSize) {
                List<Long> batchIds = ids.subList(start, Math.min(start + batchSize, ids.size()));
                List<Feedback> batch = feedbackRepository.findWithProductAndSourceByIdIn(batchIds);
                Map<Long, Feedback> byId = new HashMap<>();
                batch.forEach(feedback -> byId.put(feedback.getId(), feedback));
                List<AiAnalysisInput> inputs = new ArrayList<>();
                for (Long id : batchIds) {
                    Feedback feedback = byId.get(id);
                    if (feedback != null) {
                        inputs.add(toInput(feedback));
                    }
                }
                long callStart = System.currentTimeMillis();
                List<AiAnalysisResult> results;
                boolean callSucceeded = true;
                try {
                    results = provider.analyzeBatch(inputs);
                } catch (Exception ex) {
                    callSucceeded = false;
                    lastError = ex.getMessage();
                    results = new ArrayList<>();
                    for (AiAnalysisInput input : inputs) {
                        results.add(AiAnalysisResult.failure(input.feedbackId(), provider.provider(), provider.mode(),
                                provider.modelName(), ex.getMessage(), System.currentTimeMillis() - callStart));
                    }
                    log.warn("Analysis batch failed for job {}: {}", jobId, ex.getMessage());
                }
                Map<Long, AiAnalysisResult> resultById = new LinkedHashMap<>();
                results.forEach(result -> resultById.put(result.feedbackId(), result));
                for (AiAnalysisInput input : inputs) {
                    AiAnalysisResult result = resultById.get(input.feedbackId());
                    if (result == null) {
                        result = AiAnalysisResult.failure(input.feedbackId(), provider.provider(), provider.mode(),
                                provider.modelName(), "Provider returned no result for this item",
                                System.currentTimeMillis() - callStart);
                    }
                    Feedback feedback = byId.get(input.feedbackId());
                    if (feedback == null) {
                        continue;
                    }
                    persistResult(feedback, result, false, false);
                    processed++;
                    if (!result.success()) {
                        failed++;
                    }
                }
                recordRun(provider, callSucceeded, inputs.size(),
                        (int) results.stream().filter(AiAnalysisResult::success).count(),
                        (int) results.stream().filter(result -> !result.success()).count(),
                        System.currentTimeMillis() - callStart, lastError, "BATCH_ANALYSIS");
                job.setProcessedItems(processed);
                job.setFailedItems(failed);
                if (lastError != null) {
                    job.setErrorMessage(TextUtils.truncate(lastError, 900));
                }
                job = analysisJobRepository.save(job);
                if (provider.mode() == AnalysisMode.LLM && start + batchSize < ids.size()) {
                    throttle();
                }
            }
            if (failed == 0) {
                job.setStatus(AnalysisJobStatus.COMPLETED);
            } else if (processed > failed) {
                job.setStatus(AnalysisJobStatus.PARTIAL);
            } else {
                job.setStatus(AnalysisJobStatus.FAILED);
            }
            job.setCompletedAt(Instant.now());
            job = analysisJobRepository.save(job);
            Product product = productRepository.findById(job.getProduct().getId()).orElse(null);
            if (product != null) {
                notificationService.notifyUser(product.getOwner(), product, NotificationType.ANALYSIS,
                        "Analysis job " + job.getStatus().name().toLowerCase(),
                        processed + " feedback items processed, " + failed + " failed.",
                        failed > 0 ? Severity.MEDIUM : Severity.LOW, "/analysis");
                eventPublisher.publishEvent(new AnalysisCompletedEvent(product.getId()));
                // One analytics refresh per finished job instead of one per analysed row.
                emitProductEvent(product, "analytics.updated", Map.of(
                        "entityType", "product",
                        "entityId", product.getId(),
                        "productId", product.getId(),
                        "status", "updated"
                ));
            }
            auditService.log("ANALYSIS_JOB_FINISHED", "AnalysisJob", job.getId(),
                    "Status " + job.getStatus() + ", processed " + processed + ", failed " + failed);
        } catch (Exception ex) {
            log.error("Analysis job {} failed unexpectedly", jobId, ex);
            failJob(job, ex.getMessage());
        }
    }

    @Transactional
    public void analyzeSingle(Long feedbackId, String requestedProvider) {
        Feedback feedback = feedbackRepository.findWithProductAndSourceByIdIn(List.of(feedbackId)).stream()
                .findFirst().orElseThrow(() -> new NotFoundException("Feedback not found"));
        productAccessService.requireProduct(feedback.getProduct().getId());
        AiProvider provider = providerRouter.resolve(requestedProvider);
        long start = System.currentTimeMillis();
        AiAnalysisResult result;
        try {
            List<AiAnalysisResult> results = provider.analyzeBatch(List.of(toInput(feedback)));
            result = results.isEmpty()
                    ? AiAnalysisResult.failure(feedbackId, provider.provider(), provider.mode(), provider.modelName(),
                    "Provider returned no result", System.currentTimeMillis() - start)
                    : results.get(0);
        } catch (Exception ex) {
            result = AiAnalysisResult.failure(feedbackId, provider.provider(), provider.mode(), provider.modelName(),
                    ex.getMessage(), System.currentTimeMillis() - start);
            persistResult(feedback, result);
            recordRun(provider, false, 1, 0, 1, System.currentTimeMillis() - start, ex.getMessage(), "SINGLE_ANALYSIS");
            eventPublisher.publishEvent(new AnalysisCompletedEvent(feedback.getProduct().getId()));
            throw new ApiException(HttpStatus.BAD_GATEWAY, "AI_ANALYSIS_FAILED",
                    "The analysis provider failed. " + ex.getMessage());
        }
        persistResult(feedback, result);
        recordRun(provider, result.success(), 1, result.success() ? 1 : 0, result.success() ? 0 : 1,
                System.currentTimeMillis() - start, result.errorMessage(), "SINGLE_ANALYSIS");
        eventPublisher.publishEvent(new AnalysisCompletedEvent(feedback.getProduct().getId()));
        auditService.log("FEEDBACK_ANALYZED", "Feedback", feedbackId,
                "Provider " + result.provider() + ", success " + result.success());
    }

    /**
     * Seeding-only path. Runs the local provider (scikit-learn when reachable, otherwise the
     * deterministic RULE_BASELINE) for a batch without requiring an authenticated request.
     * It is used by the demo data seeder and is deliberately not exposed by any controller.
     */
    @Transactional
    public void analyzeForSeed(List<Long> feedbackIds) {
        if (feedbackIds == null || feedbackIds.isEmpty()) {
            return;
        }
        List<Feedback> feedback = feedbackRepository.findWithProductAndSourceByIdIn(feedbackIds);
        if (feedback.isEmpty()) {
            return;
        }
        AiProvider provider = providerRouter.get(AnalysisProvider.LOCAL_ML);
        List<AiAnalysisInput> inputs = feedback.stream().map(this::toInput).toList();
        long start = System.currentTimeMillis();
        List<AiAnalysisResult> results;
        try {
            results = provider.analyzeBatch(inputs);
        } catch (Exception ex) {
            log.warn("Seed analysis failed: {}", ex.getMessage());
            return;
        }
        Map<Long, AiAnalysisResult> byId = new LinkedHashMap<>();
        results.forEach(result -> byId.put(result.feedbackId(), result));
        int successes = 0;
        for (Feedback item : feedback) {
            AiAnalysisResult result = byId.get(item.getId());
            if (result != null) {
                persistResult(item, result);
                if (result.success()) {
                    successes++;
                }
            }
        }
        recordRun(provider, successes > 0, feedback.size(), successes, feedback.size() - successes,
                System.currentTimeMillis() - start, null, "DEMO_SEED");
    }

    public void analyzePending(Long feedbackId) {
        Feedback feedback = feedbackRepository.findWithProductAndSourceByIdIn(List.of(feedbackId)).stream()
                .findFirst().orElse(null);
        if (feedback == null || feedback.getStatus() == FeedbackStatus.ANALYZED) {
            return;
        }
        if (feedback.getProduct().getStatus() == com.feedbackiq.domain.enums.ProductStatus.ARCHIVED) {
            return;
        }
        AiProvider provider = providerRouter.activeProvider();
        long start = System.currentTimeMillis();
        AiAnalysisResult result;
        try {
            List<AiAnalysisResult> results = provider.analyzeBatch(List.of(toInput(feedback)));
            result = results.isEmpty()
                    ? AiAnalysisResult.failure(feedbackId, provider.provider(), provider.mode(), provider.modelName(),
                    "Provider returned no result", System.currentTimeMillis() - start)
                    : results.get(0);
            recordRun(provider, result.success(), 1, result.success() ? 1 : 0, result.success() ? 0 : 1,
                    System.currentTimeMillis() - start, result.errorMessage(), "AUTO_ANALYSIS");
        } catch (Exception ex) {
            log.warn("Automatic analysis failed for feedback {}: {}", feedbackId, ex.getMessage());
            result = AiAnalysisResult.failure(feedbackId, provider.provider(), provider.mode(), provider.modelName(),
                    ex.getMessage(), System.currentTimeMillis() - start);
            recordRun(provider, false, 1, 0, 1, System.currentTimeMillis() - start, ex.getMessage(), "AUTO_ANALYSIS");
        }
        persistResult(feedback, result);
        eventPublisher.publishEvent(new AnalysisCompletedEvent(feedback.getProduct().getId()));
    }

    @Transactional(readOnly = true)
    public com.feedbackiq.dto.CommonDtos.PagedResponse<FeedbackDtos.AnalysisJobDto> jobs(Long productId, int page, int size) {
        productAccessService.requireProduct(productId);
        Page<AnalysisJob> jobs = analysisJobRepository.findByProductIdOrderByCreatedAtDesc(productId,
                PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 50)));
        return com.feedbackiq.dto.CommonDtos.PagedResponse.from(jobs, this::toJobDto);
    }

    @Transactional(readOnly = true)
    public FeedbackDtos.AnalysisJobDto job(Long productId, Long jobId) {
        productAccessService.requireProduct(productId);
        return toJobDto(analysisJobRepository.findByIdAndProductId(jobId, productId)
                .orElseThrow(() -> new NotFoundException("Analysis job not found")));
    }

    @Transactional(readOnly = true)
    public List<FeedbackDtos.FeedbackAnalysisDto> history(Long feedbackId) {
        Feedback feedback = feedbackRepository.findById(feedbackId)
                .orElseThrow(() -> new NotFoundException("Feedback not found"));
        productAccessService.requireProduct(feedback.getProduct().getId());
        return analysisRepository.findByFeedbackIdOrderByCreatedAtDesc(feedbackId).stream()
                .map(feedbackMapper::toAnalysisDto).toList();
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.AnalysisComparison comparison(Long productId) {
        productAccessService.requireProduct(productId);
        List<FeedbackAnalysis> analyses = analysisRepository.findByFeedbackProductIdAndSuccessTrue(productId);
        Map<Long, List<FeedbackAnalysis>> byFeedback = new LinkedHashMap<>();
        analyses.forEach(analysis -> byFeedback
                .computeIfAbsent(analysis.getFeedback().getId(), key -> new ArrayList<>())
                .add(analysis));
        long compared = 0;
        long sentimentAgreements = 0;
        long categoryComparisons = 0;
        long categoryAgreements = 0;
        for (List<FeedbackAnalysis> entries : byFeedback.values()) {
            FeedbackAnalysis gemini = entries.stream()
                    .filter(a -> a.getProvider() == AnalysisProvider.GEMINI || a.getProvider() == AnalysisProvider.VERTEX_AI)
                    .findFirst().orElse(null);
            FeedbackAnalysis local = entries.stream()
                    .filter(a -> a.getProvider() == AnalysisProvider.LOCAL_ML || a.getProvider() == AnalysisProvider.RULE_BASELINE)
                    .findFirst().orElse(null);
            if (gemini != null && local != null) {
                compared++;
                if (gemini.getSentiment() == local.getSentiment()) {
                    sentimentAgreements++;
                }
                if (gemini.getCategory() != null && local.getCategory() != null) {
                    categoryComparisons++;
                    if (gemini.getCategory() == local.getCategory()) {
                        categoryAgreements++;
                    }
                }
            }
        }
        long geminiCount = analyses.stream().filter(a -> a.getProvider() == AnalysisProvider.GEMINI
                || a.getProvider() == AnalysisProvider.VERTEX_AI).count();
        long localCount = analyses.stream().filter(a -> a.getProvider() == AnalysisProvider.LOCAL_ML
                || a.getProvider() == AnalysisProvider.RULE_BASELINE).count();
        return new AnalyticsDtos.AnalysisComparison(
                compared,
                sentimentAgreements,
                compared == 0 ? 0 : round(sentimentAgreements * 100.0 / compared),
                categoryComparisons,
                categoryAgreements,
                categoryComparisons == 0 ? 0 : round(categoryAgreements * 100.0 / categoryComparisons),
                geminiCount,
                localCount,
                compared == 0
                        ? "No feedback has been analysed by both an LLM provider and the local baseline yet. Run analysis with Gemini and with the local provider on the same records to populate this comparison."
                        : "Agreement is measured only on feedback that has successful analyses from both an LLM provider and the local baseline.");
    }

    private void persistResult(Feedback feedback, AiAnalysisResult result) {
        persistResult(feedback, result, true, true);
    }

    /**
     * @param notifyCritical when false (bulk jobs), critical rows are still flagged on the
     *                       feedback itself but do not create one notification per row. A
     *                       bulk job reports a single summary notification when it finishes.
     * @param emitEvents     when false (bulk jobs), no per-row SSE event is sent. A 5,000-row
     *                       job would otherwise trigger thousands of dashboard reloads. Bulk
     *                       jobs emit a single analytics update when they finish instead.
     */
    private void persistResult(Feedback feedback, AiAnalysisResult result, boolean notifyCritical,
                               boolean emitEvents) {
        if (!result.success()) {
            FeedbackAnalysis failed = new FeedbackAnalysis();
            failed.setFeedback(feedback);
            failed.setProvider(result.provider());
            failed.setMode(result.mode());
            failed.setModelName(result.modelName());
            failed.setSuccess(false);
            failed.setErrorMessage(TextUtils.truncate(result.errorMessage(), 480));
            failed.setLatencyMs(result.latencyMs());
            failed.setPrimaryAnalysis(false);
            analysisRepository.save(failed);
            if (feedback.getAnalyzedAt() == null) {
                feedback.setStatus(FeedbackStatus.FAILED);
                feedbackRepository.save(feedback);
            }
            if (emitEvents) {
                emitProductEvent(feedback.getProduct(), "feedback.analysis.failed", Map.of(
                        "entityType", "feedback",
                        "entityId", feedback.getId(),
                        "productId", feedback.getProduct().getId(),
                        "status", "FAILED"
                ));
            }
            return;
        }
        analysisRepository.findFirstByFeedbackIdAndPrimaryAnalysisTrue(feedback.getId()).ifPresent(existing -> {
            existing.setPrimaryAnalysis(false);
            analysisRepository.save(existing);
        });
        FeedbackAnalysis analysis = new FeedbackAnalysis();
        analysis.setFeedback(feedback);
        analysis.setProvider(result.provider());
        analysis.setMode(result.mode());
        analysis.setModelName(result.modelName());
        analysis.setSuccess(true);
        analysis.setLatencyMs(result.latencyMs());
        analysis.setSentiment(result.sentiment());
        analysis.setCategory(result.category());
        analysis.setTopic(TextUtils.truncate(result.topic(), 180));
        analysis.setSubtopic(TextUtils.truncate(result.subtopic(), 180));
        analysis.setEmotion(result.emotion());
        analysis.setUrgency(result.urgency());
        analysis.setSeverity(result.severity());
        analysis.setSummary(TextUtils.truncate(result.summary(), 1000));
        analysis.setBugDescription(TextUtils.truncate(result.bugDescription(), 1000));
        analysis.setFeatureRequestsJson(toFeatureJson(result.featureRequests()));
        analysis.setConfidence(result.confidence());
        analysis.setRawResponse(TextUtils.truncate(result.rawResponse(), 12000));
        analysis.setPrimaryAnalysis(true);
        analysisRepository.save(analysis);

        feedback.setSentiment(result.sentiment());
        feedback.setCategory(result.category());
        feedback.setTopic(TextUtils.truncate(result.topic(), 180));
        feedback.setSubtopic(TextUtils.truncate(result.subtopic(), 180));
        feedback.setEmotion(result.emotion());
        feedback.setUrgency(result.urgency());
        feedback.setSeverity(result.severity());
        feedback.setSummary(TextUtils.truncate(result.summary(), 1000));
        feedback.setBugDescription(TextUtils.truncate(result.bugDescription(), 1000));
        feedback.setAnalysisProvider(result.provider());
        feedback.setAnalysisMode(result.mode());
        feedback.setAnalysisConfidence(result.confidence());
        feedback.setAnalyzedAt(Instant.now());
        feedback.setStatus(FeedbackStatus.ANALYZED);
        feedbackRepository.save(feedback);
        upsertFeatureRequests(feedback, result);

        if (notifyCritical && result.severity() == Severity.CRITICAL) {
            Product product = feedback.getProduct();
            notificationService.notifyUser(product.getOwner(), product, NotificationType.CRITICAL_ISSUE,
                    "Critical feedback detected", TextUtils.truncate(result.summary(), 300),
                    Severity.CRITICAL, "/feedback/" + feedback.getId());
        }
        if (emitEvents) {
            emitProductEvent(feedback.getProduct(), "feedback.analysis.completed", Map.of(
                    "entityType", "feedback",
                    "entityId", feedback.getId(),
                    "productId", feedback.getProduct().getId(),
                    "status", "ANALYZED"
            ));
            emitProductEvent(feedback.getProduct(), "analytics.updated", Map.of(
                    "entityType", "product",
                    "entityId", feedback.getProduct().getId(),
                    "productId", feedback.getProduct().getId(),
                    "status", "updated"
            ));
        }
    }

    private void upsertFeatureRequests(Feedback feedback, AiAnalysisResult result) {
        if (result.featureRequests() == null) {
            return;
        }
        Set<String> seen = new HashSet<>();
        result.featureRequests().stream().limit(5).forEach(feature -> {
            if (feature.name() == null || feature.name().isBlank()) {
                return;
            }
            String name = feature.name().trim();
            if (name.length() > 200) {
                name = name.substring(0, 200);
            }
            String key = TextUtils.normalizeFeatureKey(name);
            if (key.isBlank() || !seen.add(key)
                    || featureRequestRepository.existsByFeedbackIdAndNormalizedKey(feedback.getId(), key)) {
                return;
            }
            FeatureRequest request = new FeatureRequest();
            request.setProduct(feedback.getProduct());
            request.setFeedback(feedback);
            request.setName(name);
            request.setNormalizedKey(key);
            request.setDescription(feature.description());
            request.setSentiment(result.sentiment());
            request.setUrgency(result.urgency());
            featureRequestRepository.save(request);
        });
    }

    private String toFeatureJson(List<AiAnalysisInput.FeatureRequestResult> features) {
        try {
            List<Map<String, Object>> values = new ArrayList<>();
            if (features != null) {
                for (AiAnalysisInput.FeatureRequestResult feature : features) {
                    Map<String, Object> value = new LinkedHashMap<>();
                    value.put("name", feature.name());
                    value.put("description", feature.description());
                    value.put("confidence", feature.confidence());
                    values.add(value);
                }
            }
            return objectMapper.writeValueAsString(values);
        } catch (Exception ex) {
            return "[]";
        }
    }

    private AiAnalysisInput toInput(Feedback feedback) {
        return new AiAnalysisInput(feedback.getId(), feedback.getOriginalText(), feedback.getRating(),
                feedback.getSource().getName(), feedback.getProduct().getName());
    }

    private void recordRun(AiProvider provider, boolean success, int requestItems, int successItems, int failureItems,
                           long latencyMs, String error, String operation) {
        AiModelRun run = new AiModelRun();
        run.setProvider(provider.provider());
        run.setModelName(provider.modelName());
        run.setOperation(operation);
        run.setSuccess(success);
        run.setLatencyMs(latencyMs);
        run.setRequestItems(requestItems);
        run.setSuccessItems(successItems);
        run.setFailureItems(failureItems);
        run.setErrorMessage(TextUtils.truncate(error, 900));
        modelRunRepository.save(run);
    }

    private void throttle() {
        int rpm = Math.max(1, properties.getAi().getRequestsPerMinute());
        try {
            Thread.sleep(60_000L / rpm);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }

    private void failJob(AnalysisJob job, String message) {
        job.setStatus(AnalysisJobStatus.FAILED);
        job.setErrorMessage(TextUtils.truncate(message, 900));
        job.setCompletedAt(Instant.now());
        try {
            analysisJobRepository.save(job);
        } catch (Exception ex) {
            // The product/job may have been deleted while the job was running; don't mask the
            // original failure with a persistence error or leave a half-finished job logging loudly.
            log.debug("Could not persist failed analysis job {}: {}", job.getId(), ex.getMessage());
        }
    }

    private FeedbackDtos.AnalysisJobDto toJobDto(AnalysisJob job) {
        return new FeedbackDtos.AnalysisJobDto(
                job.getId(),
                job.getProduct().getId(),
                job.getProvider(),
                job.getMode(),
                job.getStatus().name(),
                job.getScope(),
                job.getTotalItems(),
                job.getProcessedItems(),
                job.getFailedItems(),
                job.getErrorMessage(),
                job.getStartedAt(),
                job.getCompletedAt(),
                job.getCreatedAt());
    }

    private void emitProductEvent(Product product, String type, Map<String, Object> payload) {
        try {
            if (sseService != null && product != null && product.getOwner() != null && product.getOwner().getId() != null) {
                sseService.sendToUsers(java.util.Set.of(product.getOwner().getId()), type, new java.util.HashMap<>(payload));
            }
        } catch (Exception ignored) {
            // SSE is best-effort; never break analysis.
        }
    }

    private double round(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}



