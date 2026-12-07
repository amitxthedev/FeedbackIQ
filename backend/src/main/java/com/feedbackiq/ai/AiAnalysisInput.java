package com.feedbackiq.ai;

import java.util.List;

public record AiAnalysisInput(
        Long feedbackId,
        String text,
        Integer rating,
        String source,
        String productName
) {
    public record FeatureRequestResult(String name, String description, Double confidence) {
    }
}
