package com.feedbackiq.web;

import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.service.AnalysisService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AnalysisController {

    private final AnalysisService analysisService;

    public AnalysisController(AnalysisService analysisService) {
        this.analysisService = analysisService;
    }

    @PostMapping("/api/products/{productId}/analysis")
    public ResponseEntity<FeedbackDtos.AnalysisJobDto> start(
            @PathVariable Long productId,
            @Valid @RequestBody FeedbackDtos.AnalysisRequest request) {
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(analysisService.startJob(productId, request));
    }

    @GetMapping("/api/products/{productId}/analysis/jobs")
    public CommonDtos.PagedResponse<FeedbackDtos.AnalysisJobDto> jobs(
            @PathVariable Long productId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return analysisService.jobs(productId, page, size);
    }

    @GetMapping("/api/products/{productId}/analysis/jobs/{jobId}")
    public FeedbackDtos.AnalysisJobDto job(@PathVariable Long productId, @PathVariable Long jobId) {
        return analysisService.job(productId, jobId);
    }

    @GetMapping("/api/products/{productId}/analysis/comparison")
    public AnalyticsDtos.AnalysisComparison comparison(@PathVariable Long productId) {
        return analysisService.comparison(productId);
    }
}
