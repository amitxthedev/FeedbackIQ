package com.feedbackiq.ai;

import java.util.List;

public interface AiProvider {

    com.feedbackiq.domain.enums.AnalysisProvider provider();

    com.feedbackiq.domain.enums.AnalysisMode mode();

    String modelName();

    boolean available();

    String availabilityDetail();

    List<AiAnalysisResult> analyzeBatch(List<AiAnalysisInput> inputs);
}
