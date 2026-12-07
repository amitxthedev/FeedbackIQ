package com.feedbackiq.domain;

import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.IssueStatus;
import com.feedbackiq.domain.enums.Priority;
import com.feedbackiq.domain.enums.Severity;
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
        name = "issue_groups",
        uniqueConstraints = @UniqueConstraint(name = "uk_issue_product_title", columnNames = {"product_id", "normalized_title"}),
        indexes = {
                @Index(name = "idx_issue_product_priority", columnList = "product_id, priority"),
                @Index(name = "idx_issue_status", columnList = "status")
        }
)
public class IssueGroup extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "title", nullable = false, length = 250)
    private String title;

    @Column(name = "normalized_title", nullable = false, length = 250)
    private String normalizedTitle;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", length = 40)
    private FeedbackCategory category;

    @Enumerated(EnumType.STRING)
    @Column(name = "priority", nullable = false, length = 20)
    private Priority priority = Priority.LOW;

    @Column(name = "priority_score", nullable = false)
    private double priorityScore;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private IssueStatus status = IssueStatus.OPEN;

    @Column(name = "feedback_count", nullable = false)
    private long feedbackCount;

    @Column(name = "negative_count", nullable = false)
    private long negativeCount;

    @Column(name = "avg_severity", nullable = false)
    private double avgSeverity;

    @Enumerated(EnumType.STRING)
    @Column(name = "dominant_severity", length = 20)
    private Severity dominantSeverity;

    @Column(name = "first_seen_at")
    private Instant firstSeenAt;

    @Column(name = "last_seen_at")
    private Instant lastSeenAt;
}
