package com.feedbackiq.domain;

import com.feedbackiq.domain.enums.FeedbackSourceType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "feedback_sources", uniqueConstraints = @UniqueConstraint(columnNames = "type"))
public class FeedbackSource extends BaseEntity {

    @Enumerated(EnumType.STRING)
    @Column(name = "type", nullable = false, length = 40)
    private FeedbackSourceType type;

    @Column(name = "name", nullable = false, length = 100)
    private String name;

    @Column(name = "description", length = 500)
    private String description;

    @Column(name = "active", nullable = false)
    private boolean active = true;

    public FeedbackSource(FeedbackSourceType type, String name, String description) {
        this.type = type;
        this.name = name;
        this.description = description;
    }
}
