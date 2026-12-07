package com.feedbackiq.domain;

import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Emotion;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.FeedbackStatus;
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
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(
        name = "feedback",
        uniqueConstraints = @UniqueConstraint(name = "uk_feedback_product_hash", columnNames = {"product_id", "content_hash"}),
        indexes = {
                @Index(name = "idx_feedback_product_submitted", columnList = "product_id, submitted_at"),
                @Index(name = "idx_feedback_product_sentiment", columnList = "product_id, sentiment"),
                @Index(name = "idx_feedback_product_category", columnList = "product_id, category"),
                @Index(name = "idx_feedback_status", columnList = "status"),
                @Index(name = "idx_feedback_source", columnList = "source_id")
        }
)
public class Feedback extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "source_id", nullable = false)
    private FeedbackSource source;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "issue_group_id")
    private IssueGroup issueGroup;

    @Column(name = "external_id", length = 150)
    private String externalId;

    @Column(name = "author_name", length = 150)
    private String authorName;

    @Column(name = "author_email", length = 200)
    private String authorEmail;

    @Column(name = "rating")
    private Integer rating;

    @Column(name = "language_code", length = 12)
    private String language;

    @Column(name = "original_text", nullable = false, columnDefinition = "TEXT")
    private String originalText;

    @Column(name = "cleaned_text", nullable = false, columnDefinition = "TEXT")
    private String cleanedText;

    @Column(name = "content_hash", nullable = false, length = 64)
    private String contentHash;

    @Column(name = "metadata_json", columnDefinition = "TEXT")
    private String metadataJson;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private FeedbackStatus status = FeedbackStatus.PENDING;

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

    @Enumerated(EnumType.STRING)
    @Column(name = "analysis_provider", length = 30)
    private AnalysisProvider analysisProvider;

    @Enumerated(EnumType.STRING)
    @Column(name = "analysis_mode", length = 20)
    private AnalysisMode analysisMode;

    @Column(name = "analysis_confidence")
    private Double analysisConfidence;

    @Column(name = "analyzed_at")
    private Instant analyzedAt;
}
