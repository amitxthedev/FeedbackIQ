package com.feedbackiq.repository;

import com.feedbackiq.domain.IssueGroup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface IssueGroupRepository extends JpaRepository<IssueGroup, Long> {
    List<IssueGroup> findByProductIdOrderByPriorityScoreDescLastSeenAtDesc(Long productId);

    Optional<IssueGroup> findByIdAndProductId(Long id, Long productId);

    Optional<IssueGroup> findByProductIdAndNormalizedTitle(Long productId, String normalizedTitle);

    void deleteByProductId(Long productId);

    long countByProductId(Long productId);
}
