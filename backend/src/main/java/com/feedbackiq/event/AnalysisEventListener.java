package com.feedbackiq.event;

import com.feedbackiq.service.AnalysisService;
import com.feedbackiq.service.IssueGroupService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class AnalysisEventListener {

    private static final Logger log = LoggerFactory.getLogger(AnalysisEventListener.class);

    private final AnalysisService analysisService;
    private final IssueGroupService issueGroupService;

    public AnalysisEventListener(AnalysisService analysisService, IssueGroupService issueGroupService) {
        this.analysisService = analysisService;
        this.issueGroupService = issueGroupService;
    }

    @Async("analysisExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onFeedbackIngested(FeedbackIngestedEvent event) {
        try {
            analysisService.analyzePending(event.feedbackId());
        } catch (Exception ex) {
            log.error("Async analysis failed for feedback {}", event.feedbackId(), ex);
        }
    }

    @Async("analysisExecutor")
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onJobRequested(AnalysisJobRequestedEvent event) {
        try {
            analysisService.runJob(event.jobId());
        } catch (Exception ex) {
            log.error("Async analysis job {} failed", event.jobId(), ex);
        }
    }

    @Async("analysisExecutor")
    @EventListener
    public void onAnalysisCompleted(AnalysisCompletedEvent event) {
        try {
            issueGroupService.rebuild(event.productId());
        } catch (Exception ex) {
            log.warn("Issue group rebuild failed for product {}: {}", event.productId(), ex.getMessage());
        }
    }
}
