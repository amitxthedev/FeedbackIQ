package com.feedbackiq.dto;

import org.springframework.data.domain.Page;

import java.time.Instant;
import java.util.List;
import java.util.function.Function;

public final class CommonDtos {

    private CommonDtos() {
    }

    public record PagedResponse<T>(
            List<T> content,
            int page,
            int size,
            long totalElements,
            int totalPages,
            boolean first,
            boolean last
    ) {
        public static <S, T> PagedResponse<T> from(Page<S> page, Function<S, T> mapper) {
            return new PagedResponse<>(
                    page.getContent().stream().map(mapper).toList(),
                    page.getNumber(),
                    page.getSize(),
                    page.getTotalElements(),
                    page.getTotalPages(),
                    page.isFirst(),
                    page.isLast());
        }
    }

    public record ApiMessage(String message) {
    }

    public record SystemStatusDto(
            String application,
            String version,
            String profile,
            String database,
            boolean geminiConfigured,
            boolean vertexConfigured,
            String activeAiProvider,
            boolean localMlConfigured,
            boolean localMlReachable,
            String localMlModel,
            boolean bigqueryEnabled,
            String bigqueryProject,
            String bigqueryDataset,
            boolean pubsubEnabled,
            String pubsubMode,
            long totalFeedback,
            long totalAnalyses,
            long pendingAnalyses,
            Instant generatedAt
    ) {
    }

    public record AiProviderStatusDto(
            String id,
            String name,
            boolean available,
            boolean configured,
            String detail,
            String model
    ) {
    }

    public record MlStatusDto(
            boolean enabled,
            boolean reachable,
            String model,
            String detail,
            String baseUrl,
            Instant generatedAt
    ) {
    }
}
