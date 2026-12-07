package com.feedbackiq.repository;

import com.feedbackiq.domain.FeedbackAnalysis;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Sentiment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface FeedbackAnalysisRepository extends JpaRepository<FeedbackAnalysis, Long> {

    List<FeedbackAnalysis> findByFeedbackIdOrderByCreatedAtDesc(Long feedbackId);

    Optional<FeedbackAnalysis> findFirstByFeedbackIdAndPrimaryAnalysisTrue(Long feedbackId);

    long countByProvider(AnalysisProvider provider);

    long countByProviderAndSuccessTrue(AnalysisProvider provider);

    long countBySuccessTrue();

    long countBySuccessFalse();

    long countByFeedbackProductId(Long productId);

    long countByFeedbackProductIdAndSuccessTrue(Long productId);

    @Query("""
            select a from FeedbackAnalysis a
            where a.feedback.id in :feedbackIds and a.success = true
            order by a.createdAt desc
            """)
    List<FeedbackAnalysis> findByFeedbackIds(@Param("feedbackIds") List<Long> feedbackIds);

    @Query("""
            select a.provider, a.sentiment, count(a)
            from FeedbackAnalysis a
            where a.feedback.product.id = :productId and a.success = true
            group by a.provider, a.sentiment
            """)
    List<Object[]> countByProviderAndSentiment(@Param("productId") Long productId);

    long countByFeedbackProductIdAndProviderAndSentiment(Long productId, AnalysisProvider provider, Sentiment sentiment);

    List<FeedbackAnalysis> findByFeedbackProductIdAndSuccessTrue(Long productId);

    void deleteByFeedbackId(Long feedbackId);
}
