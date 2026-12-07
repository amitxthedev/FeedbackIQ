package com.feedbackiq.dto;

import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Emotion;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.domain.enums.IngestionStatus;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.domain.enums.Urgency;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class FeedbackDtos {

    private FeedbackDtos() {
    }

    public record FeedbackDto(
            Long id,
            Long productId,
            String productName,
            String source,
            FeedbackSourceType sourceType,
            String externalId,
            String authorName,
            String authorEmail,
            Integer rating,
            String language,
            String originalText,
            String cleanedText,
            Instant submittedAt,
            FeedbackStatus status,
            Sentiment sentiment,
            FeedbackCategory category,
            String topic,
            String subtopic,
            Emotion emotion,
            Urgency urgency,
            Severity severity,
            String summary,
            String bugDescription,
            AnalysisProvider analysisProvider,
            AnalysisMode analysisMode,
            Double analysisConfidence,
            Instant analyzedAt,
            Long issueGroupId,
            String issueTitle,
            List<String> featureRequests,
            Instant createdAt
    ) {
    }

    public record FeedbackAnalysisDto(
            Long id,
            AnalysisProvider provider,
            AnalysisMode mode,
            String modelName,
            boolean success,
            Sentiment sentiment,
            FeedbackCategory category,
            String topic,
            String subtopic,
            Emotion emotion,
            Urgency urgency,
            Severity severity,
            String summary,
            String bugDescription,
            List<String> featureRequests,
            Double confidence,
            Long latencyMs,
            String errorMessage,
            boolean primary,
            Instant createdAt
    ) {
    }

    public record FeedbackDetailDto(
            FeedbackDto feedback,
            List<FeedbackAnalysisDto> analyses,
            List<FeedbackDto> similarFeedback
    ) {
    }

    public record ManualFeedbackRequest(
            @NotBlank(message = "Feedback text is required")
            @Size(min = 3, max = 5000, message = "Feedback must be between 3 and 5000 characters")
            String text,
            @Size(max = 150) String authorName,
            @Size(max = 200) String authorEmail,
            @NotNull(message = "Rating is required")
            @Min(value = 1, message = "Rating must be between 1 and 5")
            @Max(value = 5, message = "Rating must be between 1 and 5")
            Integer rating,
            Instant submittedAt,
            FeedbackSourceType sourceType,
            String externalId
    ) {
    }

    public record PublicFeedbackRequest(
            @NotBlank(message = "Please enter your feedback")
            @Size(min = 3, max = 5000, message = "Feedback must be between 3 and 5000 characters")
            String text,
            @Size(max = 150) String authorName,
            @Size(max = 200) String authorEmail,
            @Min(value = 1, message = "Rating must be between 1 and 5")
            @Max(value = 5, message = "Rating must be between 1 and 5")
            Integer rating
    ) {
    }

    public record ApiIngestionRequest(
            @NotBlank(message = "Feedback text is required")
            @Size(min = 3, max = 5000)
            String text,
            String externalId,
            String authorName,
            String authorEmail,
            @Min(1) @Max(5) Integer rating,
            Instant submittedAt
    ) {
    }

    public record AnalysisRequest(
            @NotBlank(message = "Scope is required")
            @Pattern(regexp = "ALL|PENDING|FAILED", message = "Scope must be ALL, PENDING, or FAILED")
            String scope,
            String provider,
            @Min(1) @Max(20) Integer batchSize
    ) {
    }

    public record AnalysisJobDto(
            Long id,
            Long productId,
            AnalysisProvider provider,
            AnalysisMode mode,
            String status,
            String scope,
            int totalItems,
            int processedItems,
            int failedItems,
            String errorMessage,
            Instant startedAt,
            Instant completedAt,
            Instant createdAt
    ) {
    }

    public record RowError(int row, String message) {
    }

    public record ImportResultDto(
            Long jobId,
            String fileName,
            FeedbackSourceType sourceType,
            IngestionStatus status,
            int totalRecords,
            int successCount,
            int duplicateCount,
            int failureCount,
            int queuedForAnalysis,
            String message,
            List<RowError> errors,
            Instant startedAt,
            Instant completedAt
    ) {
    }

    public record IngestionJobDto(
            Long id,
            Long productId,
            String productName,
            FeedbackSourceType sourceType,
            String fileName,
            IngestionStatus status,
            int totalRecords,
            int successCount,
            int duplicateCount,
            int failureCount,
            String message,
            String createdBy,
            Instant startedAt,
            Instant completedAt,
            Instant createdAt
    ) {
    }

    public record FeedbackClassificationRequest(
            @NotNull Sentiment sentiment,
            @NotNull FeedbackCategory category,
            Severity severity,
            Urgency urgency,
            @Size(max = 500) String summary
    ) {
    }

    public record FeatureRequestInput(
            String name,
            String description,
            @DecimalMin("0.0") @DecimalMax("1.0") Double confidence
    ) {
    }

    public record ImportPreviewDto(
            List<String> headers,
            Map<String, String> detectedMapping,
            List<Map<String, String>> sampleRows,
            int rowCount
    ) {
    }
}
