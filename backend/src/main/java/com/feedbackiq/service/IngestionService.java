package com.feedbackiq.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.FeedbackSource;
import com.feedbackiq.domain.IngestionJob;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.domain.enums.IngestionStatus;
import com.feedbackiq.domain.enums.NotificationType;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.event.IngestionEventPublisher;
import com.feedbackiq.exception.ApiException;
import com.feedbackiq.exception.NotFoundException;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.FeedbackSourceRepository;
import com.feedbackiq.repository.IngestionJobRepository;
import com.feedbackiq.security.CurrentUserService;
import com.feedbackiq.util.TextUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class IngestionService {

    private static final Logger log = LoggerFactory.getLogger(IngestionService.class);

    /**
     * Rows are inserted in chunks so a large import stays within MySQL's packet/lock limits and
     * progress can be reported between chunks instead of blocking for the whole file.
     */
    private static final int IMPORT_CHUNK_SIZE = 250;

    /**
     * Products with an import currently running. Prevents a second concurrent upload from
     * queueing behind row inserts and tripping MySQL's lock-wait timeout.
     */
    private final Set<Long> activeImports = ConcurrentHashMap.newKeySet();

    private final FeedbackRepository feedbackRepository;
    private final FeedbackSourceRepository sourceRepository;
    private final IngestionJobRepository ingestionJobRepository;
    private final ProductAccessService productAccessService;
    private final FeedbackFileParser fileParser;
    private final FeedbackMapper feedbackMapper;
    private final IngestionEventPublisher eventPublisher;
    private final AnalysisService analysisService;
    private final CurrentUserService currentUserService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final SseService sseService;

    public IngestionService(FeedbackRepository feedbackRepository, FeedbackSourceRepository sourceRepository,
                            IngestionJobRepository ingestionJobRepository, ProductAccessService productAccessService,
                            FeedbackFileParser fileParser, FeedbackMapper feedbackMapper,
                            IngestionEventPublisher eventPublisher, AnalysisService analysisService,
                            CurrentUserService currentUserService,
                            NotificationService notificationService, AuditService auditService, ObjectMapper objectMapper,
                            SseService sseService) {
        this.feedbackRepository = feedbackRepository;
        this.sourceRepository = sourceRepository;
        this.ingestionJobRepository = ingestionJobRepository;
        this.productAccessService = productAccessService;
        this.fileParser = fileParser;
        this.feedbackMapper = feedbackMapper;
        this.eventPublisher = eventPublisher;
        this.analysisService = analysisService;
        this.currentUserService = currentUserService;
        this.notificationService = notificationService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.sseService = sseService;
    }

    @Transactional
    public FeedbackDtos.FeedbackDto ingestManual(Long productId, FeedbackDtos.ManualFeedbackRequest request,
                                                 FeedbackSourceType requestedSource) {
        Product product = productAccessService.requireProduct(productId);
        ensureActive(product);
        FeedbackSourceType sourceType = requestedSource == null ? FeedbackSourceType.MANUAL : requestedSource;
        Feedback feedback = createFeedback(product, sourceType, request.text(), request.authorName(),
                request.authorEmail(), request.rating(), request.submittedAt(), request.externalId(), true);
        auditService.log("FEEDBACK_CREATED", "Feedback", feedback.getId(), "Manual feedback for " + product.getName());
        queueAnalysis(product, feedback);
        return feedbackMapper.toDto(feedback, false);
    }

    @Transactional
    public void ingestPublic(String publicKey, FeedbackDtos.PublicFeedbackRequest request) {
        Product product = productAccessService.requirePublicProduct(publicKey);
        ensureActive(product);
        Feedback feedback = createFeedback(product, FeedbackSourceType.WEB_FORM, request.text(), request.authorName(),
                request.authorEmail(), request.rating(), Instant.now(), null, true);
        auditService.log("FEEDBACK_RECEIVED_WEB_FORM", "Feedback", feedback.getId(), "Web form submission for " + product.getName());
        queueAnalysis(product, feedback);
    }

    @Transactional
    public void ingestApi(String publicKey, FeedbackDtos.ApiIngestionRequest request) {
        Product product = productAccessService.requirePublicProduct(publicKey);
        ensureActive(product);
        Feedback feedback = createFeedback(product, FeedbackSourceType.REST_API, request.text(), request.authorName(),
                request.authorEmail(), request.rating(), request.submittedAt(), request.externalId(), true);
        auditService.log("FEEDBACK_RECEIVED_API", "Feedback", feedback.getId(), "API ingestion for " + product.getName());
        queueAnalysis(product, feedback);
    }

    @Transactional
    public FeedbackDtos.ImportResultDto importFile(Long productId, MultipartFile file,
                                                   FeedbackSourceType requestedSource, String progressKey) {
        Product product = productAccessService.requireProduct(productId);
        ensureActive(product);
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "EMPTY_FILE", "Please select a CSV or Excel file");
        }
        String filename = file.getOriginalFilename() == null ? "upload" : file.getOriginalFilename();
        String lower = filename.toLowerCase(Locale.ROOT);
        if (!(lower.endsWith(".csv") || lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".txt"))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILE_TYPE", "Only CSV, XLSX, and XLS files are supported");
        }
        if (file.getSize() > 10L * 1024 * 1024) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "FILE_TOO_LARGE", "The uploaded file exceeds the 10 MB limit");
        }
        FeedbackSourceType sourceType = requestedSource;
        if (sourceType == null) {
            sourceType = lower.endsWith(".csv") || lower.endsWith(".txt")
                    ? FeedbackSourceType.CSV_UPLOAD : FeedbackSourceType.EXCEL_UPLOAD;
        }
        if (sourceType != FeedbackSourceType.CSV_UPLOAD && sourceType != FeedbackSourceType.EXCEL_UPLOAD) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SOURCE", "File imports must use CSV_UPLOAD or EXCEL_UPLOAD");
        }
        FeedbackSource source = source(sourceType);
        User actor = currentUserService.requireUser();

        // One import per product at a time. Without this a retry (or a second tab) starts a
        // parallel transaction that waits on row locks until MySQL aborts it with a
        // "Lock wait timeout exceeded" error.
        if (!activeImports.add(productId)) {
            throw new ApiException(HttpStatus.CONFLICT, "IMPORT_IN_PROGRESS",
                    "An import for this product is already running. Wait for it to finish before starting another.");
        }
        try {
            return runFileImport(product, source, sourceType, file, filename, actor, progressKey);
        } finally {
            activeImports.remove(productId);
        }
    }

    private FeedbackDtos.ImportResultDto runFileImport(Product product, FeedbackSource source,
                                                       FeedbackSourceType sourceType, MultipartFile file,
                                                       String filename, User actor, String progressKey) {
        IngestionJob job = new IngestionJob();
        job.setProduct(product);
        job.setSourceType(sourceType);
        job.setFileName(filename);
        job.setCreatedBy(actor);
        job.setStartedAt(Instant.now());

        FeedbackFileParser.ParseResult parsed;
        try {
            parsed = fileParser.parse(file, filename);
        } catch (IllegalArgumentException ex) {
            job.setStatus(IngestionStatus.FAILED);
            job.setMessage(ex.getMessage());
            job.setCompletedAt(Instant.now());
            job.setReportJson("[]");
            ingestionJobRepository.save(job);
            auditService.log("FEEDBACK_IMPORT_FAILED", "IngestionJob", job.getId(), ex.getMessage());
            emitImportProgress(actor.getId(), product.getId(), progressKey, "failed", 0, 0, 0, 0, 0);
            throw new ApiException(HttpStatus.BAD_REQUEST, "IMPORT_FAILED", ex.getMessage());
        } catch (Exception ex) {
            job.setStatus(IngestionStatus.FAILED);
            job.setMessage("Unable to read the file: " + ex.getMessage());
            job.setCompletedAt(Instant.now());
            job.setReportJson("[]");
            ingestionJobRepository.save(job);
            log.warn("File parsing failed for {}", filename, ex);
            emitImportProgress(actor.getId(), product.getId(), progressKey, "failed", 0, 0, 0, 0, 0);
            throw new ApiException(HttpStatus.BAD_REQUEST, "IMPORT_FAILED", "Unable to read the uploaded file");
        }

        List<FeedbackDtos.RowError> errors = new ArrayList<>(parsed.errors());
        int success = 0;
        int duplicates = 0;
        int failures = parsed.errors().size();
        int total = parsed.rows().size() + failures;
        Instant now = Instant.now();
        int processed = 0;
        List<Feedback> batch = new ArrayList<>(IMPORT_CHUNK_SIZE);

        // Load every existing hash for this product once, then use Set.add() to detect both
        // duplicates already in the database and repeated rows within the same file. This
        // replaces up to 5,000 per-row duplicate SELECTs with a single query.
        Set<String> knownHashes = new HashSet<>(feedbackRepository.findContentHashesByProductId(product.getId()));

        emitImportProgress(actor.getId(), product.getId(), progressKey, "processing",
                0, total, 0, 0, failures);

        for (FeedbackFileParser.ParsedRow row : parsed.rows()) {
            processed++;
            String hash = TextUtils.contentHash(String.valueOf(product.getId()), row.text());
            if (!knownHashes.add(hash)) {
                duplicates++;
            } else {
                Feedback feedback = new Feedback();
                feedback.setProduct(product);
                feedback.setSource(source);
                feedback.setOriginalText(TextUtils.normalize(row.text()));
                feedback.setCleanedText(TextUtils.cleanForNlp(row.text()));
                feedback.setContentHash(hash);
                feedback.setAuthorName(row.authorName());
                feedback.setAuthorEmail(row.authorEmail());
                feedback.setRating(row.rating());
                feedback.setExternalId(row.externalId());
                feedback.setLanguage(row.language() != null ? row.language() : TextUtils.detectLanguage(row.text()));
                feedback.setSubmittedAt(sanitizeDate(row.submittedAt(), now));
                feedback.setStatus(com.feedbackiq.domain.enums.FeedbackStatus.PENDING);
                feedback.setMetadataJson("{\"ingestion\":\"file\"}");
                batch.add(feedback);
                success++;
            }
            if (batch.size() >= IMPORT_CHUNK_SIZE) {
                feedbackRepository.saveAll(batch);
                feedbackRepository.flush();
                batch.clear();
            }
            if (processed % IMPORT_CHUNK_SIZE == 0) {
                emitImportProgress(actor.getId(), product.getId(), progressKey, "processing",
                        processed, total, success, duplicates, failures);
            }
        }
        if (!batch.isEmpty()) {
            feedbackRepository.saveAll(batch);
            feedbackRepository.flush();
            batch.clear();
        }

        job.setTotalRecords(total);
        job.setSuccessCount(success);
        job.setDuplicateCount(duplicates);
        job.setFailureCount(failures);
        job.setStatus(failures == 0 ? IngestionStatus.COMPLETED
                : success > 0 ? IngestionStatus.PARTIAL : IngestionStatus.FAILED);
        job.setMessage(buildMessage(success, duplicates, failures));
        job.setCompletedAt(Instant.now());
        try {
            job.setReportJson(objectMapper.writeValueAsString(errors));
        } catch (Exception ex) {
            job.setReportJson("[]");
        }
        job = ingestionJobRepository.save(job);

        if (product.isAutoAnalyze() && success > 0) {
            // One durable analysis job for the whole import instead of one publish per row.
            // The listener fires after this transaction commits and runs the job asynchronously.
            analysisService.enqueueImportJob(product, actor);
        }
        notificationService.notifyUser(product.getOwner(), product, NotificationType.INGESTION,
                "Import completed: " + product.getName(), job.getMessage(),
                failures > 0 ? Severity.MEDIUM : Severity.LOW, "/imports");
        auditService.log("FEEDBACK_IMPORTED", "IngestionJob", job.getId(),
                "Imported " + success + " records (" + duplicates + " duplicates, " + failures + " failures)");

        emitImportProgress(actor.getId(), product.getId(), progressKey, "completed",
                total, total, success, duplicates, failures);

        return new FeedbackDtos.ImportResultDto(job.getId(), filename, sourceType, job.getStatus(),
                job.getTotalRecords(), success, duplicates, failures, product.isAutoAnalyze() ? success : 0,
                job.getMessage(), errors, job.getStartedAt(), job.getCompletedAt());
    }

    private void emitImportProgress(Long userId, Long productId, String progressKey, String phase,
                                    int processed, int total, int imported, int duplicates, int failed) {
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("progressKey", progressKey == null ? "" : progressKey);
            payload.put("productId", productId);
            payload.put("phase", phase);
            payload.put("processed", processed);
            payload.put("total", total);
            payload.put("imported", imported);
            payload.put("duplicates", duplicates);
            payload.put("failed", failed);
            payload.put("percent", total <= 0 ? 100 : Math.min(100, (int) Math.floor(processed * 100.0 / total)));
            sseService.sendToUsers(Set.of(userId), "import.progress", payload);
        } catch (Exception ignored) {
            // Live progress is best-effort and must never break the import itself.
        }
    }

    private Feedback createFeedback(Product product, FeedbackSourceType type, String rawText, String authorName,
                                    String authorEmail, Integer rating, Instant submittedAt, String externalId,
                                    boolean validateDuplicate) {
        String text = TextUtils.normalize(rawText);
        if (text == null || text.length() < 3) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEEDBACK", "Feedback must be at least 3 characters");
        }
        if (text.length() > 5000) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FEEDBACK", "Feedback must be at most 5000 characters");
        }
        if (rating != null && (rating < 1 || rating > 5)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_RATING", "Rating must be between 1 and 5");
        }
        if (authorEmail != null && !authorEmail.isBlank()
                && !authorEmail.matches("^[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", "Enter a valid author email");
        }
        String hash = TextUtils.contentHash(String.valueOf(product.getId()), text);
        if (validateDuplicate && feedbackRepository.existsByProductIdAndContentHash(product.getId(), hash)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_FEEDBACK", "This feedback has already been submitted");
        }
        Feedback feedback = new Feedback();
        feedback.setProduct(product);
        feedback.setSource(source(type));
        feedback.setOriginalText(text);
        feedback.setCleanedText(TextUtils.cleanForNlp(text));
        feedback.setContentHash(hash);
        feedback.setAuthorName(limit(authorName, 150));
        feedback.setAuthorEmail(limit(authorEmail, 200));
        feedback.setRating(rating);
        feedback.setExternalId(limit(externalId, 150));
        feedback.setLanguage(TextUtils.detectLanguage(text));
        feedback.setSubmittedAt(sanitizeDate(submittedAt, Instant.now()));
        feedback.setStatus(com.feedbackiq.domain.enums.FeedbackStatus.PENDING);
        feedback.setMetadataJson("{\"ingestion\":\"direct\"}");
        return feedbackRepository.save(feedback);
    }

    private void queueAnalysis(Product product, Feedback feedback) {
        emitProductEvent(product, "feedback.created", Map.of(
                "entityType", "feedback",
                "entityId", feedback.getId(),
                "productId", product.getId(),
                "status", feedback.getStatus().name()
        ));
        if (product.isAutoAnalyze()) {
            eventPublisher.publish(feedback.getId());
        }
    }

    private void emitProductEvent(Product product, String type, Map<String, Object> payload) {
        try {
            if (product != null && product.getOwner() != null && product.getOwner().getId() != null) {
                sseService.sendToUsers(Set.of(product.getOwner().getId()), type, new java.util.HashMap<>(payload));
            }
        } catch (Exception ignored) {
            // SSE is best-effort; never break ingestion.
        }
    }

    private FeedbackSource source(FeedbackSourceType type) {
        return sourceRepository.findByType(type)
                .orElseThrow(() -> new IllegalStateException("Missing feedback source " + type));
    }

    /**
     * Previews an upload before any rows are persisted. Returns the detected column mapping
     * and a validated sample so the user can confirm the import configuration.
     */
    @Transactional(readOnly = true)
    public FeedbackDtos.ImportPreviewDto preview(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "EMPTY_FILE", "Please select a CSV or Excel file");
        }
        String filename = file.getOriginalFilename() == null ? "upload" : file.getOriginalFilename();
        String lower = filename.toLowerCase(Locale.ROOT);
        if (!(lower.endsWith(".csv") || lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".txt"))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILE_TYPE", "Only CSV, XLSX, and XLS files are supported");
        }
        if (file.getSize() > 10L * 1024 * 1024) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "FILE_TOO_LARGE", "The uploaded file exceeds the 10 MB limit");
        }
        try {
            FeedbackFileParser.PreviewResult preview = fileParser.preview(file, filename);
            return new FeedbackDtos.ImportPreviewDto(preview.headers(), preview.detectedMapping(),
                    preview.sampleRows(), preview.rowCount());
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "PREVIEW_FAILED", ex.getMessage());
        } catch (Exception ex) {
            log.warn("File preview failed for {}", filename, ex);
            throw new ApiException(HttpStatus.BAD_REQUEST, "PREVIEW_FAILED", "Unable to read the uploaded file");
        }
    }

    @Transactional(readOnly = true)
    public CommonDtos.PagedResponse<FeedbackDtos.IngestionJobDto> listJobs(Long productId, int page, int size) {
        productAccessService.requireProduct(productId);
        Page<IngestionJob> jobs = ingestionJobRepository.findByProductIdOrderByCreatedAtDesc(productId,
                PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100)));
        return CommonDtos.PagedResponse.from(jobs, this::toJobDto);
    }

    @Transactional(readOnly = true)
    public CommonDtos.PagedResponse<FeedbackDtos.IngestionJobDto> listAllJobs(int page, int size) {
        Page<IngestionJob> jobs = ingestionJobRepository.findAllByOrderByCreatedAtDesc(
                PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 100)));
        return CommonDtos.PagedResponse.from(jobs, this::toJobDto);
    }

    @Transactional(readOnly = true)
    public FeedbackDtos.ImportResultDto getJob(Long productId, Long jobId) {
        productAccessService.requireProduct(productId);
        IngestionJob job = ingestionJobRepository.findByIdAndProductId(jobId, productId)
                .orElseThrow(() -> new NotFoundException("Import job not found"));
        List<FeedbackDtos.RowError> errors = new ArrayList<>();
        try {
            if (job.getReportJson() != null) {
                FeedbackDtos.RowError[] parsed = objectMapper.readValue(job.getReportJson(), FeedbackDtos.RowError[].class);
                errors = List.of(parsed);
            }
        } catch (Exception ignored) {
            // Keep an empty error report if historical JSON is malformed.
        }
        return new FeedbackDtos.ImportResultDto(job.getId(), job.getFileName(), job.getSourceType(), job.getStatus(),
                job.getTotalRecords(), job.getSuccessCount(), job.getDuplicateCount(), job.getFailureCount(),
                0, job.getMessage(), errors, job.getStartedAt(), job.getCompletedAt());
    }

    private FeedbackDtos.IngestionJobDto toJobDto(IngestionJob job) {
        return new FeedbackDtos.IngestionJobDto(
                job.getId(),
                job.getProduct().getId(),
                job.getProduct().getName(),
                job.getSourceType(),
                job.getFileName(),
                job.getStatus(),
                job.getTotalRecords(),
                job.getSuccessCount(),
                job.getDuplicateCount(),
                job.getFailureCount(),
                job.getMessage(),
                job.getCreatedBy() == null ? "System" : job.getCreatedBy().getFullName(),
                job.getStartedAt(),
                job.getCompletedAt(),
                job.getCreatedAt());
    }

    private void ensureActive(Product product) {
        if (product.getStatus() == com.feedbackiq.domain.enums.ProductStatus.ARCHIVED) {
            throw new ApiException(HttpStatus.CONFLICT, "PRODUCT_ARCHIVED", "This product is archived and cannot receive feedback");
        }
    }

    private Instant sanitizeDate(Instant submittedAt, Instant now) {
        if (submittedAt == null) {
            return now;
        }
        if (submittedAt.isAfter(now.plus(1, ChronoUnit.DAYS))) {
            return now;
        }
        if (submittedAt.isBefore(Instant.parse("2000-01-01T00:00:00Z"))) {
            return now;
        }
        return submittedAt;
    }

    private String buildMessage(int success, int duplicates, int failures) {
        return success + " imported, " + duplicates + " duplicates skipped, " + failures + " invalid records";
    }

    private String limit(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }
}

