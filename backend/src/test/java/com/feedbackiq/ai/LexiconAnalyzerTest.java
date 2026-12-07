package com.feedbackiq.ai;

import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class LexiconAnalyzerTest {

    private final LexiconAnalyzer analyzer = new LexiconAnalyzer();

    @Test
    void classifiesNegativeAuthenticationComplaint() {
        AiAnalysisResult result = analyzer.analyze(new AiAnalysisInput(
                1L, "I cannot log in with Google and the password reset email never arrives. I am locked out.",
                1, "Web form", "Demo"));

        assertThat(result.success()).isTrue();
        assertThat(result.sentiment()).isEqualTo(Sentiment.NEGATIVE);
        assertThat(result.category()).isEqualTo(FeedbackCategory.AUTHENTICATION);
        assertThat(result.severity()).isIn(Severity.HIGH, Severity.CRITICAL);
        assertThat(result.provider()).isEqualTo(com.feedbackiq.domain.enums.AnalysisProvider.RULE_BASELINE);
    }

    @Test
    void classifiesPositiveFeedback() {
        AiAnalysisResult result = analyzer.analyze(new AiAnalysisInput(
                2L, "Love the new dashboard. It is intuitive, fast and extremely helpful. Thank you!",
                5, "Survey", "Demo"));

        assertThat(result.sentiment()).isEqualTo(Sentiment.POSITIVE);
        assertThat(result.severity()).isEqualTo(Severity.LOW);
        assertThat(result.summary()).isNotBlank();
    }

    @Test
    void extractsFeatureRequestsAndCategorisesThem() {
        AiAnalysisResult result = analyzer.analyze(new AiAnalysisInput(
                3L, "Please add a dark mode option for the dashboard so we can work at night.",
                3, "Manual", "Demo"));

        assertThat(result.category()).isEqualTo(FeedbackCategory.FEATURE_REQUEST);
        assertThat(result.featureRequests()).isNotEmpty();
        assertThat(result.featureRequests().get(0).name().toLowerCase()).contains("dark mode");
    }

    @Test
    void detectsCriticalPaymentIssue() {
        AiAnalysisResult result = analyzer.analyze(new AiAnalysisInput(
                4L, "My payment was charged twice and money was deducted. Please refund urgently, this is fraud.",
                1, "Play Store", "Demo"));

        assertThat(result.sentiment()).isEqualTo(Sentiment.NEGATIVE);
        assertThat(result.category()).isIn(FeedbackCategory.PAYMENT, FeedbackCategory.SECURITY);
        assertThat(result.severity()).isEqualTo(Severity.CRITICAL);
        assertThat(result.urgency()).isEqualTo(com.feedbackiq.domain.enums.Urgency.CRITICAL);
    }
}
