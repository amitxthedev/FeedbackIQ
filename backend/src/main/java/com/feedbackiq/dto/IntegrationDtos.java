package com.feedbackiq.dto;

import java.time.Instant;

public final class IntegrationDtos {

    private IntegrationDtos() {
    }

    public record BigQueryStatusDto(
            boolean enabled,
            boolean configured,
            String projectId,
            String dataset,
            String location,
            String mode,
            String detail,
            Instant generatedAt
    ) {
    }

    public record BigQuerySyncResultDto(
            String mode,
            boolean uploadedToBigQuery,
            String destination,
            int feedbackRows,
            int analysisRows,
            String detail,
            Instant completedAt
    ) {
    }

    public record PubSubStatusDto(
            boolean enabled,
            String mode,
            String projectId,
            String topic,
            String subscription,
            boolean googleConfigured,
            String detail
    ) {
    }
}
