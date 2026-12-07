package com.feedbackiq.dto;

import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.IssueStatus;
import com.feedbackiq.domain.enums.Priority;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.domain.enums.Urgency;

import java.time.Instant;
import java.util.List;

public final class AnalyticsDtos {

    private AnalyticsDtos() {
    }

    public record MetricCount(String key, String label, long count, double percent) {
    }

    public record SentimentBreakdown(
            long total,
            long positive,
            long negative,
            long neutral,
            double positivePercent,
            double negativePercent,
            double neutralPercent
    ) {
    }

    public record WowMetric(
            String key,
            String label,
            long current,
            long previous,
            double percentChange,
            String direction
    ) {
    }

    public record TrendPoint(
            String date,
            String label,
            long positive,
            long negative,
            long neutral,
            long total,
            Double averageRating
    ) {
    }

    public record TrendResponse(
            String granularity,
            String from,
            String to,
            List<TrendPoint> points,
            SentimentBreakdown totals
    ) {
    }

    public record OverviewResponse(
            Long productId,
            String productName,
            boolean demoData,
            String from,
            String to,
            long totalFeedback,
            long analyzedFeedback,
            long pendingFeedback,
            SentimentBreakdown sentiment,
            Double averageRating,
            long feedbackThisWeek,
            long feedbackPreviousWeek,
            double feedbackWowChange,
            long negativeThisWeek,
            long negativePreviousWeek,
            double negativeWowChange,
            long openIssues,
            long highPriorityIssues,
            long criticalIssues,
            long activeAnomalies,
            long featureRequestMentions,
            long distinctFeatureRequests,
            long sourceCount,
            Instant lastIngestedAt,
            List<MetricCount> topCategories,
            List<MetricCount> topTopics,
            List<MetricCount> severityDistribution,
            List<MetricCount> urgencyDistribution,
            List<MetricCount> sourceDistribution,
            List<WowMetric> wowMetrics
    ) {
    }

    public record EvidenceRef(
            Long feedbackId,
            String text,
            Sentiment sentiment,
            String submittedAt
    ) {
    }

    public record AnomalyDto(
            String id,
            String type,
            String title,
            String description,
            Severity severity,
            double score,
            String metric,
            double currentValue,
            double baselineValue,
            double percentChange,
            String periodStart,
            String periodEnd,
            List<EvidenceRef> evidence
    ) {
    }

    public record IssueDto(
            Long id,
            Long productId,
            String title,
            String description,
            FeedbackCategory category,
            Priority priority,
            double priorityScore,
            IssueStatus status,
            long feedbackCount,
            long negativeCount,
            double negativePercent,
            double avgSeverity,
            Severity dominantSeverity,
            Instant firstSeenAt,
            Instant lastSeenAt
    ) {
    }

    public record IssueDetailDto(
            IssueDto issue,
            List<FeedbackDtos.FeedbackDto> feedback,
            List<String> topPhrases
    ) {
    }

    public record FeatureDto(
            String key,
            String name,
            long requestCount,
            long negativeCount,
            double negativeContextPercent,
            Priority priority,
            double priorityScore,
            Urgency averageUrgency,
            Instant lastRequestedAt,
            List<String> exampleFeedback
    ) {
    }

    public record FeatureDetailDto(
            FeatureDto feature,
            List<FeedbackDtos.FeedbackDto> relatedFeedback
    ) {
    }

    public record RebuildIssuesResult(
            int groupsCreated,
            int groupsUpdated,
            int feedbackGrouped,
            int groupsArchived,
            long processingMs
    ) {
    }

    public record IssueStatusRequest(IssueStatus status) {
    }

    public record DuplicateClusterDto(
            String title,
            FeedbackCategory category,
            int size,
            double averageSimilarity,
            double maxSimilarity,
            List<FeedbackDtos.FeedbackDto> feedback
    ) {
    }

    public record MlClassMetrics(
            String label,
            double precision,
            double recall,
            double f1,
            long support
    ) {
    }

    public record MlMetrics(
            boolean available,
            String model,
            String dataset,
            String datasetType,
            String trainedAt,
            int trainSize,
            int testSize,
            double accuracy,
            double macroPrecision,
            double macroRecall,
            double macroF1,
            List<List<Integer>> confusionMatrix,
            List<String> labels,
            List<MlClassMetrics> perClass,
            List<String> notes,
            String baseUrl
    ) {
    }

    public record AnalysisComparison(
            long feedbackCompared,
            long sentimentAgreements,
            double sentimentAgreementPercent,
            long categoryComparisons,
            long categoryAgreements,
            double categoryAgreementPercent,
            long geminiAnalyses,
            long localAnalyses,
            String note
    ) {
    }

    public record TrendComparison(
            String currentLabel,
            String previousLabel,
            SentimentBreakdown current,
            SentimentBreakdown previous,
            double negativeChangePercent,
            double positiveChangePercent,
            long volumeChange,
            double volumeChangePercent
    ) {
    }
}
