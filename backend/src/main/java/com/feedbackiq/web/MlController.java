package com.feedbackiq.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.service.MlService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MlController {

    private final MlService mlService;

    public MlController(MlService mlService) {
        this.mlService = mlService;
    }

    @GetMapping("/api/ml/status")
    public CommonDtos.MlStatusDto status() {
        return mlService.status();
    }

    @GetMapping("/api/ml/metrics")
    public AnalyticsDtos.MlMetrics metrics() {
        return mlService.metrics();
    }

    @GetMapping("/api/ml/training/status")
    public JsonNode trainingStatus() {
        return mlService.trainingStatus();
    }

    @GetMapping("/api/ml/models")
    public JsonNode models() {
        return mlService.models();
    }

    @GetMapping("/api/ml/models/active")
    public JsonNode activeModel() {
        return mlService.activeModel();
    }

    @GetMapping("/api/ml/models/history")
    public JsonNode modelHistory(@RequestParam(defaultValue = "50") int limit) {
        return mlService.modelHistory(limit);
    }

    @GetMapping("/api/products/{productId}/ml/comparison")
    public AnalyticsDtos.AnalysisComparison comparison(@PathVariable Long productId) {
        return mlService.comparison(productId);
    }
}
