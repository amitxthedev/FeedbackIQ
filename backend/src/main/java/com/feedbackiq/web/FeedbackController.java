package com.feedbackiq.web;

import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Urgency;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.service.AnalysisService;
import com.feedbackiq.service.FeedbackService;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

@RestController
public class FeedbackController {

    private final FeedbackService feedbackService;
    private final AnalysisService analysisService;

    public FeedbackController(FeedbackService feedbackService, AnalysisService analysisService) {
        this.feedbackService = feedbackService;
        this.analysisService = analysisService;
    }

    @GetMapping("/api/products/{productId}/feedback")
    public CommonDtos.PagedResponse<FeedbackDtos.FeedbackDto> search(
            @PathVariable Long productId,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Sentiment sentiment,
            @RequestParam(required = false) FeedbackCategory category,
            @RequestParam(required = false) FeedbackSourceType sourceType,
            @RequestParam(required = false) Urgency priority,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) Boolean analyzed,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "newest") String sort) {
        return feedbackService.search(productId, q, sentiment, category, sourceType, priority, from, to,
                analyzed, page, size, sort);
    }

    @GetMapping("/api/products/{productId}/feedback/recent-negative")
    public List<FeedbackDtos.FeedbackDto> recentNegative(
            @PathVariable Long productId,
            @RequestParam(defaultValue = "10") int limit) {
        return feedbackService.recentNegative(productId, limit);
    }

    @GetMapping("/api/feedback/{feedbackId}")
    public FeedbackDtos.FeedbackDetailDto get(@PathVariable Long feedbackId) {
        return feedbackService.getDetail(feedbackId);
    }

    @PutMapping("/api/feedback/{feedbackId}/classification")
    public FeedbackDtos.FeedbackDetailDto updateClassification(
            @PathVariable Long feedbackId,
            @Valid @RequestBody FeedbackDtos.FeedbackClassificationRequest request) {
        return feedbackService.updateClassification(feedbackId, request);
    }

    @DeleteMapping("/api/feedback/{feedbackId}")
    public ResponseEntity<Void> delete(@PathVariable Long feedbackId) {
        feedbackService.delete(feedbackId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/feedback/{feedbackId}/analyses")
    public List<FeedbackDtos.FeedbackAnalysisDto> analyses(@PathVariable Long feedbackId) {
        return analysisService.history(feedbackId);
    }

    @PostMapping("/api/feedback/{feedbackId}/analyze")
    public CommonDtos.ApiMessage analyze(@PathVariable Long feedbackId,
                                         @RequestParam(required = false) String provider) {
        analysisService.analyzeSingle(feedbackId, provider);
        return new CommonDtos.ApiMessage("Analysis completed. Review the stored analysis history.");
    }
}
