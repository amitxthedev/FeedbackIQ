package com.feedbackiq.repository;

import com.feedbackiq.domain.FeatureRequest;
import com.feedbackiq.domain.enums.Sentiment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface FeatureRequestRepository extends JpaRepository<FeatureRequest, Long> {

    List<FeatureRequest> findByProductIdAndNormalizedKeyOrderByCreatedAtDesc(Long productId, String normalizedKey);

    List<FeatureRequest> findByFeedbackIdOrderByCreatedAtAsc(Long feedbackId);

    boolean existsByFeedbackIdAndNormalizedKey(Long feedbackId, String normalizedKey);

    void deleteByFeedbackId(Long feedbackId);

    long countByProductId(Long productId);

    @Query("""
            select fr.normalizedKey as normalizedKey, min(fr.name) as name, count(fr) as requestCount,
                   sum(case when fr.sentiment = :negative then 1 else 0 end) as negativeCount,
                   max(fr.createdAt) as lastSeen
            from FeatureRequest fr
            where fr.product.id = :productId
              and (:fromDate is null or fr.createdAt >= :fromDate)
            group by fr.normalizedKey
            order by count(fr) desc
            """)
    List<FeatureAggregate> aggregate(
            @Param("productId") Long productId,
            @Param("negative") Sentiment negative,
            @Param("fromDate") Instant fromDate);

    interface FeatureAggregate {
        String getNormalizedKey();

        String getName();

        Long getRequestCount();

        Long getNegativeCount();

        Instant getLastSeen();
    }
}
