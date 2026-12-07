package com.feedbackiq.ai;

import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Sentiment;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class LocalMlProvider implements AiProvider {

    private final LocalMlClient mlClient;
    private final LexiconAnalyzer lexiconAnalyzer;

    public LocalMlProvider(LocalMlClient mlClient, LexiconAnalyzer lexiconAnalyzer) {
        this.mlClient = mlClient;
        this.lexiconAnalyzer = lexiconAnalyzer;
    }

    @Override
    public AnalysisProvider provider() {
        return AnalysisProvider.LOCAL_ML;
    }

    @Override
    public AnalysisMode mode() {
        return AnalysisMode.ML;
    }

    @Override
    public String modelName() {
        LocalMlClient.MlHealth health = mlClient.health();
        return health.reachable() && health.model() != null ? health.model() : LexiconAnalyzer.MODEL_NAME;
    }

    @Override
    public boolean available() {
        return true;
    }

    @Override
    public String availabilityDetail() {
        LocalMlClient.MlHealth health = mlClient.health();
        if (health.reachable()) {
            return "scikit-learn ML service reachable. Model: " + health.model();
        }
        return "scikit-learn ML service is not reachable. The deterministic rule baseline will be used and "
                + "every analysis will be labelled RULE_BASELINE.";
    }

    public boolean mlServiceReachable() {
        return mlClient.health().reachable();
    }

    public String mlServiceModel() {
        return mlClient.health().model();
    }

    @Override
    public List<AiAnalysisResult> analyzeBatch(List<AiAnalysisInput> inputs) {
        long start = System.currentTimeMillis();
        List<AiAnalysisResult> baseline = lexiconAnalyzer.analyzeBatch(inputs);
        if (!mlClient.enabled()) {
            return baseline;
        }
        List<LocalMlClient.MlPrediction> predictions =
                mlClient.analyze(inputs.stream().map(AiAnalysisInput::text).toList());
        if (predictions == null) {
            return baseline;
        }
        LocalMlClient.MlHealth health = mlClient.health();
        String model = health.model() != null ? health.model() : "scikit-learn-tfidf";
        List<AiAnalysisResult> results = new ArrayList<>();
        for (int i = 0; i < baseline.size(); i++) {
            AiAnalysisResult rule = baseline.get(i);
            LocalMlClient.MlPrediction prediction = predictions.get(i);
            Sentiment sentiment = prediction.sentiment();
            com.feedbackiq.domain.enums.FeedbackCategory category = prediction.category() != null
                    ? prediction.category()
                    : rule.category();
            results.add(new AiAnalysisResult(
                    rule.feedbackId(), true, AnalysisProvider.LOCAL_ML, AnalysisMode.ML, model,
                    sentiment, category, rule.topic(), rule.subtopic(), rule.emotion(),
                    rule.urgency(), rule.severity(), rule.summary(), rule.bugDescription(),
                    rule.featureRequests(), prediction.confidence(), rule.rawResponse(), null,
                    System.currentTimeMillis() - start));
        }
        return results;
    }
}
