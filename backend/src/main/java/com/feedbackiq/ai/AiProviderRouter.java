package com.feedbackiq.ai;

import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class AiProviderRouter {

    private final Map<AnalysisProvider, AiProvider> providers = new EnumMap<>(AnalysisProvider.class);
    private final AppProperties properties;

    public AiProviderRouter(AppProperties properties, GeminiProvider geminiProvider,
                            VertexAiProvider vertexAiProvider, LocalMlProvider localMlProvider) {
        this.properties = properties;
        providers.put(AnalysisProvider.GEMINI, geminiProvider);
        providers.put(AnalysisProvider.VERTEX_AI, vertexAiProvider);
        providers.put(AnalysisProvider.LOCAL_ML, localMlProvider);
    }

    /**
     * Resolves the provider for a request.
     *
     * <p>A missing or {@code AUTO} provider means "use the configured default", which is
     * {@code LOCAL_ML}. The local scikit-learn model (with the rule baseline as a fallback)
     * is always available and analyses a full 5,000-row import in seconds, so it is the
     * sensible default. Gemini and Vertex AI are only used when the caller explicitly asks
     * for them or sets {@code AI_PROVIDER=gemini}/{@code vertex}.</p>
     */
    public AiProvider resolve(String requested) {
        String value = requested == null || requested.isBlank() ? "AUTO" : requested.trim().toUpperCase(Locale.ROOT);
        if ("AUTO".equals(value)) {
            AiProvider preferred = providers.get(autoPreference());
            if (preferred != null && preferred.available()) {
                return preferred;
            }
            return providers.get(AnalysisProvider.LOCAL_ML);
        }
        AnalysisProvider provider = parseProvider(value);
        AiProvider handler = providers.get(provider);
        if (handler == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "UNKNOWN_PROVIDER", "Unknown AI provider: " + requested);
        }
        if (!handler.available()) {
            throw new ApiException(HttpStatus.CONFLICT, "AI_NOT_CONFIGURED", handler.availabilityDetail());
        }
        return handler;
    }

    public AiProvider get(AnalysisProvider provider) {
        return providers.get(provider);
    }

    public AiProvider activeProvider() {
        return resolve("AUTO");
    }

    public List<CommonDtos.AiProviderStatusDto> statuses() {
        // LOCAL_ML is listed first because it is the default provider; the UI treats the
        // first available entry as the active/default one.
        return List.of(
                toStatus(providers.get(AnalysisProvider.LOCAL_ML), true),
                toStatus(providers.get(AnalysisProvider.GEMINI), providers.get(AnalysisProvider.GEMINI).available()),
                toStatus(providers.get(AnalysisProvider.VERTEX_AI), providers.get(AnalysisProvider.VERTEX_AI).available())
        );
    }

    private CommonDtos.AiProviderStatusDto toStatus(AiProvider provider, boolean available) {
        return new CommonDtos.AiProviderStatusDto(
                provider.provider().name(),
                provider.provider() == AnalysisProvider.LOCAL_ML ? "Local ML / rule baseline"
                        : provider.provider() == AnalysisProvider.GEMINI ? "Google Gemini" : "Google Vertex AI",
                available,
                provider.available(),
                provider.availabilityDetail(),
                provider.modelName());
    }

    /**
     * Provider used for {@code AUTO}/omitted requests, read from {@code AI_PROVIDER}.
     * Unrecognised or {@code auto} values resolve to LOCAL_ML.
     */
    private AnalysisProvider autoPreference() {
        String configured = properties.getAi().getProvider();
        if (configured != null) {
            switch (configured.trim().toLowerCase(Locale.ROOT).replace('-', '_')) {
                case "gemini" -> {
                    return AnalysisProvider.GEMINI;
                }
                case "vertex", "vertex_ai", "google_vertex" -> {
                    return AnalysisProvider.VERTEX_AI;
                }
                case "local", "local_ml", "ml", "baseline" -> {
                    return AnalysisProvider.LOCAL_ML;
                }
                default -> {
                    // "auto" and unknown values use the local model.
                }
            }
        }
        return AnalysisProvider.LOCAL_ML;
    }

    private AnalysisProvider parseProvider(String value) {
        return switch (value.replace('-', '_').replace(' ', '_')) {
            case "GEMINI" -> AnalysisProvider.GEMINI;
            case "VERTEX", "VERTEX_AI", "GOOGLE_VERTEX" -> AnalysisProvider.VERTEX_AI;
            case "LOCAL", "LOCAL_ML", "ML", "BASELINE" -> AnalysisProvider.LOCAL_ML;
            default -> throw new ApiException(HttpStatus.BAD_REQUEST, "UNKNOWN_PROVIDER",
                    "Provider must be AUTO, GEMINI, VERTEX_AI, or LOCAL_ML");
        };
    }
}
