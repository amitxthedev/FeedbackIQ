package com.feedbackiq.domain;

import com.feedbackiq.domain.enums.AnalysisProvider;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "ai_model_runs", indexes = @Index(name = "idx_model_run_created", columnList = "created_at"))
public class AiModelRun extends BaseEntity {

    @Enumerated(EnumType.STRING)
    @Column(name = "provider", nullable = false, length = 30)
    private AnalysisProvider provider;

    @Column(name = "model_name", length = 100)
    private String modelName;

    @Column(name = "operation", nullable = false, length = 50)
    private String operation;

    @Column(name = "success", nullable = false)
    private boolean success;

    @Column(name = "latency_ms")
    private Long latencyMs;

    @Column(name = "request_items", nullable = false)
    private int requestItems;

    @Column(name = "success_items", nullable = false)
    private int successItems;

    @Column(name = "failure_items", nullable = false)
    private int failureItems;

    @Column(name = "error_message", length = 1000)
    private String errorMessage;
}
