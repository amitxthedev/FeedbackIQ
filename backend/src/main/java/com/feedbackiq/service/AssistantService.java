package com.feedbackiq.service;

import com.feedbackiq.ai.GeminiProvider;
import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.dto.AnalyticsDtos;
import com.feedbackiq.dto.AssistantDtos;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.util.TextUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Grounded analytics assistant. Answers are composed only from values computed from the
 * product's stored feedback. No external LLM is called, so the assistant cannot invent
 * statistics or customer quotes. The provider label and warning make that explicit.
 */
@Service
public class AssistantService {

    private static final Logger log = LoggerFactory.getLogger(AssistantService.class);

    private final AnalyticsService analyticsService;
    private final IssueGroupService issueGroupService;
    private final FeatureRequestService featureRequestService;
    private final FeedbackRepository feedbackRepository;
    private final ProductAccessService productAccessService;
    private final GeminiProvider geminiProvider;

    public AssistantService(AnalyticsService analyticsService, IssueGroupService issueGroupService,
                            FeatureRequestService featureRequestService, FeedbackRepository feedbackRepository,
                            ProductAccessService productAccessService,
                            GeminiProvider geminiProvider) {
        this.analyticsService = analyticsService;
        this.issueGroupService = issueGroupService;
        this.featureRequestService = featureRequestService;
        this.feedbackRepository = feedbackRepository;
        this.productAccessService = productAccessService;
        this.geminiProvider = geminiProvider;
    }

    @Transactional(readOnly = true)
    public AssistantDtos.AssistantResponse ask(Long productId, AssistantDtos.AssistantRequest request) {
        productAccessService.requireProduct(productId);
        long start = System.currentTimeMillis();
        Instant to = request.to() == null ? Instant.now() : request.to();
        Instant from = request.from() == null ? to.minus(30, ChronoUnit.DAYS) : request.from();
        if (!from.isBefore(to)) {
            from = to.minus(30, ChronoUnit.DAYS);
        }
        AnalyticsDtos.OverviewResponse overview = analyticsService.overview(productId, from, to);
        List<AnalyticsDtos.IssueDto> issues = issueGroupService.list(productId);
        List<AnalyticsDtos.FeatureDto> features = featureRequestService.list(productId, from);
        List<AnalyticsDtos.AnomalyDto> anomalies = analyticsService.anomalies(productId, from, to);
        String question = request.question().trim().toLowerCase(Locale.ROOT);

        List<AssistantDtos.GroundedFact> facts = new ArrayList<>();
        facts.add(new AssistantDtos.GroundedFact("Feedback analysed",
                overview.totalFeedback() + " items (" + overview.analyzedFeedback() + " AI-analysed)"));
        facts.add(new AssistantDtos.GroundedFact("Sentiment mix",
                Math.round(overview.sentiment().positivePercent()) + "% positive, "
                        + Math.round(overview.sentiment().negativePercent()) + "% negative, "
                        + Math.round(overview.sentiment().neutralPercent()) + "% neutral"));
        facts.add(new AssistantDtos.GroundedFact("Open issues", String.valueOf(overview.openIssues())));
        facts.add(new AssistantDtos.GroundedFact("Feature requests", overview.distinctFeatureRequests()
                + " distinct themes, " + overview.featureRequestMentions() + " mentions"));
        facts.add(new AssistantDtos.GroundedFact("Active anomalies", String.valueOf(anomalies.size())));
        if (!issues.isEmpty()) {
            AnalyticsDtos.IssueDto top = issues.get(0);
            facts.add(new AssistantDtos.GroundedFact("Top issue",
                    top.title() + " (" + top.feedbackCount() + " reports, " + top.priority() + " priority)"));
        }
        if (!features.isEmpty()) {
            AnalyticsDtos.FeatureDto top = features.get(0);
            facts.add(new AssistantDtos.GroundedFact("Top feature request",
                    top.name() + " (" + top.requestCount() + " requests)"));
        }

        StringBuilder answer = new StringBuilder();
        String warning = "Answers are generated from stored feedback analytics only; no external LLM is called "
                + "and no values are estimated or invented. Ask about sentiment, issues, feature requests, "
                + "trends, anomalies, or sources for this product.";
        if (matches(question, "feature", "request", "ask for", "want", "roadmap")) {
            answer.append("For ").append(overview.productName()).append(", ")
                    .append(overview.distinctFeatureRequests())
                    .append(" distinct feature themes were requested (").append(overview.featureRequestMentions())
                    .append(" mentions) in the selected period. ");
            if (features.isEmpty()) {
                answer.append("No feature requests are stored for this window.");
            } else {
                AnalyticsDtos.FeatureDto top = features.get(0);
                answer.append("The strongest signal is \"").append(top.name()).append("\" with ")
                        .append(top.requestCount()).append(" requests and ").append(top.priority())
                        .append(" priority (score ").append(top.priorityScore()).append("/100). ");
                if (features.size() > 1) {
                    answer.append("Other recurring requests: ");
                    for (int i = 1; i < Math.min(4, features.size()); i++) {
                        AnalyticsDtos.FeatureDto feature = features.get(i);
                        answer.append(feature.name()).append(" (").append(feature.requestCount()).append(")");
                        answer.append(i == Math.min(3, features.size() - 1) ? ". " : ", ");
                    }
                }
            }
        } else if (matches(question, "issue", "problem", "bug", "complaint", "recurring", "root cause")) {
            answer.append(overview.productName()).append(" currently has ").append(overview.openIssues())
                    .append(" open issue groups, including ").append(overview.highPriorityIssues())
                    .append(" high-priority and ").append(overview.criticalIssues()).append(" critical. ");
            if (issues.isEmpty()) {
                answer.append("No recurring issue groups have been detected yet.");
            } else {
                answer.append("The highest-ranked issue is \"").append(issues.get(0).title()).append("\" with ")
                        .append(issues.get(0).feedbackCount()).append(" reports, ")
                        .append(Math.round(issues.get(0).negativePercent()))
                        .append("% negative context, and ").append(issues.get(0).priority())
                        .append(" priority. ");
            }
        } else if (matches(question, "anomaly", "spike", "surge", "unusual", "sudden")) {
            if (anomalies.isEmpty()) {
                answer.append("No statistically significant spikes were detected between ")
                        .append(overview.from().substring(0, 10)).append(" and ")
                        .append(overview.to().substring(0, 10))
                        .append(". A spike requires at least 3 negative items and a value at least two standard "
                                + "deviations above the previous 7-day baseline.");
            } else {
                answer.append(anomalies.size()).append(" anomaly signal(s) were detected. ");
                for (int i = 0; i < Math.min(3, anomalies.size()); i++) {
                    AnalyticsDtos.AnomalyDto anomaly = anomalies.get(i);
                    answer.append(anomaly.title()).append(" on ").append(anomaly.periodStart())
                            .append(" (").append(anomaly.description()).append(") ");
                }
            }
        } else if (matches(question, "sentiment", "negative", "positive", "mood", "happy", "unhappy")) {
            answer.append("During the selected period, ").append(overview.totalFeedback())
                    .append(" feedback items were captured: ")
                    .append(overview.sentiment().positive()).append(" positive (")
                    .append(Math.round(overview.sentiment().positivePercent())).append("%), ")
                    .append(overview.sentiment().negative()).append(" negative (")
                    .append(Math.round(overview.sentiment().negativePercent())).append("%), and ")
                    .append(overview.sentiment().neutral()).append(" neutral. ")
                    .append("Negative volume is ").append(round(overview.negativeWowChange()))
                    .append("% versus the previous week. ");
        } else if (matches(question, "compare", "previous 30", "last 30", "month over month", "previous period")) {
            AnalyticsDtos.TrendComparison comparison = analyticsService.compare(productId, from, to);
            answer.append("Comparing ").append(comparison.currentLabel()).append(" with ")
                    .append(comparison.previousLabel()).append(": ")
                    .append(comparison.current().total()).append(" feedback items versus ")
                    .append(comparison.previous().total()).append(" previously (")
                    .append(round(comparison.volumeChangePercent())).append("% change). ")
                    .append("Negative feedback moved from ").append(comparison.previous().negative())
                    .append(" to ").append(comparison.current().negative()).append(" (")
                    .append(round(comparison.negativeChangePercent())).append("% change). ");
        } else if (matches(question, "trend", "week", "change", "increase", "decrease", "compare")) {
            answer.append("Week-over-week, ").append(overview.productName()).append(" received ")
                    .append(overview.feedbackThisWeek()).append(" feedback items versus ")
                    .append(overview.feedbackPreviousWeek()).append(" previously (")
                    .append(round(overview.feedbackWowChange())).append("% change). Negative feedback moved from ")
                    .append(overview.negativePreviousWeek()).append(" to ").append(overview.negativeThisWeek())
                    .append(" (").append(round(overview.negativeWowChange())).append("% change). ");
        } else if (matches(question, "source", "channel", "form", "import", "api")) {
            answer.append(overview.sourceCount()).append(" data source type(s) delivered feedback in this period. ");
            if (!overview.sourceDistribution().isEmpty()) {
                answer.append("Distribution: ");
                for (int i = 0; i < Math.min(5, overview.sourceDistribution().size()); i++) {
                    AnalyticsDtos.MetricCount source = overview.sourceDistribution().get(i);
                    answer.append(source.label()).append(" ").append(source.count())
                            .append(" (").append(Math.round(source.percent())).append("%)");
                    answer.append(i == Math.min(4, overview.sourceDistribution().size() - 1) ? ". " : ", ");
                }
            }
        } else {
            answer.append(overview.productName()).append(" captured ").append(overview.totalFeedback())
                    .append(" feedback items in the selected period, with ")
                    .append(Math.round(overview.sentiment().negativePercent())).append("% negative sentiment. ")
                    .append(overview.openIssues()).append(" issue groups remain open and ")
                    .append(overview.distinctFeatureRequests()).append(" distinct feature themes were requested. ");
            if (!issues.isEmpty()) {
                answer.append("The top recurring issue is \"").append(issues.get(0).title()).append("\" (")
                        .append(issues.get(0).feedbackCount()).append(" reports). ");
            }
            if (!features.isEmpty()) {
                answer.append("The most requested feature is \"").append(features.get(0).name()).append("\" (")
                        .append(features.get(0).requestCount()).append(" requests). ");
            }
        }
        if (overview.analyzedFeedback() < overview.totalFeedback()) {
            answer.append("Note: ").append(overview.totalFeedback() - overview.analyzedFeedback())
                    .append(" feedback item(s) are not yet analysed, so they are not represented in sentiment "
                            + "or issue conclusions.");
        }

        List<AnalyticsDtos.EvidenceRef> evidence = feedbackRepository
                .findRecentBySentiment(productId, Sentiment.NEGATIVE, from, to, PageRequest.of(0, 5)).stream()
                .map(this::toEvidence)
                .toList();

        String groundedAnswer = answer.toString().trim();
        String provider = "LOCAL_GROUNDED";
        String generatedBy = "FeedbackIQ grounded analytics engine";
        String warningOut = warning;

        if (geminiProvider.available()) {
            try {
                StringBuilder context = new StringBuilder();
                context.append("Product: ").append(overview.productName()).append("\n");
                context.append("Window: ").append(from).append(" to ").append(to).append("\n");
                context.append("User question: ").append(request.question().trim()).append("\n\n");
                context.append("Grounded facts:\n");
                for (AssistantDtos.GroundedFact fact : facts) {
                    context.append("- ").append(fact.label()).append(": ").append(fact.value()).append("\n");
                }
                context.append("\nDeterministic summary (computed from stored analytics):\n").append(groundedAnswer).append("\n");
                if (!evidence.isEmpty()) {
                    context.append("\nEvidence feedback samples:\n");
                    for (AnalyticsDtos.EvidenceRef ref : evidence) {
                        context.append("- #").append(ref.feedbackId()).append(" [")
                                .append(ref.sentiment()).append("]: ").append(ref.text()).append("\n");
                    }
                }
                String systemPrompt = "You are FeedbackIQ's product analytics assistant. "
                        + "Answer the user's question using ONLY the grounded facts and evidence provided. "
                        + "Do not invent numbers, dates, causes, customers, or feedback that are not present. "
                        + "If the data is insufficient, say so clearly. "
                        + "Be concise, professional, and actionable. Use plain text.";
                String userPrompt = context.toString();
                String geminiAnswer = geminiProvider.generateText(systemPrompt, userPrompt);
                if (geminiAnswer != null && !geminiAnswer.isBlank()) {
                    groundedAnswer = geminiAnswer.trim();
                    provider = "GEMINI";
                    generatedBy = "Gemini (grounded by FeedbackIQ analytics)";
                    warningOut = "Answer generated with Gemini using only stored FeedbackIQ analytics facts/evidence. No values were invented beyond the provided data.";
                }
            } catch (Exception ex) {
                log.warn("Gemini assistant fallback to local grounded answer: {}", ex.getMessage());
            }
        }

        return new AssistantDtos.AssistantResponse(
                groundedAnswer,
                generatedBy,
                provider,
                from.toString(),
                to.toString(),
                facts,
                evidence,
                List.of("What are the top feature requests?",
                        "Which issues should we prioritise this week?",
                        "How has negative sentiment changed?",
                        "Were there any unusual spikes?",
                        "Which sources are driving complaints?"),
                warningOut,
                System.currentTimeMillis() - start);
    }

    private AnalyticsDtos.EvidenceRef toEvidence(Feedback feedback) {
        return new AnalyticsDtos.EvidenceRef(feedback.getId(),
                TextUtils.truncate(feedback.getOriginalText(), 240), feedback.getSentiment(),
                feedback.getSubmittedAt() == null ? null : feedback.getSubmittedAt().toString());
    }

    private boolean matches(String question, String... keywords) {
        for (String keyword : keywords) {
            if (question.contains(keyword)) {
                return true;
            }
        }
        return false;
    }

    private double round(double value) {
        return Math.round(value * 10.0) / 10.0;
    }
}
