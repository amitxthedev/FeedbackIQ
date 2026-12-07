package com.feedbackiq.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.Sentiment;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Component
public class LocalMlClient {

    public record MlPrediction(Sentiment sentiment, double confidence,
                               FeedbackCategory category, double categoryConfidence) {
    }

    public record MlHealth(boolean reachable, String model, String detail) {
    }

    private final AppProperties properties;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final RestClient managementClient;
    private volatile MlHealth cachedHealth;
    private volatile Instant checkedAt = Instant.EPOCH;

    public LocalMlClient(AppProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(1500);
        factory.setReadTimeout((int) Math.max(1000, properties.getAi().getLocalMl().getTimeoutMs()));
        this.restClient = buildClient(factory);

        // Training and rollback can take longer than a prediction call. Use a
        // dedicated client so model management does not extend analysis timeouts
        // and predictions do not have to wait for a long training budget.
        SimpleClientHttpRequestFactory managementFactory = new SimpleClientHttpRequestFactory();
        managementFactory.setConnectTimeout(2000);
        managementFactory.setReadTimeout(120_000);
        this.managementClient = buildClient(managementFactory);
    }

    private RestClient buildClient(SimpleClientHttpRequestFactory factory) {
        RestClient.Builder builder = RestClient.builder()
                .baseUrl(properties.getAi().getLocalMl().getBaseUrl().replaceAll("/$", ""))
                .requestFactory(factory);
        String apiKey = properties.getAi().getLocalMl().getApiKey();
        if (apiKey != null && !apiKey.isBlank()) {
            builder.defaultHeader("X-API-Key", apiKey.trim());
        }
        return builder.build();
    }

    public boolean enabled() {
        return properties.getAi().getLocalMl().isEnabled();
    }

    public MlHealth health() {
        if (!enabled()) {
            return new MlHealth(false, null, "LOCAL_ML_ENABLED is false");
        }
        if (cachedHealth != null && checkedAt.plusSeconds(10).isAfter(Instant.now())) {
            return cachedHealth;
        }
        try {
            JsonNode node = restClient.get().uri("/health").retrieve().body(JsonNode.class);
            String model = node != null && node.hasNonNull("model") ? node.get("model").asText() : "scikit-learn model";
            cachedHealth = new MlHealth(true, model, "ML service reachable at " + properties.getAi().getLocalMl().getBaseUrl());
        } catch (Exception ex) {
            cachedHealth = new MlHealth(false, null, "ML service unreachable: " + ex.getMessage());
        }
        checkedAt = Instant.now();
        return cachedHealth;
    }

    public JsonNode metrics() {
        if (!enabled()) {
            return null;
        }
        try {
            return restClient.get().uri("/metrics").retrieve().body(JsonNode.class);
        } catch (Exception ex) {
            return null;
        }
    }

    /**
     * Management reads. These return {@code null} when the service is disabled or
     * unreachable so the caller can render an explicit "unavailable" state rather
     * than fabricated data.
     */
    public JsonNode trainingStatus() {
        return getManagementJson("/training/status");
    }

    public JsonNode models() {
        return getManagementJson("/models");
    }

    public JsonNode activeModel() {
        return getManagementJson("/models/active");
    }

    public JsonNode modelHistory(int limit) {
        return getManagementJson("/models/history?limit=" + Math.max(1, Math.min(200, limit)));
    }

    /**
     * Management mutations. A non-2xx response from the ML service is surfaced as
     * an {@link IllegalStateException} carrying the service's own explanation, so
     * the controller can return an accurate error instead of a generic failure.
     */
    public JsonNode retrain(boolean force) {
        return postManagement("/retrain?force=" + force);
    }

    public JsonNode rollback(String version) {
        return postManagement("/models/" + version + "/rollback");
    }

    private JsonNode getManagementJson(String path) {
        if (!enabled()) {
            return null;
        }
        try {
            return managementClient.get().uri(path).retrieve().body(JsonNode.class);
        } catch (Exception ex) {
            return null;
        }
    }

    private JsonNode postManagement(String path) {
        if (!enabled()) {
            throw new IllegalStateException(
                    "LOCAL_ML_ENABLED is false. The Python scikit-learn service is disabled.");
        }
        try {
            return managementClient.post().uri(path).retrieve().body(JsonNode.class);
        } catch (RestClientResponseException ex) {
            String detail = ex.getResponseBodyAsString();
            throw new IllegalStateException(
                    detail != null && !detail.isBlank()
                            ? detail
                            : "The ML service rejected the request (" + ex.getStatusCode().value() + ").");
        } catch (Exception ex) {
            throw new IllegalStateException(
                    "The ML service is not reachable at "
                            + properties.getAi().getLocalMl().getBaseUrl() + ": " + ex.getMessage());
        }
    }

    public List<MlPrediction> analyze(List<String> texts) {
        if (!enabled() || texts.isEmpty()) {
            return null;
        }
        try {
            JsonNode body = objectMapper.createObjectNode().set("texts", objectMapper.valueToTree(texts));
            JsonNode response = restClient.post()
                    .uri("/analyze")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(objectMapper.writeValueAsString(body))
                    .retrieve()
                    .body(JsonNode.class);
            if (response == null || !response.path("predictions").isArray()) {
                return null;
            }
            List<MlPrediction> predictions = new ArrayList<>();
            for (JsonNode prediction : response.get("predictions")) {
                String sentimentValue = prediction.path("sentiment").asText("NEUTRAL");
                double confidence = prediction.path("confidence").asDouble(0.6);
                String categoryValue = prediction.path("category").asText(null);
                double categoryConfidence = prediction.path("categoryConfidence").asDouble(0.0);
                predictions.add(new MlPrediction(
                        LlmPipelineSupport.parseSentiment(sentimentValue),
                        Math.max(0, Math.min(1, confidence)),
                        categoryValue == null ? null : LlmPipelineSupport.parseCategory(categoryValue),
                        Math.max(0, Math.min(1, categoryConfidence))));
            }
            return predictions.size() == texts.size() ? predictions : null;
        } catch (Exception ex) {
            cachedHealth = new MlHealth(false, null, "ML service call failed: " + ex.getMessage());
            checkedAt = Instant.now();
            return null;
        }
    }
}
