package com.feedbackiq.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.List;

@Service
public class GeminiProvider implements AiProvider {

    private static final Logger log = LoggerFactory.getLogger(GeminiProvider.class);

    private final AppProperties properties;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public GeminiProvider(AppProperties properties, RestClient aiRestClient, ObjectMapper objectMapper) {
        this.properties = properties;
        this.restClient = aiRestClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public AnalysisProvider provider() {
        return AnalysisProvider.GEMINI;
    }

    @Override
    public AnalysisMode mode() {
        return AnalysisMode.LLM;
    }

    @Override
    public String modelName() {
        return properties.getAi().getGemini().getModel();
    }

    @Override
    public boolean available() {
        String key = properties.getAi().getGemini().getApiKey();
        return key != null && !key.isBlank();
    }

    @Override
    public String availabilityDetail() {
        return available()
                ? "Gemini API key is configured. Model: " + modelName()
                : "GEMINI_API_KEY is not configured. Set it to enable Gemini analysis.";
    }

    @Override
    public List<AiAnalysisResult> analyzeBatch(List<AiAnalysisInput> inputs) {
        if (!available()) {
            throw new AiProviderException("Gemini is not configured. Set GEMINI_API_KEY.");
        }
        if (inputs.isEmpty()) {
            return List.of();
        }
        long start = System.currentTimeMillis();
        try {
            ObjectNode body = objectMapper.createObjectNode();
            ObjectNode system = body.putObject("systemInstruction");
            system.putArray("parts").addObject().put("text", LlmPipelineSupport.SYSTEM_PROMPT);
            body.putArray("contents").addObject()
                    .put("role", "user")
                    .putArray("parts").addObject().put("text", LlmPipelineSupport.buildUserPrompt(inputs));
            ObjectNode generation = body.putObject("generationConfig");
            generation.put("temperature", 0.15);
            generation.put("topP", 0.8);
            generation.put("maxOutputTokens", 8192);
            generation.put("responseMimeType", "application/json");
            generation.set("responseSchema", LlmPipelineSupport.responseSchema());

            String baseUrl = properties.getAi().getGemini().getBaseUrl().replaceAll("/$", "");
            String model = properties.getAi().getGemini().getModel();
            String key = properties.getAi().getGemini().getApiKey();
            String response = postWithRetry(
                    baseUrl + "/models/" + model + ":generateContent",
                    key,
                    objectMapper.writeValueAsString(body));

            long latency = System.currentTimeMillis() - start;
            String text = extractText(response);
            if (text == null || text.isBlank()) {
                throw new AiProviderException("Gemini returned an empty response");
            }
            return LlmPipelineSupport.parse(text, inputs, provider(), modelName(), latency);
        } catch (RestClientResponseException ex) {
            String detail = ex.getResponseBodyAsString();
            String safeDetail = sanitize(detail);
            log.warn("Gemini API error status={} body={}", ex.getStatusCode().value(), safeDetail);
            throw new AiProviderException("Gemini API error (" + ex.getStatusCode().value() + "). " + summarize(safeDetail));
        } catch (AiProviderException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Gemini call failed: {}", ex.getMessage());
            throw new AiProviderException("Gemini request failed: " + ex.getMessage(), ex);
        }
    }

    /**
     * Generates a short grounded answer from provided context. Used by the assistant.
     * Returns plain text. Throws AiProviderException on failure.
     */
    public String generateText(String systemPrompt, String userPrompt) {
        if (!available()) {
            throw new AiProviderException("Gemini is not configured. Set GEMINI_API_KEY.");
        }
        try {
            ObjectNode body = objectMapper.createObjectNode();
            ObjectNode system = body.putObject("systemInstruction");
            system.putArray("parts").addObject().put("text", systemPrompt);
            body.putArray("contents").addObject()
                    .put("role", "user")
                    .putArray("parts").addObject().put("text", userPrompt);
            ObjectNode generation = body.putObject("generationConfig");
            generation.put("temperature", 0.2);
            generation.put("topP", 0.9);
            generation.put("maxOutputTokens", 700);
            generation.put("responseMimeType", "text/plain");

            String baseUrl = properties.getAi().getGemini().getBaseUrl().replaceAll("/$", "");
            String model = properties.getAi().getGemini().getModel();
            String key = properties.getAi().getGemini().getApiKey();
            String response = postWithRetry(
                    baseUrl + "/models/" + model + ":generateContent",
                    key,
                    objectMapper.writeValueAsString(body));
            String text = extractText(response);
            if (text == null || text.isBlank()) {
                throw new AiProviderException("Gemini returned an empty response");
            }
            return text.trim();
        } catch (AiProviderException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Gemini text generation failed: {}", ex.getMessage());
            throw new AiProviderException("Gemini request failed: " + ex.getMessage(), ex);
        }
    }

    /**
     * Sends the request, retrying only transient failures (rate limits and 5xx).
     * Permanent errors such as an invalid key or malformed request fail fast so a
     * bulk job cannot spend hours retrying a request that will never succeed.
     */
    private String postWithRetry(String uri, String key, String body) throws Exception {
        final int maxAttempts = 3;
        for (int attempt = 1; ; attempt++) {
            try {
                return restClient.post()
                        .uri(uri)
                        .header("x-goog-api-key", key)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .body(String.class);
            } catch (RestClientResponseException ex) {
                int status = ex.getStatusCode().value();
                boolean retryable = status == 429 || status >= 500;
                if (!retryable || attempt >= maxAttempts) {
                    throw ex;
                }
                long waitMs = status == 429 ? 5_000L * attempt : 2_000L * attempt;
                log.warn("Gemini transient status={} attempt={}/{}; retrying in {} ms",
                        status, attempt, maxAttempts, waitMs);
                try {
                    Thread.sleep(waitMs);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw ex;
                }
            }
        }
    }

    private String extractText(String response) throws Exception {
        if (response == null) {
            return null;
        }
        JsonNode root = objectMapper.readTree(response);
        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            String blockReason = root.path("promptFeedback").path("blockReason").asText(null);
            throw new AiProviderException(blockReason != null
                    ? "Gemini blocked the request: " + blockReason
                    : "Gemini returned no candidates");
        }
        JsonNode parts = candidates.get(0).path("content").path("parts");
        StringBuilder builder = new StringBuilder();
        if (parts.isArray()) {
            for (JsonNode part : parts) {
                if (part.hasNonNull("text")) {
                    builder.append(part.get("text").asText());
                }
            }
        }
        return builder.toString();
    }

    private String summarize(String body) {
        if (body == null || body.isBlank()) {
            return "No error details returned.";
        }
        return body.length() > 300 ? body.substring(0, 300) : body;
    }

    private String sanitize(String body) {
        if (body == null) {
            return null;
        }
        return body.replaceAll("AIza[0-9A-Za-z_-]{20,}", "[redacted]");
    }
}
