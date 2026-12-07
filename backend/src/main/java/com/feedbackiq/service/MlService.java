package com.feedbackiq.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.feedbackiq.ai.LocalMlClient;
import com.feedbackiq.config.AppProperties;
import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.dto.CommonDtos;
import com.feedbackiq.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class MlService {

    private final LocalMlClient mlClient;
    private final AnalysisService analysisService;
    private final ProductAccessService productAccessService;
    private final AppProperties properties;
    private final ObjectMapper objectMapper;

    public MlService(LocalMlClient mlClient, AnalysisService analysisService,
                     ProductAccessService productAccessService, AppProperties properties,
                     ObjectMapper objectMapper) {
        this.mlClient = mlClient;
        this.analysisService = analysisService;
        this.productAccessService = productAccessService;
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public CommonDtos.MlStatusDto status() {
        LocalMlClient.MlHealth health = mlClient.health();
        return new CommonDtos.MlStatusDto(
                mlClient.enabled(),
                health.reachable(),
                health.model(),
                health.detail(),
                properties.getAi().getLocalMl().getBaseUrl(),
                Instant.now());
    }

    public AnalyticsDtos.MlMetrics metrics() {
        String baseUrl = properties.getAi().getLocalMl().getBaseUrl();
        if (!mlClient.enabled()) {
            return unavailable(baseUrl, "LOCAL_ML_ENABLED is false. The Python scikit-learn service is disabled.");
        }
        JsonNode node = mlClient.metrics();
        if (node == null) {
            return unavailable(baseUrl, "The Python scikit-learn service is not reachable at " + baseUrl
                    + ". Start ml-service (uvicorn app.main:app --port 8000) and retry. No metrics are fabricated.");
        }
        try {
            List<List<Integer>> confusion = new ArrayList<>();
            JsonNode matrix = node.path("confusionMatrix");
            if (matrix.isArray()) {
                for (JsonNode row : matrix) {
                    List<Integer> values = new ArrayList<>();
                    if (row.isArray()) {
                        row.forEach(value -> values.add(value.asInt()));
                    }
                    confusion.add(values);
                }
            }
            List<String> labels = new ArrayList<>();
            node.path("labels").forEach(value -> labels.add(value.asText()));
            List<AnalyticsDtos.MlClassMetrics> perClass = new ArrayList<>();
            node.path("perClass").forEach(value -> perClass.add(new AnalyticsDtos.MlClassMetrics(
                    value.path("label").asText(),
                    value.path("precision").asDouble(),
                    value.path("recall").asDouble(),
                    value.path("f1").asDouble(),
                    value.path("support").asLong())));
            List<String> notes = new ArrayList<>();
            node.path("notes").forEach(value -> notes.add(value.asText()));
            if (notes.isEmpty()) {
                notes.add("Metrics are computed by the ML service on a held-out test split. "
                        + "The bundled training data is synthetic and this is stated in the ML methodology.");
            }
            return new AnalyticsDtos.MlMetrics(
                    node.path("available").asBoolean(true),
                    node.path("model").asText("tfidf-logistic-regression"),
                    node.path("dataset").asText("synthetic-labelled-feedback"),
                    node.path("datasetType").asText("SYNTHETIC"),
                    node.path("trainedAt").asText(null),
                    node.path("trainSize").asInt(),
                    node.path("testSize").asInt(),
                    node.path("accuracy").asDouble(),
                    node.path("macroPrecision").asDouble(),
                    node.path("macroRecall").asDouble(),
                    node.path("macroF1").asDouble(),
                    confusion,
                    labels,
                    perClass,
                    notes,
                    baseUrl);
        } catch (Exception ex) {
            return unavailable(baseUrl, "The ML service responded but its metrics payload could not be parsed: "
                    + ex.getMessage());
        }
    }

    public AnalyticsDtos.AnalysisComparison comparison(Long productId) {
        productAccessService.requireProduct(productId);
        return analysisService.comparison(productId);
    }

    // ---------------------------------------------------------------------
    // Champion/challenger management. Reads degrade to an explicit unavailable
    // document; mutations surface the ML service's own error message.
    // ---------------------------------------------------------------------
    public JsonNode trainingStatus() {
        return available(mlClient.trainingStatus(), "Training status");
    }

    public JsonNode models() {
        return available(mlClient.models(), "Model registry");
    }

    public JsonNode activeModel() {
        return available(mlClient.activeModel(), "Active model");
    }

    public JsonNode modelHistory(int limit) {
        JsonNode node = mlClient.modelHistory(limit);
        if (node == null) {
            ObjectNode fallback = unavailableNode("Model history");
            fallback.putArray("history");
            fallback.putNull("activeVersion");
            return fallback;
        }
        ((ObjectNode) node).put("available", true);
        return node;
    }

    public JsonNode retrain(boolean force) {
        try {
            return mlClient.retrain(force);
        } catch (IllegalStateException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "ML_RETRAIN_FAILED", ex.getMessage());
        }
    }

    public JsonNode rollback(String version) {
        try {
            return mlClient.rollback(version);
        } catch (IllegalStateException ex) {
            throw new ApiException(HttpStatus.CONFLICT, "ML_ROLLBACK_FAILED", ex.getMessage());
        }
    }

    private JsonNode available(JsonNode node, String label) {
        if (node == null) {
            return unavailableNode(label);
        }
        if (node instanceof ObjectNode objectNode) {
            objectNode.put("available", true);
        }
        return node;
    }

    private ObjectNode unavailableNode(String label) {
        String baseUrl = properties.getAi().getLocalMl().getBaseUrl();
        ObjectNode node = objectMapper.createObjectNode();
        node.put("available", false);
        node.put("status", "UNAVAILABLE");
        node.put("baseUrl", baseUrl);
        node.put("message", label + " is unavailable. The Python scikit-learn service is disabled or not "
                + "reachable at " + baseUrl + ". No values are fabricated.");
        return node;
    }

    private AnalyticsDtos.MlMetrics unavailable(String baseUrl, String note) {
        return new AnalyticsDtos.MlMetrics(false, null, null, null, null, 0, 0,
                0, 0, 0, 0, List.of(), List.of(), List.of(), List.of(note), baseUrl);
    }
}
