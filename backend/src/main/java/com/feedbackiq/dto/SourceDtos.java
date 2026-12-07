package com.feedbackiq.dto;

import com.feedbackiq.domain.enums.FeedbackSourceType;

import java.time.Instant;

public final class SourceDtos {

    private SourceDtos() {
    }

    public record SourceDto(
            Long id,
            FeedbackSourceType type,
            String name,
            String description,
            boolean active,
            long feedbackCount,
            Instant lastIngestedAt
    ) {
    }

    public record SourceOverviewDto(
            long totalSources,
            long activeSources,
            long totalFeedback,
            Instant lastIngestedAt
    ) {
    }
}
