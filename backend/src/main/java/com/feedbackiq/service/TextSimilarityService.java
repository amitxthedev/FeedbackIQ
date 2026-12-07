package com.feedbackiq.service;

import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.util.TextUtils;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * TF-IDF + cosine similarity over feedback text. Used for "similar complaints" and
 * to merge recurring issue groups. No external service is required.
 */
@Service
public class TextSimilarityService {

    private static final Set<String> STOPWORDS = Set.of(
            "the", "and", "for", "with", "this", "that", "from", "have", "has", "had", "was", "were",
            "are", "but", "not", "you", "your", "our", "their", "they", "them", "there", "here", "into",
            "after", "before", "when", "then", "than", "too", "very", "can", "could", "would", "should",
            "will", "just", "also", "about", "because", "been", "being", "app", "application",
            "please", "still", "again", "every", "time", "like", "want", "get", "got", "its", "it's",
            "i", "a", "an", "to", "of", "in", "on", "is", "it", "as", "at", "be", "by", "or", "so", "we",
            "my", "me", "do", "does", "did", "if", "up", "out", "no", "yes", "all", "any", "more");

    public record SimilarResult(Feedback feedback, double similarity) {
    }

    public record DuplicateCluster(List<Feedback> feedback, double averageSimilarity, double maxSimilarity) {
    }

    public List<SimilarResult> findSimilar(Feedback target, List<Feedback> candidates, int limit, double minSimilarity) {
        if (target == null || candidates == null || candidates.isEmpty()) {
            return List.of();
        }
        List<Feedback> documents = new ArrayList<>(candidates);
        documents.add(target);
        Map<Long, Map<String, Double>> vectors = tfIdfVectors(documents);
        Map<String, Double> targetVector = vectors.get(target.getId());
        if (targetVector == null) {
            return List.of();
        }
        List<SimilarResult> results = new ArrayList<>();
        for (Feedback candidate : candidates) {
            if (candidate.getId().equals(target.getId())) {
                continue;
            }
            Map<String, Double> vector = vectors.get(candidate.getId());
            double similarity = cosine(targetVector, vector);
            if (similarity >= minSimilarity) {
                results.add(new SimilarResult(candidate, round(similarity)));
            }
        }
        return results.stream()
                .sorted(Comparator.comparingDouble(SimilarResult::similarity).reversed())
                .limit(limit)
                .toList();
    }

    public List<DuplicateCluster> cluster(List<Feedback> feedback, double threshold, int maxItems) {
        if (feedback == null || feedback.size() < 2) {
            return List.of();
        }
        List<Feedback> documents = feedback.size() > maxItems
                ? feedback.subList(0, maxItems)
                : feedback;
        Map<Long, Map<String, Double>> vectors = tfIdfVectors(documents);
        int n = documents.size();
        int[] parent = new int[n];
        double[] clusterMax = new double[n];
        for (int i = 0; i < n; i++) {
            parent[i] = i;
            clusterMax[i] = 0.0;
        }
        for (int i = 0; i < n; i++) {
            FeedbackCategory categoryA = documents.get(i).getCategory();
            for (int j = i + 1; j < n; j++) {
                FeedbackCategory categoryB = documents.get(j).getCategory();
                if (categoryA != null && categoryB != null && categoryA != categoryB) {
                    continue;
                }
                double similarity = cosine(vectors.get(documents.get(i).getId()), vectors.get(documents.get(j).getId()));
                if (similarity >= threshold) {
                    union(parent, i, j);
                    clusterMax[find(parent, i)] = Math.max(clusterMax[find(parent, i)], similarity);
                }
            }
        }
        Map<Integer, List<Feedback>> groups = new LinkedHashMap<>();
        for (int i = 0; i < n; i++) {
            groups.computeIfAbsent(find(parent, i), key -> new ArrayList<>()).add(documents.get(i));
        }
        List<DuplicateCluster> clusters = new ArrayList<>();
        for (Map.Entry<Integer, List<Feedback>> entry : groups.entrySet()) {
            if (entry.getValue().size() < 2) {
                continue;
            }
            List<Feedback> members = entry.getValue();
            double max = clusterMax[find(parent, documents.indexOf(members.get(0)))];
            double total = 0;
            int pairs = 0;
            for (int i = 0; i < members.size(); i++) {
                for (int j = i + 1; j < members.size(); j++) {
                    total += cosine(vectors.get(members.get(i).getId()), vectors.get(members.get(j).getId()));
                    pairs++;
                }
            }
            clusters.add(new DuplicateCluster(members, round(pairs == 0 ? max : total / pairs), round(max)));
        }
        return clusters.stream()
                .sorted(Comparator.comparingInt((DuplicateCluster c) -> c.feedback().size()).reversed())
                .toList();
    }

    public Map<Long, Map<String, Double>> tfIdfVectors(List<Feedback> documents) {
        List<List<String>> tokenized = new ArrayList<>();
        Map<String, Integer> documentFrequency = new HashMap<>();
        for (Feedback feedback : documents) {
            List<String> tokens = tokenize(feedback.getCleanedText() != null ? feedback.getCleanedText() : feedback.getOriginalText());
            tokenized.add(tokens);
            for (String token : new LinkedHashSet<>(tokens)) {
                documentFrequency.merge(token, 1, Integer::sum);
            }
        }
        int total = Math.max(1, documents.size());
        Map<Long, Map<String, Double>> vectors = new LinkedHashMap<>();
        for (int i = 0; i < documents.size(); i++) {
            List<String> tokens = tokenized.get(i);
            Map<String, Integer> termFrequency = new HashMap<>();
            for (String token : tokens) {
                termFrequency.merge(token, 1, Integer::sum);
            }
            Map<String, Double> vector = new HashMap<>();
            for (Map.Entry<String, Integer> entry : termFrequency.entrySet()) {
                int df = documentFrequency.getOrDefault(entry.getKey(), 1);
                double idf = Math.log((1.0 + total) / (1.0 + df)) + 1.0;
                double tf = 1.0 + Math.log(entry.getValue());
                vector.put(entry.getKey(), tf * idf);
            }
            vectors.put(documents.get(i).getId(), vector);
        }
        return vectors;
    }

    public List<String> tokenize(String text) {
        if (text == null) {
            return List.of();
        }
        String cleaned = TextUtils.cleanForNlp(text).toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\s]", " ");
        List<String> tokens = new ArrayList<>();
        for (String token : cleaned.split("\\s+")) {
            if (token.length() > 2 && !STOPWORDS.contains(token) && !token.matches("\\d+")) {
                tokens.add(token);
            }
        }
        return tokens;
    }

    public double cosine(Map<String, Double> a, Map<String, Double> b) {
        if (a == null || b == null || a.isEmpty() || b.isEmpty()) {
            return 0;
        }
        Map<String, Double> smaller = a.size() <= b.size() ? a : b;
        Map<String, Double> larger = smaller == a ? b : a;
        double dot = 0;
        for (Map.Entry<String, Double> entry : smaller.entrySet()) {
            Double other = larger.get(entry.getKey());
            if (other != null) {
                dot += entry.getValue() * other;
            }
        }
        double normA = Math.sqrt(a.values().stream().mapToDouble(v -> v * v).sum());
        double normB = Math.sqrt(b.values().stream().mapToDouble(v -> v * v).sum());
        if (normA == 0 || normB == 0) {
            return 0;
        }
        return dot / (normA * normB);
    }

    public String suggestedTitle(List<Feedback> members) {
        Map<String, Integer> topics = new LinkedHashMap<>();
        Map<String, Integer> summaries = new LinkedHashMap<>();
        for (Feedback feedback : members) {
            String topic = feedback.getTopic();
            if (topic != null && !topic.isBlank()) {
                topics.merge(topic, 1, Integer::sum);
            }
            String summary = feedback.getSummary();
            if (summary != null) {
                String key = summary.length() > 130 ? summary.substring(0, 130) : summary;
                summaries.merge(key, 1, Integer::sum);
            }
        }
        return topics.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElseGet(() -> summaries.entrySet().stream()
                        .max(Map.Entry.comparingByValue())
                        .map(Map.Entry::getKey)
                        .orElse("Recurring Customer Issue"));
    }

    private int find(int[] parent, int x) {
        if (parent[x] != x) {
            parent[x] = find(parent, parent[x]);
        }
        return parent[x];
    }

    private void union(int[] parent, int a, int b) {
        int rootA = find(parent, a);
        int rootB = find(parent, b);
        if (rootA != rootB) {
            parent[rootB] = rootA;
        }
    }

    private double round(double value) {
        return Math.round(value * 1000.0) / 1000.0;
    }
}
