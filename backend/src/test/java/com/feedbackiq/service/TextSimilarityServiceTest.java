package com.feedbackiq.service;

import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.enums.FeedbackCategory;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class TextSimilarityServiceTest {

    private final TextSimilarityService service = new TextSimilarityService();

    @Test
    void tokenizesAndRemovesStopwords() {
        List<String> tokens = service.tokenize("The app is very slow when loading the dashboard");
        assertThat(tokens).contains("slow", "loading", "dashboard");
        assertThat(tokens).doesNotContain("the", "app", "very");
    }

    @Test
    void cosineSimilarityIsOneForIdenticalVectors() {
        double similarity = service.cosine(
                java.util.Map.of("login", 1.0, "broken", 2.0),
                java.util.Map.of("login", 1.0, "broken", 2.0));
        assertThat(similarity).isCloseTo(1.0, org.assertj.core.data.Offset.offset(1e-9));
    }

    @Test
    void findsTheMostSimilarComplaint() {
        Feedback target = feedback(1L, "Login is broken and the password reset does not work", FeedbackCategory.AUTHENTICATION);
        Feedback similar = feedback(2L, "Password reset is broken, cannot login to my account", FeedbackCategory.AUTHENTICATION);
        Feedback different = feedback(3L, "The pricing plan is too expensive for a small team", FeedbackCategory.PRICING);

        List<TextSimilarityService.SimilarResult> results =
                service.findSimilar(target, List.of(similar, different), 2, 0.01);

        assertThat(results).isNotEmpty();
        assertThat(results.get(0).feedback().getId()).isEqualTo(2L);
        assertThat(results.get(0).similarity()).isGreaterThan(0.0);
    }

    @Test
    void clustersRecurringComplaints() {
        Feedback a = feedback(10L, "The app crashes when I open the feedback detail screen", FeedbackCategory.BUG_REPORT);
        Feedback b = feedback(11L, "App crashes every time I open a feedback detail screen", FeedbackCategory.BUG_REPORT);
        Feedback c = feedback(12L, "Pricing is too expensive for our team", FeedbackCategory.PRICING);

        List<TextSimilarityService.DuplicateCluster> clusters =
                service.cluster(List.of(a, b, c), 0.2, 10);

        assertThat(clusters).isNotEmpty();
        assertThat(clusters.get(0).feedback()).hasSizeGreaterThanOrEqualTo(2);
    }

    private Feedback feedback(Long id, String text, FeedbackCategory category) {
        Feedback feedback = new Feedback();
        feedback.setId(id);
        feedback.setOriginalText(text);
        feedback.setCleanedText(text);
        feedback.setCategory(category);
        return feedback;
    }
}
