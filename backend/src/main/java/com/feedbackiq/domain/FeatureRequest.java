package com.feedbackiq.domain;

import com.feedbackiq.domain.enums.Sentiment;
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

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(
        name = "feature_requests",
        uniqueConstraints = @UniqueConstraint(name = "uk_feature_feedback_key", columnNames = {"feedback_id", "normalized_key"}),
        indexes = {
                @Index(name = "idx_feature_product_key", columnList = "product_id, normalized_key"),
                @Index(name = "idx_feature_created", columnList = "created_at")
        }
)
public class FeatureRequest extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "feedback_id", nullable = false)
    private Feedback feedback;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "normalized_key", nullable = false, length = 200)
    private String normalizedKey;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "sentiment", length = 20)
    private Sentiment sentiment;

    @Enumerated(EnumType.STRING)
    @Column(name = "urgency", length = 20)
    private Urgency urgency;
}
