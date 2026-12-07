package com.feedbackiq.repository;

import com.feedbackiq.domain.AnalysisJob;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AnalysisJobRepository extends JpaRepository<AnalysisJob, Long> {
    Page<AnalysisJob> findByProductIdOrderByCreatedAtDesc(Long productId, Pageable pageable);

    List<AnalysisJob> findByStatusIn(Collection<com.feedbackiq.domain.enums.AnalysisJobStatus> statuses);

    Optional<AnalysisJob> findByIdAndProductId(Long id, Long productId);

    Optional<AnalysisJob> findFirstByProductIdAndStatusInOrderByCreatedAtDesc(
            Long productId, java.util.Collection<com.feedbackiq.domain.enums.AnalysisJobStatus> statuses);
}
