package com.feedbackiq.repository;

import com.feedbackiq.domain.FeedbackSource;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FeedbackSourceRepository extends JpaRepository<FeedbackSource, Long> {
    Optional<FeedbackSource> findByType(FeedbackSourceType type);

    List<FeedbackSource> findByActiveTrueOrderByNameAsc();
}
