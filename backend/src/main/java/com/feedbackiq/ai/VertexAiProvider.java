package com.feedbackiq.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.google.auth.oauth2.AccessToken;
import com.google.auth.oauth2.GoogleCredentials;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.io.FileInputStream;
import java.io.IOException;
import java.util.Date;
import java.util.List;

/**
 * Vertex AI adapter. Uses Application Default Credentials or a service-account file.
 * The adapter is only reported as available when a project id is configured; actual API
 * failures are surfaced to the caller and never converted into fabricated analyses.
 */
@Service
public class VertexAiProvider implements AiProvider {

    private static final Logger log = LoggerFactory.getLogger(VertexAiProvider.class);

    private final AppProperties properties;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private GoogleCredentials credentials;

    public VertexAiProvider(AppProperties properties, RestClient aiRestClient, ObjectMapper objectMapper) {
        this.properties = properties;
        this.restClient = aiRestClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public AnalysisProvider provider() {
        return AnalysisProvider.VERTEX_AI;
    }

    @Override
    public AnalysisMode mode() {
        return AnalysisMode.LLM;
    }

    @Override
    public String modelName() {
        return properties.getAi().getVertex().getModel();
    }

    @Override
    public boolean available() {
        String project = properties.getAi().getVertex().getProjectId();
        return project != null && !project.isBlank();
    }

    @Override
    public String availabilityDetail() {
        return available()
                ? "Vertex AI project configured: " + properties.getAi().getVertex().getProjectId()
                + " (" + properties.getAi().getVertex().getLocation() + ")"
                : "VERTEX_PROJECT_ID is not configured. Provide Google Cloud credentials to enable Vertex AI.";
    }

    @Override
    public List<AiAnalysisResult> analyzeBatch(List<AiAnalysisInput> inputs) {
        if (!available()) {
            throw new AiProviderException("Vertex AI is not configured. Set VERTEX_PROJECT_ID and Google credentials.");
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

            String location = properties.getAi().getVertex().getLocation();
            String project = properties.getAi().getVertex().getProjectId();
            String url = "https://" + location + "-aiplatform.googleapis.com/v1/projects/" + project
                    + "/locations/" + location + "/publishers/google/models/" + modelName() + ":generateContent";

            String response = restClient.post()
                    .uri(url)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + accessToken())
                    .body(objectMapper.writeValueAsString(body))
                    .retrieve()
                    .body(String.class);

            long latency = System.currentTimeMillis() - start;
            String text = extractText(response);
            if (text == null || text.isBlank()) {
                throw new AiProviderException("Vertex AI returned an empty response");
            }
            return LlmPipelineSupport.parse(text, inputs, provider(), modelName(), latency);
        } catch (RestClientResponseException ex) {
            log.warn("Vertex AI error status={} body={}", ex.getStatusCode().value(),
                    ex.getResponseBodyAsString());
            throw new AiProviderException("Vertex AI error (" + ex.getStatusCode().value() + "). "
                    + summarize(ex.getResponseBodyAsString()));
        } catch (AiProviderException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Vertex AI call failed: {}", ex.getMessage());
            throw new AiProviderException("Vertex AI request failed: " + ex.getMessage(), ex);
        }
    }

    private synchronized String accessToken() throws IOException {
        if (credentials == null) {
            String path = properties.getAi().getVertex().getCredentialsPath();
            if (path != null && !path.isBlank()) {
                try (FileInputStream stream = new FileInputStream(path)) {
                    credentials = GoogleCredentials.fromStream(stream);
                }
            } else {
                credentials = GoogleCredentials.getApplicationDefault();
            }
            credentials = credentials.createScoped("https://www.googleapis.com/auth/cloud-platform");
        }
        AccessToken token = credentials.getAccessToken();
        if (token == null || token.getExpirationTime() == null
                || token.getExpirationTime().before(new Date(System.currentTimeMillis() + 60_000))) {
            token = credentials.refreshAccessToken();
        }
        return token.getTokenValue();
    }

    private String extractText(String response) throws Exception {
        if (response == null) {
            return null;
        }
        JsonNode root = objectMapper.readTree(response);
        JsonNode candidates = root.path("candidates");
        if (!candidates.isArray() || candidates.isEmpty()) {
            throw new AiProviderException("Vertex AI returned no candidates");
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
}
