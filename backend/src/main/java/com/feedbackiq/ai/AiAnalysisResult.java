package com.feedbackiq.ai;

import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Emotion;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.domain.enums.Urgency;

import java.util.List;

public record AiAnalysisResult(
        Long feedbackId,
        boolean success,
        AnalysisProvider provider,
        AnalysisMode mode,
        String modelName,
        Sentiment sentiment,
        FeedbackCategory category,
        String topic,
        String subtopic,
        Emotion emotion,
        Urgency urgency,
        Severity severity,
        String summary,
        String bugDescription,
        List<AiAnalysisInput.FeatureRequestResult> featureRequests,
        Double confidence,
        String rawResponse,
        String errorMessage,
        long latencyMs
) {
    public static AiAnalysisResult failure(Long feedbackId, AnalysisProvider provider, AnalysisMode mode,
                                           String modelName, String errorMessage, long latencyMs) {
        return new AiAnalysisResult(feedbackId, false, provider, mode, modelName, null, null, null, null,
                Emotion.NEUTRAL, Urgency.LOW, Severity.LOW, null, null, List.of(), 0.0, null, errorMessage, latencyMs);
    }
}
