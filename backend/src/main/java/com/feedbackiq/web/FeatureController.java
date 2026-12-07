package com.feedbackiq.web;

import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.service.FeatureRequestService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;

@RestController
public class FeatureController {

    private final FeatureRequestService featureRequestService;

    public FeatureController(FeatureRequestService featureRequestService) {
        this.featureRequestService = featureRequestService;
    }

    @GetMapping("/api/products/{productId}/features")
    public List<AnalyticsDtos.FeatureDto> list(
            @PathVariable Long productId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from) {
        return featureRequestService.list(productId, from);
    }

    @GetMapping("/api/products/{productId}/features/{key}")
    public AnalyticsDtos.FeatureDetailDto detail(@PathVariable Long productId, @PathVariable String key) {
        return featureRequestService.detail(productId, key);
    }
}
