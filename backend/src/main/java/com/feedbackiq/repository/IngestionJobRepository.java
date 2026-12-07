package com.feedbackiq.repository;

import com.feedbackiq.domain.IngestionJob;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface IngestionJobRepository extends JpaRepository<IngestionJob, Long> {
    Page<IngestionJob> findByProductIdOrderByCreatedAtDesc(Long productId, Pageable pageable);

    Page<IngestionJob> findAllByOrderByCreatedAtDesc(Pageable pageable);

    Optional<IngestionJob> findByIdAndProductId(Long id, Long productId);
}
