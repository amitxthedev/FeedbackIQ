package com.feedbackiq.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class AssistantDtos {

    private AssistantDtos() {
    }

    public record AssistantRequest(
            @NotBlank(message = "Please enter a question")
            @Size(max = 1000, message = "Question must be at most 1000 characters")
            String question,
            Instant from,
            Instant to
    ) {
    }

    public record GroundedFact(String label, String value) {
    }

    public record AssistantResponse(
            String answer,
            String generatedBy,
            String provider,
            String dataWindowFrom,
            String dataWindowTo,
            List<GroundedFact> groundedFacts,
            List<AnalyticsDtos.EvidenceRef> evidence,
            List<String> suggestedQuestions,
            String warning,
            long latencyMs
    ) {
    }
}
