package com.feedbackiq.util;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

public final class TextUtils {

    private static final Pattern URL = Pattern.compile("https?://\\S+|www\\.\\S+", Pattern.CASE_INSENSITIVE);
    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}");
    private static final Pattern HTML = Pattern.compile("<[^>]+>");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cntrl}&&[^\\r\\n\\t]]");
    private static final Pattern MULTI_SPACE = Pattern.compile("[\\t\\x0B\\f\\r ]+");
    private static final Pattern MULTI_NEWLINE = Pattern.compile("\\n{3,}");
    private static final Pattern MULTI_PUNCT = Pattern.compile("([!?.,])\\1{2,}");

    private static final Set<String> ENGLISH_STOPWORDS = Set.of(
            "the", "and", "is", "to", "of", "in", "it", "this", "that", "for", "on", "with", "was", "are",
            "but", "not", "you", "have", "app", "please", "very", "after", "before", "would", "like");
    private static final Set<String> SPANISH_WORDS = Set.of("que", "para", "pero", "muy", "esta", "aplicacion", "cuando", "porque", "gracias");
    private static final Set<String> FEATURE_STOPWORDS = Set.of(
            "please", "add", "support", "for", "the", "a", "an", "to", "want", "would", "like", "need",
            "feature", "ability", "allow", "enable", "option", "request", "we", "i", "should", "could", "also");

    private TextUtils() {
    }

    public static String normalize(String input) {
        if (input == null) {
            return null;
        }
        String value = Normalizer.normalize(input, Normalizer.Form.NFKC);
        value = CONTROL.matcher(value).replaceAll(" ");
        value = value.replace('\u00A0', ' ');
        value = MULTI_SPACE.matcher(value).replaceAll(" ");
        value = MULTI_NEWLINE.matcher(value).replaceAll("\n\n");
        value = MULTI_PUNCT.matcher(value).replaceAll("$1$1");
        return value.trim();
    }

    public static String cleanForNlp(String input) {
        if (input == null) {
            return "";
        }
        String value = normalize(input);
        value = URL.matcher(value).replaceAll(" ");
        value = EMAIL.matcher(value).replaceAll(" ");
        value = HTML.matcher(value).replaceAll(" ");
        value = value.replaceAll("\\s+", " ").trim();
        return value;
    }

    public static String sha256(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder builder = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                builder.append(Character.forDigit((b >> 4) & 0xF, 16));
                builder.append(Character.forDigit(b & 0xF, 16));
            }
            return builder.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("Unable to hash text", ex);
        }
    }

    public static String contentHash(String productKey, String text) {
        String cleaned = cleanForNlp(text == null ? "" : text).toLowerCase(Locale.ROOT);
        // Keep letters and digits from every script (Arabic, Hindi, Chinese, Cyrillic, ...).
        // Restricting this to [a-z0-9] collapsed every non-Latin review onto the same empty
        // key, so distinct multilingual feedback was incorrectly treated as duplicates.
        String normalized = cleaned.replaceAll("[^\\p{L}\\p{N}\\s]", "").replaceAll("\\s+", " ").trim();
        if (normalized.isEmpty()) {
            // Emoji/symbol-only feedback would still collide on an empty key; fall back to the
            // cleaned text so distinct reviews keep distinct hashes.
            normalized = cleaned.replaceAll("\\s+", " ").trim();
        }
        if (normalized.isEmpty()) {
            normalized = text == null ? "" : text;
        }
        return sha256(productKey + "|" + normalized);
    }

    public static String truncate(String input, int max) {
        if (input == null) {
            return null;
        }
        String normalized = normalize(input);
        if (normalized.length() <= max) {
            return normalized;
        }
        return normalized.substring(0, Math.max(0, max - 3)).trim() + "...";
    }

    public static String normalizeFeatureKey(String name) {
        if (name == null) {
            return "";
        }
        String value = name.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\s]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        List<String> tokens = new ArrayList<>();
        for (String token : value.split(" ")) {
            if (!token.isBlank() && !FEATURE_STOPWORDS.contains(token) && token.length() > 1) {
                tokens.add(token);
            }
        }
        if (tokens.isEmpty()) {
            tokens = Arrays.asList(value.split(" "));
        }
        return String.join("-", tokens).substring(0, Math.min(190, String.join("-", tokens).length()));
    }

    public static String titleCase(String input) {
        if (input == null || input.isBlank()) {
            return "Unknown";
        }
        return Arrays.stream(input.replace('_', ' ').split("\\s+"))
                .filter(s -> !s.isBlank())
                .map(word -> Character.toUpperCase(word.charAt(0)) + word.substring(1).toLowerCase(Locale.ROOT))
                .collect(Collectors.joining(" "));
    }

    public static String detectLanguage(String text) {
        if (text == null || text.isBlank()) {
            return "unknown";
        }
        if (text.codePoints().anyMatch(cp -> cp >= 0x0900 && cp <= 0x097F)) {
            return "hi";
        }
        if (text.codePoints().anyMatch(cp -> cp >= 0x4E00 && cp <= 0x9FFF)) {
            return "zh";
        }
        String lower = text.toLowerCase(Locale.ROOT);
        List<String> words = Arrays.asList(lower.replaceAll("[^a-z\\s]", " ").trim().split("\\s+"));
        if (words.isEmpty()) {
            return "unknown";
        }
        long english = words.stream().filter(ENGLISH_STOPWORDS::contains).count();
        long spanish = words.stream().filter(SPANISH_WORDS::contains).count();
        if (spanish > english && spanish > 0) {
            return "es";
        }
        return english > 0 || lower.matches(".*[a-z]{2,}.*") ? "en" : "unknown";
    }

    public static List<String> sentences(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        return Arrays.stream(text.split("(?<=[.!?])\\s+"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    public static String firstSentence(String text, int max) {
        List<String> sentences = sentences(text);
        String candidate = sentences.isEmpty() ? text : sentences.get(0);
        return truncate(candidate, max);
    }

    public static long wordCount(String text) {
        if (text == null || text.isBlank()) {
            return 0;
        }
        return text.trim().split("\\s+").length;
    }
}
