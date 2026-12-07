package com.feedbackiq.service;

import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.IssueGroup;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.domain.enums.IssueStatus;
import com.feedbackiq.domain.enums.Priority;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.domain.enums.Urgency;
import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.repository.FeatureRequestRepository;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.IssueGroupRepository;
import com.feedbackiq.repository.ProductRepository;
import com.feedbackiq.util.TextUtils;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

@Service
public class AnalyticsService {

    private static final DateTimeFormatter DAY_LABEL = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH);
    private static final DateTimeFormatter MONTH_LABEL = DateTimeFormatter.ofPattern("MMM yyyy", Locale.ENGLISH);

    private final FeedbackRepository feedbackRepository;
    private final IssueGroupRepository issueGroupRepository;
    private final FeatureRequestRepository featureRequestRepository;
    private final ProductRepository productRepository;
    private final ProductAccessService productAccessService;

    public AnalyticsService(FeedbackRepository feedbackRepository, IssueGroupRepository issueGroupRepository,
                            FeatureRequestRepository featureRequestRepository, ProductRepository productRepository,
                            ProductAccessService productAccessService) {
        this.feedbackRepository = feedbackRepository;
        this.issueGroupRepository = issueGroupRepository;
        this.featureRequestRepository = featureRequestRepository;
        this.productRepository = productRepository;
        this.productAccessService = productAccessService;
    }

    public record DateRange(Instant from, Instant to) {
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.OverviewResponse overview(Long productId, Instant from, Instant to) {
        Product product = productAccessService.requireProduct(productId);
        DateRange range = normalizeRange(productId, from, to, 30);
        Instant weekStart = Instant.now().minus(7, ChronoUnit.DAYS);
        Instant previousWeekStart = weekStart.minus(7, ChronoUnit.DAYS);
        Instant now = Instant.now();

        long total = feedbackRepository.countInRange(productId, range.from(), range.to());
        long analyzed = feedbackRepository.countByProductIdAndStatusAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                productId, FeedbackStatus.ANALYZED, range.from(), range.to());
        long pending = Math.max(0, total - analyzed);
        long positive = feedbackRepository.countByProductIdAndSentimentAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                productId, Sentiment.POSITIVE, range.from(), range.to());
        long negative = feedbackRepository.countByProductIdAndSentimentAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                productId, Sentiment.NEGATIVE, range.from(), range.to());
        long neutral = Math.max(0, total - positive - negative);
        AnalyticsDtos.SentimentBreakdown sentiment = breakdown(total, positive, negative, neutral);

        long thisWeek = feedbackRepository.countInRange(productId, weekStart, now.plusSeconds(1));
        long previousWeek = feedbackRepository.countInRange(productId, previousWeekStart, weekStart);
        long negativeThisWeek = feedbackRepository
                .countByProductIdAndSentimentAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                        productId, Sentiment.NEGATIVE, weekStart, now.plusSeconds(1));
        long negativePreviousWeek = feedbackRepository
                .countByProductIdAndSentimentAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                        productId, Sentiment.NEGATIVE, previousWeekStart, weekStart);

        List<IssueGroup> groups = issueGroupRepository
                .findByProductIdOrderByPriorityScoreDescLastSeenAtDesc(productId);
        long openIssues = groups.stream().filter(group -> group.getStatus() != IssueStatus.RESOLVED).count();
        long highPriority = groups.stream()
                .filter(group -> group.getStatus() != IssueStatus.RESOLVED)
                .filter(group -> group.getPriority() == Priority.HIGH || group.getPriority() == Priority.CRITICAL)
                .count();
        long critical = groups.stream()
                .filter(group -> group.getStatus() != IssueStatus.RESOLVED)
                .filter(group -> group.getPriority() == Priority.CRITICAL)
                .count();
        List<AnalyticsDtos.AnomalyDto> anomalies = detectAnomalies(productId, range.from(), range.to());

        Map<String, Long> featureCounts = new LinkedHashMap<>();
        featureRequestRepository.aggregate(productId, Sentiment.NEGATIVE,
                        range.from()).forEach(aggregate -> featureCounts.put(aggregate.getNormalizedKey(),
                        aggregate.getRequestCount() == null ? 0 : aggregate.getRequestCount()));
        long featureMentions = featureCounts.values().stream().mapToLong(Long::longValue).sum();
        long distinctFeatures = featureCounts.size();

        List<Object[]> sourceRows = feedbackRepository.countBySource(productId, range.from(), range.to());
        List<Object[]> categoryRows = feedbackRepository.countByCategory(productId, range.from(), range.to());
        List<Object[]> topicRows = feedbackRepository.countByTopic(productId, range.from(), range.to());
        List<FeedbackRepository.FeedbackTimePoint> points =
                feedbackRepository.findTimePoints(productId, range.from(), range.to());

        List<AnalyticsDtos.MetricCount> severity = distribution(
                points.stream().map(FeedbackRepository.FeedbackTimePoint::getSeverity).toList(),
                Severity.values());
        List<AnalyticsDtos.MetricCount> urgency = distribution(
                points.stream().map(FeedbackRepository.FeedbackTimePoint::getUrgency).toList(),
                Urgency.values());

        List<AnalyticsDtos.WowMetric> wowMetrics = List.of(
                new AnalyticsDtos.WowMetric("volume", "Feedback volume", thisWeek, previousWeek,
                        percentChange(thisWeek, previousWeek), direction(thisWeek, previousWeek, true)),
                new AnalyticsDtos.WowMetric("negative", "Negative feedback", negativeThisWeek, negativePreviousWeek,
                        percentChange(negativeThisWeek, previousWeek == 0 ? 0 : negativePreviousWeek),
                        direction(negativeThisWeek, negativePreviousWeek, false)));

        return new AnalyticsDtos.OverviewResponse(
                product.getId(),
                product.getName(),
                product.isDemoData(),
                range.from().toString(),
                range.to().toString(),
                total,
                analyzed,
                pending,
                sentiment,
                roundNullable(feedbackRepository.averageRating(productId, range.from(), range.to())),
                thisWeek,
                previousWeek,
                percentChange(thisWeek, previousWeek),
                negativeThisWeek,
                negativePreviousWeek,
                percentChange(negativeThisWeek, negativePreviousWeek),
                openIssues,
                highPriority,
                critical,
                anomalies.size(),
                featureMentions,
                distinctFeatures,
                sourceRows.size(),
                feedbackRepository.latestCreatedAt(productId),
                metricCountsFromSentiment(categoryRows, total),
                topicMetricCounts(topicRows, total),
                severity,
                urgency,
                sourceMetricCounts(sourceRows, total),
                wowMetrics);
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.TrendResponse trends(Long productId, String granularity, Instant from, Instant to) {
        productAccessService.requireProduct(productId);
        DateRange range = normalizeRange(productId, from, to, 30);
        String mode = normalizeGranularity(granularity);
        List<FeedbackRepository.FeedbackTimePoint> points =
                feedbackRepository.findTimePoints(productId, range.from(), range.to());

        Map<String, Bucket> buckets = new LinkedHashMap<>();
        for (FeedbackRepository.FeedbackTimePoint point : points) {
            LocalDate date = point.getSubmittedAt().atZone(ZoneOffset.UTC).toLocalDate();
            LocalDate bucketDate = switch (mode) {
                case "week" -> date.with(java.time.DayOfWeek.MONDAY);
                case "month" -> date.withDayOfMonth(1);
                default -> date;
            };
            String key = bucketDate.toString();
            Bucket bucket = buckets.computeIfAbsent(key, ignored -> new Bucket(bucketDate));
            bucket.add(point);
        }
        List<AnalyticsDtos.TrendPoint> trendPoints = buckets.values().stream()
                .sorted(Comparator.comparing(bucket -> bucket.date))
                .map(bucket -> new AnalyticsDtos.TrendPoint(
                        bucket.date.toString(),
                        label(bucket.date, mode),
                        bucket.positive,
                        bucket.negative,
                        bucket.neutral,
                        bucket.total,
                        bucket.ratedCount == 0 ? null : round(bucket.ratingTotal / bucket.ratedCount)))
                .toList();

        long positive = trendPoints.stream().mapToLong(AnalyticsDtos.TrendPoint::positive).sum();
        long negative = trendPoints.stream().mapToLong(AnalyticsDtos.TrendPoint::negative).sum();
        long neutral = trendPoints.stream().mapToLong(AnalyticsDtos.TrendPoint::neutral).sum();
        long total = trendPoints.stream().mapToLong(AnalyticsDtos.TrendPoint::total).sum();
        return new AnalyticsDtos.TrendResponse(mode, range.from().toString(), range.to().toString(),
                trendPoints, breakdown(total, positive, negative, neutral));
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.TrendComparison compare(Long productId, Instant from, Instant to) {
        productAccessService.requireProduct(productId);
        DateRange range = normalizeRange(productId, from, to, 30);
        long lengthMs = Math.max(86_400_000L, Duration.between(range.from(), range.to()).toMillis());
        Instant previousFrom = range.from().minusMillis(lengthMs);
        Instant previousTo = range.from();

        AnalyticsDtos.SentimentBreakdown current = periodBreakdown(productId, range.from(), range.to());
        AnalyticsDtos.SentimentBreakdown previous = periodBreakdown(productId, previousFrom, previousTo);
        long currentVolume = current.total();
        long previousVolume = previous.total();

        return new AnalyticsDtos.TrendComparison(
                formatDate(range.from()) + " - " + formatDate(range.to()),
                formatDate(previousFrom) + " - " + formatDate(previousTo),
                current,
                previous,
                percentChange(current.negative(), previous.negative()),
                percentChange(current.positive(), previous.positive()),
                currentVolume - previousVolume,
                percentChange(currentVolume, previousVolume));
    }

    @Transactional(readOnly = true)
    public List<AnalyticsDtos.AnomalyDto> anomalies(Long productId, Instant from, Instant to) {
        productAccessService.requireProduct(productId);
        DateRange range = normalizeRange(productId, from, to, 30);
        return detectAnomalies(productId, range.from(), range.to());
    }

    @Transactional(readOnly = true)
    public AnalyticsDtos.OverviewResponse defaultOverview(Long productId) {
        return overview(productId, null, null);
    }

    /**
     * Statistical anomaly detection over daily buckets. A day is flagged when its negative
     * feedback volume is at least 3, at least 1.5x the mean of the previous 7 calendar days,
     * and at least two standard deviations above that baseline. Category-level spikes use the
     * same rule on the per-category daily counts. All evidence points at real stored feedback.
     */
    private List<AnalyticsDtos.AnomalyDto> detectAnomalies(Long productId, Instant from, Instant to) {
        List<FeedbackRepository.FeedbackTimePoint> points =
                feedbackRepository.findTimePoints(productId, from, to);
        if (points.size() < 8) {
            return List.of();
        }
        LocalDate start = from.atZone(ZoneOffset.UTC).toLocalDate();
        LocalDate end = to.atZone(ZoneOffset.UTC).toLocalDate();
        Map<LocalDate, Map<FeedbackCategory, Long>> negativeByDay = new LinkedHashMap<>();
        for (FeedbackRepository.FeedbackTimePoint point : points) {
            if (point.getSentiment() != Sentiment.NEGATIVE) {
                continue;
            }
            LocalDate date = point.getSubmittedAt().atZone(ZoneOffset.UTC).toLocalDate();
            FeedbackCategory category = point.getCategory();
            negativeByDay.computeIfAbsent(date, ignored -> new EnumMap<>(FeedbackCategory.class))
                    .merge(category == null ? FeedbackCategory.OTHER : category, 1L, Long::sum);
        }
        List<LocalDate> days = new ArrayList<>();
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            days.add(date);
        }
        List<AnalyticsDtos.AnomalyDto> anomalies = new ArrayList<>();
        for (int index = 5; index < days.size(); index++) {
            LocalDate day = days.get(index);
            long currentNegative = negativeByDay.getOrDefault(day, Map.of()).values().stream()
                    .mapToLong(Long::longValue).sum();
            List<Double> baselineValues = new ArrayList<>();
            for (int offset = 1; offset <= 7; offset++) {
                LocalDate baselineDay = day.minusDays(offset);
                baselineValues.add((double) negativeByDay.getOrDefault(baselineDay, Map.of())
                        .values().stream().mapToLong(Long::longValue).sum());
            }
            Spike spike = spike(currentNegative, baselineValues);
            if (spike.detected()) {
                anomalies.add(anomaly(productId, "NEGATIVE_VOLUME_SPIKE", "Negative feedback spike",
                        "Negative feedback rose to " + currentNegative + " on " + day
                                + ", compared with a 7-day average of " + round(spike.mean()) + ".",
                        spike, day, null, "negative_feedback", currentNegative));
            }
            for (FeedbackCategory category : FeedbackCategory.values()) {
                long currentCategory = negativeByDay.getOrDefault(day, Map.of()).getOrDefault(category, 0L);
                if (currentCategory < 3) {
                    continue;
                }
                List<Double> categoryBaseline = new ArrayList<>();
                for (int offset = 1; offset <= 7; offset++) {
                    LocalDate baselineDay = day.minusDays(offset);
                    categoryBaseline.add((double) negativeByDay.getOrDefault(baselineDay, Map.of())
                            .getOrDefault(category, 0L));
                }
                Spike categorySpike = spike(currentCategory, categoryBaseline);
                if (categorySpike.detected() && categorySpike.score() >= 2.5) {
                    anomalies.add(anomaly(productId, "CATEGORY_NEGATIVE_SPIKE",
                            TextUtils.titleCase(category.name()) + " complaints spike",
                            "Negative " + TextUtils.titleCase(category.name()) + " feedback reached "
                                    + currentCategory + " on " + day + ", versus a baseline of "
                                    + round(categorySpike.mean()) + ".",
                            categorySpike, day, category, category.name().toLowerCase(Locale.ROOT), currentCategory));
                }
            }
        }
        return anomalies.stream()
                .sorted(Comparator.comparingDouble(AnalyticsDtos.AnomalyDto::score).reversed())
                .limit(8)
                .toList();
    }

    private AnalyticsDtos.AnomalyDto anomaly(Long productId, String type, String title, String description,
                                             Spike spike, LocalDate day, FeedbackCategory category,
                                             String metric, long current) {
        Instant dayStart = day.atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant dayEnd = day.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        List<Feedback> evidence = feedbackRepository.findRecentBySentiment(
                        productId, Sentiment.NEGATIVE, dayStart, dayEnd, PageRequest.of(0, 50)).stream()
                .filter(feedback -> category == null || feedback.getCategory() == category)
                .limit(3)
                .toList();
        List<AnalyticsDtos.EvidenceRef> references = evidence.stream()
                .map(feedback -> new AnalyticsDtos.EvidenceRef(feedback.getId(),
                        TextUtils.truncate(feedback.getOriginalText(), 240), feedback.getSentiment(),
                        feedback.getSubmittedAt() == null ? null : feedback.getSubmittedAt().toString()))
                .toList();
        Severity severity = spike.score() >= 4 ? Severity.CRITICAL
                : spike.score() >= 3 ? Severity.HIGH : Severity.MEDIUM;
        return new AnalyticsDtos.AnomalyDto(
                type + ":" + day + (category == null ? "" : ":" + category.name()),
                type,
                title,
                description,
                severity,
                round(spike.score()),
                metric,
                current,
                round(spike.mean()),
                round(percentChange(current, spike.mean())),
                day.toString(),
                day.toString(),
                references);
    }

    private Spike spike(long current, List<Double> baseline) {
        double mean = baseline.stream().mapToDouble(Double::doubleValue).average().orElse(0);
        double variance = baseline.stream()
                .mapToDouble(value -> Math.pow(value - mean, 2))
                .average().orElse(0);
        double std = Math.sqrt(variance);
        double score = std < 0.5 ? (current > mean ? (current - mean) / 0.5 : 0) : (current - mean) / std;
        boolean detected = current >= 3 && mean > 0 && current >= mean * 1.5 && score >= 2.0;
        return new Spike(detected, mean, std, score);
    }

    private AnalyticsDtos.SentimentBreakdown periodBreakdown(Long productId, Instant from, Instant to) {
        long total = feedbackRepository.countInRange(productId, from, to);
        long positive = feedbackRepository.countByProductIdAndSentimentAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                productId, Sentiment.POSITIVE, from, to);
        long negative = feedbackRepository.countByProductIdAndSentimentAndSubmittedAtGreaterThanEqualAndSubmittedAtLessThan(
                productId, Sentiment.NEGATIVE, from, to);
        return breakdown(total, positive, negative, Math.max(0, total - positive - negative));
    }

    private AnalyticsDtos.SentimentBreakdown breakdown(long total, long positive, long negative, long neutral) {
        return new AnalyticsDtos.SentimentBreakdown(total, positive, negative, neutral,
                percent(positive, total), percent(negative, total), percent(neutral, total));
    }

    private List<AnalyticsDtos.MetricCount> metricCountsFromSentiment(List<Object[]> rows, long total) {
        List<AnalyticsDtos.MetricCount> result = new ArrayList<>();
        for (Object[] row : rows) {
            FeedbackCategory category = (FeedbackCategory) row[0];
            long count = ((Number) row[1]).longValue();
            String key = category == null ? "OTHER" : category.name();
            String label = category == null ? "Uncategorized" : TextUtils.titleCase(category.name());
            result.add(new AnalyticsDtos.MetricCount(key, label, count, percent(count, total)));
        }
        result.sort(Comparator.comparingLong(AnalyticsDtos.MetricCount::count).reversed());
        return result.size() > 8 ? result.subList(0, 8) : result;
    }

    private List<AnalyticsDtos.MetricCount> topicMetricCounts(List<Object[]> rows, long total) {
        List<AnalyticsDtos.MetricCount> result = new ArrayList<>();
        for (Object[] row : rows) {
            String topic = (String) row[0];
            long count = ((Number) row[1]).longValue();
            result.add(new AnalyticsDtos.MetricCount(TextUtils.normalizeFeatureKey(topic), topic, count,
                    percent(count, total)));
        }
        result.sort(Comparator.comparingLong(AnalyticsDtos.MetricCount::count).reversed());
        return result.size() > 10 ? result.subList(0, 10) : result;
    }

    private List<AnalyticsDtos.MetricCount> sourceMetricCounts(List<Object[]> rows, long total) {
        List<AnalyticsDtos.MetricCount> result = new ArrayList<>();
        for (Object[] row : rows) {
            String name = (String) row[0];
            Object type = row[1];
            long count = ((Number) row[2]).longValue();
            String key = type == null ? name : type.toString();
            result.add(new AnalyticsDtos.MetricCount(key, name, count, percent(count, total)));
        }
        return result;
    }

    private <E extends Enum<E>> List<AnalyticsDtos.MetricCount> distribution(List<E> values, E[] enumValues) {
        Map<E, Long> counts = new EnumMap<>(enumValues[0].getDeclaringClass());
        long total = 0;
        for (E value : values) {
            if (value != null) {
                counts.merge(value, 1L, Long::sum);
                total++;
            }
        }
        List<AnalyticsDtos.MetricCount> result = new ArrayList<>();
        for (E value : enumValues) {
            long count = counts.getOrDefault(value, 0L);
            result.add(new AnalyticsDtos.MetricCount(value.name(), TextUtils.titleCase(value.name()),
                    count, percent(count, total)));
        }
        return result;
    }

    private String direction(long current, long previous, boolean higherIsBetter) {
        if (current == previous) {
            return "flat";
        }
        boolean increased = current > previous;
        return increased == higherIsBetter ? "up" : "down";
    }

    private double percentChange(long current, long previous) {
        if (previous == 0) {
            return current == 0 ? 0 : 100;
        }
        return round((current - previous) * 100.0 / previous);
    }

    private double percentChange(double current, double previous) {
        if (previous == 0) {
            return current == 0 ? 0 : 100;
        }
        return round((current - previous) * 100.0 / previous);
    }

    private double percent(long value, long total) {
        return total == 0 ? 0 : round(value * 100.0 / total);
    }

    private double round(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private Double roundNullable(Double value) {
        return value == null ? null : round(value);
    }

    private String label(LocalDate date, String granularity) {
        return "month".equals(granularity) ? date.format(MONTH_LABEL) : date.format(DAY_LABEL);
    }

    private String formatDate(Instant instant) {
        return instant.atZone(ZoneOffset.UTC).toLocalDate().toString();
    }

    private String normalizeGranularity(String granularity) {
        String value = granularity == null ? "day" : granularity.trim().toLowerCase(Locale.ROOT);
        return switch (value) {
            case "week", "month" -> value;
            default -> "day";
        };
    }

    private DateRange normalizeRange(Long productId, Instant from, Instant to, int defaultDays) {
        Instant normalizedTo = to == null ? Instant.now() : to;
        Instant normalizedFrom = from == null ? normalizedTo.minus(defaultDays, ChronoUnit.DAYS) : from;
        if (!normalizedFrom.isBefore(normalizedTo)) {
            normalizedFrom = normalizedTo.minus(defaultDays, ChronoUnit.DAYS);
        }
        // Imported historical feedback (for example a Play Store export) can be entirely
        // older than the default window, which made the dashboard look empty even though
        // the product had thousands of analysed rows. Only when the caller supplied no
        // explicit range and the default window has no data, widen to the real data range.
        if (from == null && to == null
                && feedbackRepository.countInRange(productId, normalizedFrom, normalizedTo) == 0) {
            Instant earliest = feedbackRepository.earliestSubmittedAt(productId);
            Instant latest = feedbackRepository.latestSubmittedAt(productId);
            if (earliest != null && latest != null) {
                return new DateRange(earliest, latest.plusSeconds(1));
            }
        }
        return new DateRange(normalizedFrom, normalizedTo);
    }

    private record Spike(boolean detected, double mean, double std, double score) {
    }

    private static final class Bucket {
        private final LocalDate date;
        private long positive;
        private long negative;
        private long neutral;
        private long total;
        private double ratingTotal;
        private long ratedCount;

        private Bucket(LocalDate date) {
            this.date = date;
        }

        private void add(FeedbackRepository.FeedbackTimePoint point) {
            total++;
            if (point.getSentiment() == Sentiment.POSITIVE) {
                positive++;
            } else if (point.getSentiment() == Sentiment.NEGATIVE) {
                negative++;
            } else {
                neutral++;
            }
            if (point.getRating() != null) {
                ratingTotal += point.getRating();
                ratedCount++;
            }
        }
    }
}
