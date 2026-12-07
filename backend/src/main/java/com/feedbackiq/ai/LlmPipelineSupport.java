package com.feedbackiq.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Emotion;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.domain.enums.Urgency;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Shared prompt, response-schema and strict JSON parsing for Gemini / Vertex AI.
 * The parser refuses to invent values: missing or invalid fields fall back to conservative defaults
 * and the provider result is persisted with its confidence so the UI can distinguish model output.
 */
public final class LlmPipelineSupport {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    public static final String SYSTEM_PROMPT = """
            You are a customer feedback analyst for a product management platform.
            Analyse each customer feedback item and return ONLY a JSON array. Return exactly one object for
            every input item, preserving the numeric "id" field. Never add commentary or markdown.

            sentiment: POSITIVE, NEGATIVE, or NEUTRAL.
            category: one of UI_UX, PERFORMANCE, PRICING, AUTHENTICATION, PAYMENT, SECURITY, BUG_REPORT,
                      CUSTOMER_SUPPORT, FEATURE_REQUEST, OTHER.
            emotion: JOY, SATISFACTION, FRUSTRATION, ANGER, DISAPPOINTMENT, CONFUSION, ANXIETY, NEUTRAL, GRATITUDE.
            urgency: LOW, MEDIUM, HIGH, CRITICAL.
            severity: LOW, MEDIUM, HIGH, CRITICAL.
            topic: a short human-readable issue/feature topic (max 80 chars).
            subtopic: a more specific product component or feature (max 80 chars, nullable).
            summary: one factual sentence summarising the feedback (max 240 chars).
            bugDescription: a concise defect description only when the feedback reports a bug, otherwise null.
            featureRequests: array of short feature names explicitly requested. Use [] when none.
            confidence: number between 0 and 1 for the overall classification.

            Rules:
            - Never infer features that were not requested.
            - A request to add or support something is a feature request, even if the customer is frustrated.
            - Security, payment, data-loss and account-access problems should be rated HIGH or CRITICAL severity.
            - Positive feedback must not be labelled as a bug based on a single unrelated word.
            - Keep summaries grounded strictly in the supplied text.
            """;

    private LlmPipelineSupport() {
    }

    public static String buildUserPrompt(List<AiAnalysisInput> inputs) {
        ArrayNode array = MAPPER.createArrayNode();
        for (AiAnalysisInput input : inputs) {
            ObjectNode node = array.addObject();
            node.put("id", input.feedbackId());
            node.put("text", truncate(input.text(), 4000));
            if (input.rating() != null) {
                node.put("rating", input.rating());
            }
            if (input.source() != null) {
                node.put("source", input.source());
            }
            if (input.productName() != null) {
                node.put("product", input.productName());
            }
        }
        return "Analyse the following feedback items. Output a JSON array with one analysis per item.\n" + array;
    }

    public static ObjectNode responseSchema() {
        ObjectNode schema = MAPPER.createObjectNode();
        schema.put("type", "ARRAY");
        ObjectNode item = schema.putObject("items");
        item.put("type", "OBJECT");
        ObjectNode properties = item.putObject("properties");
        properties.putObject("id").put("type", "INTEGER");
        enumProperty(properties, "sentiment", "STRING", List.of("POSITIVE", "NEGATIVE", "NEUTRAL"));
        enumProperty(properties, "category", "STRING", List.of("UI_UX", "PERFORMANCE", "PRICING", "AUTHENTICATION",
                "PAYMENT", "SECURITY", "BUG_REPORT", "CUSTOMER_SUPPORT", "FEATURE_REQUEST", "OTHER"));
        enumProperty(properties, "emotion", "STRING", List.of("JOY", "SATISFACTION", "FRUSTRATION", "ANGER",
                "DISAPPOINTMENT", "CONFUSION", "ANXIETY", "NEUTRAL", "GRATITUDE"));
        enumProperty(properties, "urgency", "STRING", List.of("LOW", "MEDIUM", "HIGH", "CRITICAL"));
        enumProperty(properties, "severity", "STRING", List.of("LOW", "MEDIUM", "HIGH", "CRITICAL"));
        properties.putObject("topic").put("type", "STRING");
        properties.putObject("subtopic").put("type", "STRING");
        properties.putObject("summary").put("type", "STRING");
        properties.putObject("bugDescription").put("type", "STRING");
        ObjectNode features = properties.putObject("featureRequests");
        features.put("type", "ARRAY");
        features.putObject("items").put("type", "STRING");
        properties.putObject("confidence").put("type", "NUMBER");
        ArrayNode required = item.putArray("required");
        required.add("id");
        required.add("sentiment");
        required.add("category");
        required.add("summary");
        required.add("featureRequests");
        return schema;
    }

    private static void enumProperty(ObjectNode properties, String name, String type, List<String> values) {
        ObjectNode property = properties.putObject(name);
        property.put("type", type);
        ArrayNode enumValues = property.putArray("enum");
        values.forEach(enumValues::add);
    }

    public static List<AiAnalysisResult> parse(String responseText, List<AiAnalysisInput> inputs,
                                                AnalysisProvider provider, String modelName, long latencyMs) {
        Map<Long, JsonNode> byId = new HashMap<>();
        List<JsonNode> parsedNodes = new ArrayList<>();
        try {
            String cleaned = stripFences(responseText);
            JsonNode root = MAPPER.readTree(cleaned);
            JsonNode array = root;
            if (root.isObject() && root.has("analyses")) {
                array = root.get("analyses");
            }
            if (array != null && array.isArray()) {
                for (JsonNode node : array) {
                    parsedNodes.add(node);
                    if (node.hasNonNull("id")) {
                        byId.put(node.get("id").asLong(), node);
                    }
                }
            }
        } catch (Exception ex) {
            List<AiAnalysisResult> failures = new ArrayList<>();
            for (AiAnalysisInput input : inputs) {
                failures.add(AiAnalysisResult.failure(input.feedbackId(), provider, AnalysisMode.LLM, modelName,
                        "Malformed JSON from model: " + ex.getMessage(), latencyMs));
            }
            return failures;
        }

        List<AiAnalysisResult> results = new ArrayList<>();
        for (int i = 0; i < inputs.size(); i++) {
            AiAnalysisInput input = inputs.get(i);
            JsonNode node = byId.get(input.feedbackId());
            if (node == null && i < parsedNodes.size()) {
                node = parsedNodes.get(i);
            }
            if (node == null) {
                results.add(AiAnalysisResult.failure(input.feedbackId(), provider, AnalysisMode.LLM, modelName,
                        "Model response omitted this feedback item", latencyMs));
                continue;
            }
            results.add(fromNode(input.feedbackId(), node, provider, modelName, latencyMs));
        }
        return results;
    }

    private static AiAnalysisResult fromNode(Long feedbackId, JsonNode node, AnalysisProvider provider,
                                             String modelName, long latencyMs) {
        try {
            Sentiment sentiment = parseSentiment(text(node, "sentiment"));
            FeedbackCategory category = parseCategory(text(node, "category"));
            Emotion emotion = parseEnum(Emotion.class, text(node, "emotion"), Emotion.NEUTRAL);
            Urgency urgency = parseEnum(Urgency.class, text(node, "urgency"), sentiment == Sentiment.POSITIVE ? Urgency.LOW : Urgency.MEDIUM);
            Severity severity = parseEnum(Severity.class, text(node, "severity"), sentiment == Sentiment.POSITIVE ? Severity.LOW : Severity.MEDIUM);
            String summary = text(node, "summary");
            if (summary == null || summary.isBlank()) {
                summary = "Analysis returned without a summary.";
            }
            List<AiAnalysisInput.FeatureRequestResult> features = new ArrayList<>();
            JsonNode featureNode = node.get("featureRequests");
            if (featureNode != null && featureNode.isArray()) {
                for (JsonNode feature : featureNode) {
                    String name = feature.isTextual() ? feature.asText() : text(feature, "name");
                    if (name != null && !name.isBlank() && name.length() <= 200) {
                        String description = feature.isObject() ? text(feature, "description") : null;
                        features.add(new AiAnalysisInput.FeatureRequestResult(name.trim(), description, 0.8));
                    }
                }
            }
            double confidence = node.has("confidence") ? clamp(node.get("confidence").asDouble(0.75), 0, 1) : 0.75;
            return new AiAnalysisResult(
                    feedbackId, true, provider, AnalysisMode.LLM, modelName,
                    sentiment, category, limit(text(node, "topic"), 180), limit(text(node, "subtopic"), 180),
                    emotion, urgency, severity, limit(summary, 500), limit(text(node, "bugDescription"), 1000),
                    features, confidence, limit(node.toString(), 12000), null, latencyMs);
        } catch (Exception ex) {
            return AiAnalysisResult.failure(feedbackId, provider, AnalysisMode.LLM, modelName,
                    "Invalid model analysis: " + ex.getMessage(), latencyMs);
        }
    }

    public static Sentiment parseSentiment(String value) {
        String normalized = normalize(value);
        return switch (normalized) {
            case "POSITIVE", "SATISFIED", "GOOD", "HAPPY" -> Sentiment.POSITIVE;
            case "NEGATIVE", "BAD", "UNHAPPY", "ANGRY" -> Sentiment.NEGATIVE;
            case "NEUTRAL", "MIXED", "MIXED_NEUTRAL" -> Sentiment.NEUTRAL;
            default -> Sentiment.NEUTRAL;
        };
    }

    public static FeedbackCategory parseCategory(String value) {
        String normalized = normalize(value);
        return switch (normalized) {
            case "UI", "UX", "UI_UX", "DESIGN", "UX_UI" -> FeedbackCategory.UI_UX;
            case "PERFORMANCE", "SPEED", "RELIABILITY" -> FeedbackCategory.PERFORMANCE;
            case "PRICING", "PRICE", "BILLING_PRICING" -> FeedbackCategory.PRICING;
            case "AUTH", "AUTHENTICATION", "LOGIN", "ACCOUNT" -> FeedbackCategory.AUTHENTICATION;
            case "PAYMENT", "PAYMENTS", "CHECKOUT", "TRANSACTION" -> FeedbackCategory.PAYMENT;
            case "SECURITY", "PRIVACY", "FRAUD" -> FeedbackCategory.SECURITY;
            case "BUG", "BUG_REPORT", "DEFECT", "CRASH" -> FeedbackCategory.BUG_REPORT;
            case "SUPPORT", "CUSTOMER_SUPPORT", "SERVICE" -> FeedbackCategory.CUSTOMER_SUPPORT;
            case "FEATURE", "FEATURE_REQUEST", "ENHANCEMENT" -> FeedbackCategory.FEATURE_REQUEST;
            default -> FeedbackCategory.OTHER;
        };
    }

    public static <E extends Enum<E>> E parseEnum(Class<E> type, String value, E fallback) {
        if (value == null) {
            return fallback;
        }
        try {
            return Enum.valueOf(type, normalize(value));
        } catch (IllegalArgumentException ex) {
            return fallback;
        }
    }

    public static String normalize(String value) {
        if (value == null) {
            return "";
        }
        return value.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", "_").replaceAll("^_+|_+$", "");
    }

    private static String stripFences(String value) {
        if (value == null) {
            return "";
        }
        String trimmed = value.trim();
        if (trimmed.startsWith("```")) {
            trimmed = trimmed.replaceFirst("^```(?:json)?\\s*", "");
            trimmed = trimmed.replaceFirst("\\s*```$", "");
        }
        int start = trimmed.indexOf('[');
        int end = trimmed.lastIndexOf(']');
        if (start >= 0 && end > start) {
            return trimmed.substring(start, end + 1);
        }
        return trimmed;
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? null : value.asText();
    }

    private static String limit(String value, int max) {
        if (value == null) {
            return null;
        }
        return value.length() <= max ? value : value.substring(0, max - 3) + "...";
    }

    private static String truncate(String value, int max) {
        if (value == null) {
            return "";
        }
        return value.length() <= max ? value : value.substring(0, max);
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }
}
