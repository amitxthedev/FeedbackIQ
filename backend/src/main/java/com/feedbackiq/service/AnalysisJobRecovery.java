package com.feedbackiq.service;

import com.feedbackiq.domain.AnalysisJob;
import com.feedbackiq.domain.enums.AnalysisJobStatus;
import com.feedbackiq.event.AnalysisJobRequestedEvent;
import com.feedbackiq.repository.AnalysisJobRepository;
import com.feedbackiq.repository.ProductRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.List;

/**
 * Re-queues analysis jobs that were still {@code QUEUED} or {@code RUNNING} when
 * the previous backend process stopped.
 *
 * <p>Without this, a restart during a long analysis leaves the job row looking
 * active forever: the UI shows a progress bar that never moves and the pending
 * feedback is never analysed. The job itself is resumable because
 * {@code findIdsForAnalysis} only selects {@code PENDING}/{@code FAILED}
 * feedback, so already-analysed rows are skipped.</p>
 */
@Component
public class AnalysisJobRecovery implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AnalysisJobRecovery.class);

    private final AnalysisJobRepository analysisJobRepository;
    private final ProductRepository productRepository;
    private final ApplicationEventPublisher eventPublisher;

    public AnalysisJobRecovery(AnalysisJobRepository analysisJobRepository,
                               ProductRepository productRepository,
                               ApplicationEventPublisher eventPublisher) {
        this.analysisJobRepository = analysisJobRepository;
        this.productRepository = productRepository;
        this.eventPublisher = eventPublisher;
    }

    @Override
    public void run(ApplicationArguments args) {
        List<AnalysisJob> jobs = analysisJobRepository.findByStatusIn(
                List.of(AnalysisJobStatus.QUEUED, AnalysisJobStatus.RUNNING));
        for (AnalysisJob job : jobs) {
            Long productId = job.getProduct() == null ? null : job.getProduct().getId();
            if (productId == null || !productRepository.existsById(productId)) {
                job.setStatus(AnalysisJobStatus.FAILED);
                job.setErrorMessage("Product no longer exists; job retired on startup.");
                job.setCompletedAt(Instant.now());
                analysisJobRepository.save(job);
                log.warn("Retired analysis job {} because product {} no longer exists",
                        job.getId(), productId);
                continue;
            }
            boolean wasRunning = job.getStatus() == AnalysisJobStatus.RUNNING;
            job.setStatus(AnalysisJobStatus.QUEUED);
            job.setCompletedAt(null);
            if (wasRunning) {
                job.setErrorMessage("Resumed after backend restart.");
            }
            analysisJobRepository.save(job);
            eventPublisher.publishEvent(new AnalysisJobRequestedEvent(job.getId()));
            log.info("Re-queued analysis job {} (product {}, provider {}) on startup",
                    job.getId(), productId, job.getProvider());
        }
    }
}
