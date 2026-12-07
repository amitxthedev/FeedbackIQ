package com.feedbackiq.repository;

import com.feedbackiq.domain.AiModelRun;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AiModelRunRepository extends JpaRepository<AiModelRun, Long> {
    List<AiModelRun> findAllByOrderByCreatedAtDesc(Pageable pageable);
}
