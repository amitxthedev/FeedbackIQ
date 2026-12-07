package com.feedbackiq.repository;

import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.domain.enums.Sentiment;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface FeedbackRepository extends JpaRepository<Feedback, Long>, JpaSpecificationExecutor<Feedback> {

    boolean existsByProductIdAndContentHash(Long productId, String contentHash);

    @Query("select f.contentHash from Feedback f where f.product.id = :productId")
    List<String> findContentHashesByProductId(@Param("productId") Long productId);

    Optional<Feedback> findByIdAndProductId(Long id, Long productId);

    List<Feedback> findByProductIdAndIdNotOrderBySubmittedAtDesc(Long productId, Long id, Pageable pageable);

    List<Feedback> findByProductIdOrderBySubmittedAtDesc(Long productId, Pageable pageable);

    List<Feedback> findByProductIdAndCategoryAndSentimentOrderBySubmittedAtDesc(
            Long productId, com.feedbackiq.domain.enums.FeedbackCategory category,
            Sentiment sentiment, Pageable pageable);

    long countByProductId(Long productId);

    long countByStatus(FeedbackStatus status);

    long countByProductIdAndStatus(Long productId, FeedbackStatus status);

    long countByProductIdAndStatusIn(Long productId, java.util.Collection<FeedbackStatus> statuses);

    long countByProductIdAndStatusAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
            Long productId, FeedbackStatus status, Instant from, Instant to);

    long countByProductIdAndSentiment(Long productId, Sentiment sentiment);

    @Query("select max(f.createdAt) from Feedback f where f.product.id = :productId")
    Instant latestCreatedAt(@Param("productId") Long productId);

    @Query("select max(f.submittedAt) from Feedback f where f.product.id = :productId")
    Instant latestSubmittedAt(@Param("productId") Long productId);

    @Query("select min(f.submittedAt) from Feedback f where f.product.id = :productId")
    Instant earliestSubmittedAt(@Param("productId") Long productId);

    @Query("""
            select f.source.type as sourceType, count(f) as feedbackCount, max(f.createdAt) as lastIngestedAt
            from Feedback f
            where (:ownerId is null or f.product.owner.id = :ownerId)
            group by f.source.type
            """)
    java.util.List<SourceAggregate> sourceStats(@Param("ownerId") Long ownerId);

    interface SourceAggregate {
        com.feedbackiq.domain.enums.FeedbackSourceType getSourceType();

        Long getFeedbackCount();

        Instant getLastIngestedAt();
    }

    long countByProductIdAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(Long productId, Instant from, Instant to);

    long countByProductIdAndSentimentAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
            Long productId, Sentiment sentiment, Instant from, Instant to);

    @Query("""
            select f from Feedback f
            where f.product.id = :productId
              and f.sentiment = :sentiment
              and (:fromDate is null or f.submittedAt >= :fromDate)
              and (:toDate is null or f.submittedAt < :toDate)
            order by f.submittedAt desc
            """)
    List<Feedback> findRecentBySentiment(
            @Param("productId") Long productId,
            @Param("sentiment") Sentiment sentiment,
            @Param("fromDate") Instant fromDate,
            @Param("toDate") Instant toDate,
            Pageable pageable);

    @Query("select count(f) from Feedback f where f.product.id = :productId and f.submittedAt >= :fromDate and f.submittedAt < :toDate")
    long countInRange(@Param("productId") Long productId, @Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query("select avg(f.rating) from Feedback f where f.product.id = :productId and f.rating is not null and (:fromDate is null or f.submittedAt >= :fromDate) and (:toDate is null or f.submittedAt < :toDate)")
    Double averageRating(@Param("productId") Long productId, @Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query("""
            select f.id from Feedback f
            where f.product.id = :productId
              and (:scope = 'ALL'
                   or (:scope = 'PENDING' and f.status = :pending)
                   or (:scope = 'FAILED' and f.status = :failed))
            order by f.submittedAt asc
            """)
    List<Long> findIdsForAnalysis(
            @Param("productId") Long productId,
            @Param("scope") String scope,
            @Param("pending") FeedbackStatus pending,
            @Param("failed") FeedbackStatus failed);

    @Query("""
            select f.submittedAt as submittedAt, f.sentiment as sentiment, f.category as category,
                   f.urgency as urgency, f.severity as severity, f.rating as rating
            from Feedback f
            where f.product.id = :productId and f.submittedAt >= :fromDate and f.submittedAt < :toDate
            order by f.submittedAt asc
            """)
    List<FeedbackTimePoint> findTimePoints(
            @Param("productId") Long productId,
            @Param("fromDate") Instant fromDate,
            @Param("toDate") Instant toDate);

    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"product", "product.owner", "source"})
    List<Feedback> findWithProductAndSourceByIdIn(java.util.Collection<Long> ids);

    @org.springframework.data.jpa.repository.Modifying
    @Query("update Feedback f set f.issueGroup = null where f.product.id = :productId")
    int clearIssueGroups(@Param("productId") Long productId);

    @Query("select f.category, count(f) from Feedback f where f.product.id = :productId and (:fromDate is null or f.submittedAt >= :fromDate) and (:toDate is null or f.submittedAt < :toDate) group by f.category")
    List<Object[]> countByCategory(@Param("productId") Long productId, @Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query("select f.source.name, f.source.type, count(f) from Feedback f where f.product.id = :productId and (:fromDate is null or f.submittedAt >= :fromDate) and (:toDate is null or f.submittedAt < :toDate) group by f.source.name, f.source.type order by count(f) desc")
    List<Object[]> countBySource(@Param("productId") Long productId, @Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query("select f.topic, count(f) from Feedback f where f.product.id = :productId and f.topic is not null and (:fromDate is null or f.submittedAt >= :fromDate) and (:toDate is null or f.submittedAt < :toDate) group by f.topic order by count(f) desc")
    List<Object[]> countByTopic(@Param("productId") Long productId, @Param("fromDate") Instant fromDate, @Param("toDate") Instant toDate);

    @Query("select f.analysisProvider, count(f) from Feedback f where f.product.id = :productId group by f.analysisProvider")
    List<Object[]> countByAnalysisProvider(@Param("productId") Long productId);

    interface FeedbackTimePoint {
        Instant getSubmittedAt();

        Sentiment getSentiment();

        com.feedbackiq.domain.enums.FeedbackCategory getCategory();

        com.feedbackiq.domain.enums.Urgency getUrgency();

        com.feedbackiq.domain.enums.Severity getSeverity();

        Integer getRating();
    }
}
