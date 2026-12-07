package com.feedbackiq.web;

import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.service.IngestionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
public class IngestionController {

    private final IngestionService ingestionService;

    public IngestionController(IngestionService ingestionService) {
        this.ingestionService = ingestionService;
    }

    @PostMapping("/api/products/{productId}/feedback")
    public ResponseEntity<FeedbackDtos.FeedbackDto> createManual(
            @PathVariable Long productId,
            @Valid @RequestBody FeedbackDtos.ManualFeedbackRequest request,
            @RequestParam(required = false) FeedbackSourceType sourceType) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ingestionService.ingestManual(productId, request, sourceType));
    }

    @PostMapping("/api/products/{productId}/ingest/file")
    public FeedbackDtos.ImportResultDto importFile(
            @PathVariable Long productId,
            @RequestPart("file") MultipartFile file,
            @RequestParam(required = false) FeedbackSourceType sourceType,
            @RequestParam(required = false) String progressKey) {
        return ingestionService.importFile(productId, file, sourceType, progressKey);
    }

    @PostMapping("/api/ingest/preview")
    public FeedbackDtos.ImportPreviewDto preview(@RequestPart("file") MultipartFile file) {
        return ingestionService.preview(file);
    }

    @GetMapping("/api/products/{productId}/ingest/jobs")
    public CommonDtos.PagedResponse<FeedbackDtos.IngestionJobDto> jobs(
            @PathVariable Long productId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ingestionService.listJobs(productId, page, size);
    }

    @GetMapping("/api/products/{productId}/ingest/jobs/{jobId}")
    public FeedbackDtos.ImportResultDto job(@PathVariable Long productId, @PathVariable Long jobId) {
        return ingestionService.getJob(productId, jobId);
    }

    @GetMapping("/api/ingest/jobs")
    public CommonDtos.PagedResponse<FeedbackDtos.IngestionJobDto> allJobs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ingestionService.listAllJobs(page, size);
    }
}
