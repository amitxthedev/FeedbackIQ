package com.feedbackiq.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.feedbackiq.domain.FeatureRequest;
import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.FeedbackAnalysis;
import com.feedbackiq.dto.FeedbackDtos;
import com.feedbackiq.repository.FeatureRequestRepository;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
public class FeedbackMapper {

    private final FeatureRequestRepository featureRequestRepository;
    private final ObjectMapper objectMapper;

    public FeedbackMapper(FeatureRequestRepository featureRequestRepository, ObjectMapper objectMapper) {
        this.featureRequestRepository = featureRequestRepository;
        this.objectMapper = objectMapper;
    }

    public FeedbackDtos.FeedbackDto toDto(Feedback feedback, boolean includeFeatures) {
        List<String> features = includeFeatures
                ? featureRequestRepository.findByFeedbackIdOrderByCreatedAtAsc(feedback.getId()).stream()
                .map(FeatureRequest::getName).toList()
                : List.of();
        return new FeedbackDtos.FeedbackDto(
                feedback.getId(),
                feedback.getProduct().getId(),
                feedback.getProduct().getName(),
                feedback.getSource().getName(),
                feedback.getSource().getType(),
                feedback.getExternalId(),
                feedback.getAuthorName(),
                feedback.getAuthorEmail(),
                feedback.getRating(),
                feedback.getLanguage(),
                feedback.getOriginalText(),
                feedback.getCleanedText(),
                feedback.getSubmittedAt(),
                feedback.getStatus(),
                feedback.getSentiment(),
                feedback.getCategory(),
                feedback.getTopic(),
                feedback.getSubtopic(),
                feedback.getEmotion(),
                feedback.getUrgency(),
                feedback.getSeverity(),
                feedback.getSummary(),
                feedback.getBugDescription(),
                feedback.getAnalysisProvider(),
                feedback.getAnalysisMode(),
                feedback.getAnalysisConfidence(),
                feedback.getAnalyzedAt(),
                feedback.getIssueGroup() == null ? null : feedback.getIssueGroup().getId(),
                feedback.getIssueGroup() == null ? null : feedback.getIssueGroup().getTitle(),
                features,
                feedback.getCreatedAt());
    }

    public FeedbackDtos.FeedbackAnalysisDto toAnalysisDto(FeedbackAnalysis analysis) {
        return new FeedbackDtos.FeedbackAnalysisDto(
                analysis.getId(),
                analysis.getProvider(),
                analysis.getMode(),
                analysis.getModelName(),
                analysis.isSuccess(),
                analysis.getSentiment(),
                analysis.getCategory(),
                analysis.getTopic(),
                analysis.getSubtopic(),
                analysis.getEmotion(),
                analysis.getUrgency(),
                analysis.getSeverity(),
                analysis.getSummary(),
                analysis.getBugDescription(),
                parseFeatures(analysis.getFeatureRequestsJson()),
                analysis.getConfidence(),
                analysis.getLatencyMs(),
                analysis.getErrorMessage(),
                analysis.isPrimaryAnalysis(),
                analysis.getCreatedAt());
    }

    private List<String> parseFeatures(String json) {
        List<String> features = new ArrayList<>();
        if (json == null || json.isBlank()) {
            return features;
        }
        try {
            JsonNode node = objectMapper.readTree(json);
            if (node.isArray()) {
                for (JsonNode item : node) {
                    if (item.isTextual()) {
                        features.add(item.asText());
                    } else if (item.hasNonNull("name")) {
                        features.add(item.get("name").asText());
                    }
                }
            }
        } catch (Exception ignored) {
            // Historical malformed feature JSON is treated as empty; the original is still stored.
        }
        return features;
    }
}
