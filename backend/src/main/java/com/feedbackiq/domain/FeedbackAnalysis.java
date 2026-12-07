package com.feedbackiq.domain;

import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Emotion;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.domain.enums.Urgency;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(
        name = "feedback_analysis",
        indexes = {
                @Index(name = "idx_analysis_feedback", columnList = "feedback_id, created_at"),
                @Index(name = "idx_analysis_provider", columnList = "provider")
        }
)
public class FeedbackAnalysis extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "feedback_id", nullable = false)
    private Feedback feedback;

    @Enumerated(EnumType.STRING)
    @Column(name = "provider", nullable = false, length = 30)
    private AnalysisProvider provider;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode", nullable = false, length = 20)
    private AnalysisMode mode;

    @Column(name = "model_name", length = 100)
    private String modelName;

    @Column(name = "success", nullable = false)
    private boolean success;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "latency_ms")
    private Long latencyMs;

    @Enumerated(EnumType.STRING)
    @Column(name = "sentiment", length = 20)
    private Sentiment sentiment;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", length = 40)
    private FeedbackCategory category;

    @Column(name = "topic", length = 180)
    private String topic;

    @Column(name = "subtopic", length = 180)
    private String subtopic;

    @Enumerated(EnumType.STRING)
    @Column(name = "emotion", length = 30)
    private Emotion emotion;

    @Enumerated(EnumType.STRING)
    @Column(name = "urgency", length = 20)
    private Urgency urgency;

    @Enumerated(EnumType.STRING)
    @Column(name = "severity", length = 20)
    private Severity severity;

    @Column(name = "summary", columnDefinition = "TEXT")
    private String summary;

    @Column(name = "bug_description", columnDefinition = "TEXT")
    private String bugDescription;

    @Column(name = "feature_requests_json", columnDefinition = "TEXT")
    private String featureRequestsJson;

    @Column(name = "confidence")
    private Double confidence;

    @Column(name = "raw_response", columnDefinition = "TEXT")
    private String rawResponse;

    @Column(name = "primary_analysis", nullable = false)
    private boolean primaryAnalysis;
}
