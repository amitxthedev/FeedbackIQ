package com.feedbackiq.ai;

import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.Emotion;
import com.feedbackiq.domain.enums.FeedbackCategory;
import com.feedbackiq.domain.enums.Sentiment;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.domain.enums.Urgency;
import com.feedbackiq.util.TextUtils;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Deterministic, explainable baseline analyser.
 *
 * This is intentionally labelled RULE_BASELINE everywhere. It is not an LLM and it does not
 * claim to be one. It exists so FeedbackIQ remains fully functional and demonstrable without
 * paid cloud credentials, and it provides a comparison point for the Gemini and scikit-learn
 * pipelines. Scores and matched signals are stored in the rawResponse field for auditability.
 */
@Component
public class LexiconAnalyzer {

    public static final String MODEL_NAME = "feedbackiq-lexicon-v1";

    private static final Map<FeedbackCategory, List<String>> CATEGORY_KEYWORDS = new EnumMap<>(FeedbackCategory.class);
    private static final Map<String, Integer> POSITIVE_WORDS = new LinkedHashMap<>();
    private static final Map<String, Integer> NEGATIVE_WORDS = new LinkedHashMap<>();
    private static final Map<Emotion, List<String>> EMOTION_WORDS = new EnumMap<>(Emotion.class);
    private static final Set<String> NEGATORS = Set.of("not", "no", "never", "cannot", "cant", "can't", "dont",
            "don't", "doesnt", "doesn't", "didnt", "didn't", "wont", "won't", "isnt", "isn't", "wasnt", "wasn't",
            "without", "hardly", "barely");
    private static final Set<String> INTENSIFIERS = Set.of("very", "really", "extremely", "so", "too", "super",
            "highly", "completely", "totally", "absolutely");

    private static final Pattern FEATURE_ADD = Pattern.compile(
            "(?i)(?:please\\s+)?(?:add|include|provide|enable|allow|integrate|introduce|implement)\\s+"
                    + "(?:an?\\s+|the\\s+)?(?:option\\s+(?:for|to)\\s+)?(?:for\\s+)?([^.!?;]{2,90})");
    private static final Pattern FEATURE_SUPPORT_FOR = Pattern.compile(
            "(?i)(?:please\\s+)?(?:add\\s+)?support\\s+for\\s+([^.!?;]{2,90})");
    private static final Pattern FEATURE_WOULD_LIKE = Pattern.compile(
            "(?i)(?:i\\s+)?would\\s+(?:really\\s+)?like\\s+(?:to\\s+have\\s+)?(?:an?\\s+|the\\s+)?([^.!?;]{2,90})");
    private static final Pattern FEATURE_WISH = Pattern.compile(
            "(?i)(?:i\\s+)?wish\\s+(?:there\\s+was\\s+|there\\s+were\\s+|for\\s+)?(?:an?\\s+|the\\s+)?([^.!?;]{2,90})");
    private static final Pattern FEATURE_MISSING = Pattern.compile(
            "(?i)(?:missing|no)\\s+(?:an?\\s+|the\\s+)?([^.!?;]{2,60})\\s+(?:option|feature|support|button|mode)");
    private static final Pattern FEATURE_REQUEST_LABEL = Pattern.compile(
            "(?i)feature\\s+request\\s*:?\\s*([^.!?;]{2,90})");
    private static final Pattern FEATURE_ABILITY = Pattern.compile(
            "(?i)need\\s+(?:the\\s+)?ability\\s+to\\s+([^.!?;]{2,80})");
    private static final Pattern FEATURE_WOULD_HELP = Pattern.compile(
            "(?i)([^.!?;]{2,60})\\s+would\\s+(?:really\\s+)?help");
    private static final Pattern FEATURE_CAN_WE_GET = Pattern.compile(
            "(?i)can\\s+we\\s+get\\s+([^.!?;]{2,80})");
    private static final Pattern FEATURE_WE_NEED = Pattern.compile(
            "(?i)we\\s+need\\s+(?:an?\\s+)?([^.!?;]{2,80})");

    static {
        CATEGORY_KEYWORDS.put(FeedbackCategory.AUTHENTICATION, List.of(
                "login", "log in", "sign in", "signin", "sign-in", "password", "otp", "authentication",
                "two factor", "2fa", "verification code", "account access", "locked out", "logout", "session",
                "google login", "apple login", "reset password", "register", "signup"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.PAYMENT, List.of(
                "payment", "paid", "card", "credit card", "debit card", "upi", "transaction", "refund", "checkout",
                "billing", "gateway", "invoice", "charged", "money deducted", "debited", "net banking", "wallet"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.PRICING, List.of(
                "price", "pricing", "expensive", "costly", "subscription", "plan", "premium", "free trial",
                "discount", "charges", "affordable", "value for money", "annual plan", "monthly fee"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.PERFORMANCE, List.of(
                "slow", "lag", "laggy", "loading", "takes forever", "freeze", "freezing", "battery", "memory",
                "performance", "speed", "slow down", "hang", "hangs", "takes too long", "high cpu", "heavy"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.UI_UX, List.of(
                "design", "interface", "ui", "ux", "navigation", "layout", "dark mode", "button", "screen",
                "font", "cluttered", "confusing", "hard to find", "look and feel", "accessibility", "theme",
                "search bar", "menu"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.SECURITY, List.of(
                "security", "privacy", "data leak", "leaked", "hack", "hacked", "fraud", "fraudulent",
                "unauthorized", "permission", "scam", "breach", "stolen", "suspicious", "personal data"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.BUG_REPORT, List.of(
                "bug", "crash", "crashes", "crashing", "error", "broken", "not working", "doesn't work",
                "does not work", "failed", "failure", "glitch", "exception", "blank screen", "stuck",
                "unresponsive", "malfunction", "defect"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.CUSTOMER_SUPPORT, List.of(
                "support", "customer care", "customer service", "agent", "response", "ticket", "help desk",
                "no reply", "not responding", "chat support", "call center", "representative"));
        CATEGORY_KEYWORDS.put(FeedbackCategory.FEATURE_REQUEST, List.of(
                "feature", "would like", "wish", "please add", "add support", "request", "missing",
                "need an option", "ability to", "integrate", "export", "dark mode", "widget", "notification"));

        POSITIVE_WORDS.put("love", 2);
        POSITIVE_WORDS.put("loved", 2);
        POSITIVE_WORDS.put("great", 2);
        POSITIVE_WORDS.put("excellent", 3);
        POSITIVE_WORDS.put("amazing", 3);
        POSITIVE_WORDS.put("awesome", 3);
        POSITIVE_WORDS.put("fantastic", 3);
        POSITIVE_WORDS.put("good", 1);
        POSITIVE_WORDS.put("nice", 1);
        POSITIVE_WORDS.put("helpful", 2);
        POSITIVE_WORDS.put("useful", 2);
        POSITIVE_WORDS.put("easy", 1);
        POSITIVE_WORDS.put("smooth", 2);
        POSITIVE_WORDS.put("fast", 1);
        POSITIVE_WORDS.put("reliable", 2);
        POSITIVE_WORDS.put("happy", 2);
        POSITIVE_WORDS.put("satisfied", 2);
        POSITIVE_WORDS.put("recommend", 2);
        POSITIVE_WORDS.put("perfect", 3);
        POSITIVE_WORDS.put("best", 2);
        POSITIVE_WORDS.put("works", 1);
        POSITIVE_WORDS.put("working", 1);
        POSITIVE_WORDS.put("improved", 1);
        POSITIVE_WORDS.put("thanks", 1);
        POSITIVE_WORDS.put("thank", 1);
        POSITIVE_WORDS.put("brilliant", 3);
        POSITIVE_WORDS.put("intuitive", 2);
        POSITIVE_WORDS.put("seamless", 2);

        NEGATIVE_WORDS.put("hate", 3);
        NEGATIVE_WORDS.put("terrible", 3);
        NEGATIVE_WORDS.put("awful", 3);
        NEGATIVE_WORDS.put("horrible", 3);
        NEGATIVE_WORDS.put("worst", 3);
        NEGATIVE_WORDS.put("bad", 1);
        NEGATIVE_WORDS.put("poor", 2);
        NEGATIVE_WORDS.put("slow", 2);
        NEGATIVE_WORDS.put("broken", 3);
        NEGATIVE_WORDS.put("bug", 2);
        NEGATIVE_WORDS.put("crash", 3);
        NEGATIVE_WORDS.put("crashes", 3);
        NEGATIVE_WORDS.put("error", 2);
        NEGATIVE_WORDS.put("problem", 2);
        NEGATIVE_WORDS.put("issue", 1);
        NEGATIVE_WORDS.put("fail", 2);
        NEGATIVE_WORDS.put("failed", 2);
        NEGATIVE_WORDS.put("failure", 2);
        NEGATIVE_WORDS.put("frustrating", 2);
        NEGATIVE_WORDS.put("frustrated", 2);
        NEGATIVE_WORDS.put("annoying", 2);
        NEGATIVE_WORDS.put("angry", 2);
        NEGATIVE_WORDS.put("disappointed", 2);
        NEGATIVE_WORDS.put("disappointing", 2);
        NEGATIVE_WORDS.put("useless", 3);
        NEGATIVE_WORDS.put("waste", 2);
        NEGATIVE_WORDS.put("confusing", 1);
        NEGATIVE_WORDS.put("difficult", 1);
        NEGATIVE_WORDS.put("hard", 1);
        NEGATIVE_WORDS.put("expensive", 2);
        NEGATIVE_WORDS.put("charged", 1);
        NEGATIVE_WORDS.put("refund", 1);
        NEGATIVE_WORDS.put("waiting", 1);
        NEGATIVE_WORDS.put("stuck", 2);
        NEGATIVE_WORDS.put("unable", 2);
        NEGATIVE_WORDS.put("cannot", 2);
        NEGATIVE_WORDS.put("crashing", 3);
        NEGATIVE_WORDS.put("glitch", 2);
        NEGATIVE_WORDS.put("unresponsive", 3);

        EMOTION_WORDS.put(Emotion.ANGER, List.of("angry", "furious", "outraged", "ridiculous", "unacceptable", "hate"));
        EMOTION_WORDS.put(Emotion.FRUSTRATION, List.of("frustrating", "frustrated", "annoying", "irritating",
                "still waiting", "again", "keeps", "useless", "fed up"));
        EMOTION_WORDS.put(Emotion.DISAPPOINTMENT, List.of("disappointed", "disappointing", "sad", "expected more",
                "let down", "poor"));
        EMOTION_WORDS.put(Emotion.CONFUSION, List.of("confusing", "confused", "unclear", "don't understand",
                "doesn't make sense", "how do i"));
        EMOTION_WORDS.put(Emotion.ANXIETY, List.of("worried", "scared", "anxious", "urgent", "asap", "immediately",
                "risk", "unsafe"));
        EMOTION_WORDS.put(Emotion.GRATITUDE, List.of("thank", "thanks", "grateful", "appreciate"));
        EMOTION_WORDS.put(Emotion.JOY, List.of("love", "amazing", "awesome", "fantastic", "perfect", "delighted"));
        EMOTION_WORDS.put(Emotion.SATISFACTION, List.of("satisfied", "good", "happy", "helpful", "reliable", "recommend"));
    }

    public AiAnalysisResult analyze(AiAnalysisInput input) {
        long start = System.currentTimeMillis();
        String text = input.text() == null ? "" : input.text();
        String lower = text.toLowerCase(Locale.ROOT);

        Sentiment sentiment = sentiment(lower, input.rating());
        double sentimentScore = sentimentScore(lower, input.rating());
        List<AiAnalysisInput.FeatureRequestResult> features = extractFeatureRequests(text);
        FeedbackCategory category = category(lower, features, sentiment);
        String primaryKeyword = primaryKeyword(lower, category);
        String topic = topic(category, primaryKeyword, features, lower);
        String subtopic = subtopic(lower, category, primaryKeyword);
        Emotion emotion = emotion(lower, sentiment);
        Severity severity = severity(lower, sentiment, category, input.rating());
        Urgency urgency = urgency(lower, severity, sentiment);
        String bugDescription = bugDescription(text, category, sentiment);
        String summary = summary(text, features, sentiment);

        Map<String, Object> signals = new LinkedHashMap<>();
        signals.put("sentimentScore", round(sentimentScore));
        signals.put("matchedCategory", category.name());
        signals.put("primaryKeyword", primaryKeyword);
        signals.put("featureCandidates", features.stream().map(AiAnalysisInput.FeatureRequestResult::name).toList());
        signals.put("rating", input.rating());

        return new AiAnalysisResult(
                input.feedbackId(), true, AnalysisProvider.RULE_BASELINE, AnalysisMode.RULE_BASED, MODEL_NAME,
                sentiment, category, topic, subtopic, emotion, urgency, severity,
                summary, bugDescription, features,
                round(Math.min(0.9, 0.58 + Math.abs(sentimentScore) * 0.045)),
                toJson(signals), null, System.currentTimeMillis() - start);
    }

    public List<AiAnalysisResult> analyzeBatch(List<AiAnalysisInput> inputs) {
        List<AiAnalysisResult> results = new ArrayList<>();
        for (AiAnalysisInput input : inputs) {
            results.add(analyze(input));
        }
        return results;
    }

    public Sentiment classifySentiment(String text, Integer rating) {
        return sentiment(text == null ? "" : text.toLowerCase(Locale.ROOT), rating);
    }

    private Sentiment sentiment(String lower, Integer rating) {
        double score = sentimentScore(lower, rating);
        if (score >= 1.0) {
            return Sentiment.POSITIVE;
        }
        if (score <= -1.0) {
            return Sentiment.NEGATIVE;
        }
        return Sentiment.NEUTRAL;
    }

    private double sentimentScore(String lower, Integer rating) {
        double score = 0;
        String[] tokens = lower.replaceAll("[^a-z0-9'\\s]", " ").trim().split("\\s+");
        boolean negate = false;
        double multiplier = 1.0;
        for (String token : tokens) {
            if (token.isBlank()) {
                continue;
            }
            if (NEGATORS.contains(token)) {
                negate = true;
                continue;
            }
            if (INTENSIFIERS.contains(token)) {
                multiplier = 1.5;
                continue;
            }
            Integer positive = POSITIVE_WORDS.get(token);
            Integer negative = NEGATIVE_WORDS.get(token);
            if (positive != null) {
                score += positive * multiplier * (negate ? -1 : 1);
            }
            if (negative != null) {
                score -= negative * multiplier * (negate ? -1 : 1);
            }
            negate = false;
            multiplier = 1.0;
        }
        score += phraseScore(lower);
        if (rating != null) {
            if (rating <= 2) {
                score -= 1.5;
            } else if (rating >= 4) {
                score += 1.0;
            }
        }
        return score;
    }

    private double phraseScore(String lower) {
        double score = 0;
        if (lower.contains("not working") || lower.contains("doesn't work") || lower.contains("does not work")) {
            score -= 3;
        }
        if (lower.contains("not worth") || lower.contains("waste of money") || lower.contains("waste of time")) {
            score -= 3;
        }
        if (lower.contains("works great") || lower.contains("works perfectly") || lower.contains("works well")) {
            score += 2.5;
        }
        if (lower.contains("highly recommend") || lower.contains("love this app")) {
            score += 3;
        }
        if (lower.contains("cannot login") || lower.contains("can't login") || lower.contains("unable to login")) {
            score -= 2.5;
        }
        if (lower.contains("charged twice") || lower.contains("double charged") || lower.contains("money deducted")) {
            score -= 2.5;
        }
        if (lower.contains("thank you") || lower.contains("thanks for")) {
            score += 1.5;
        }
        return score;
    }

    private FeedbackCategory category(String lower, List<AiAnalysisInput.FeatureRequestResult> features, Sentiment sentiment) {
        Map<FeedbackCategory, Integer> scores = new EnumMap<>(FeedbackCategory.class);
        CATEGORY_KEYWORDS.forEach((category, keywords) -> {
            int score = 0;
            for (String keyword : keywords) {
                int index = lower.indexOf(keyword);
                while (index >= 0) {
                    score += keyword.contains(" ") ? 2 : 1;
                    index = lower.indexOf(keyword, index + keyword.length());
                }
            }
            scores.put(category, score);
        });
        if (!features.isEmpty()) {
            scores.merge(FeedbackCategory.FEATURE_REQUEST, 2, Integer::sum);
        }
        if (sentiment == Sentiment.POSITIVE) {
            scores.merge(FeedbackCategory.OTHER, 1, Integer::sum);
        }
        List<FeedbackCategory> priorityOrder = List.of(
                FeedbackCategory.SECURITY, FeedbackCategory.PAYMENT, FeedbackCategory.AUTHENTICATION,
                FeedbackCategory.BUG_REPORT, FeedbackCategory.PERFORMANCE, FeedbackCategory.PRICING,
                FeedbackCategory.CUSTOMER_SUPPORT, FeedbackCategory.UI_UX, FeedbackCategory.FEATURE_REQUEST,
                FeedbackCategory.OTHER);
        return scores.entrySet().stream()
                .filter(entry -> entry.getValue() > 0)
                .max(Comparator.<Map.Entry<FeedbackCategory, Integer>>comparingInt(Map.Entry::getValue)
                        .thenComparingInt(entry -> -priorityOrder.indexOf(entry.getKey())))
                .map(Map.Entry::getKey)
                .orElse(FeedbackCategory.OTHER);
    }

    private String primaryKeyword(String lower, FeedbackCategory category) {
        List<String> keywords = CATEGORY_KEYWORDS.getOrDefault(category, List.of());
        return keywords.stream()
                .filter(lower::contains)
                .max(Comparator.comparingInt(String::length))
                .orElse(null);
    }

    private String topic(FeedbackCategory category, String keyword, List<AiAnalysisInput.FeatureRequestResult> features,
                         String lower) {
        if (category == FeedbackCategory.FEATURE_REQUEST && !features.isEmpty()) {
            return "Feature Request: " + features.get(0).name();
        }
        String key = keyword == null ? "" : keyword;
        return switch (category) {
            case AUTHENTICATION -> {
                if (lower.contains("google") && lower.contains("login")) yield features.isEmpty() ? "Google Login Issues" : "Google Login Request";
                if (key.contains("password")) yield "Password Reset Issues";
                if (key.contains("otp") || key.contains("code")) yield "OTP Verification Issues";
                if (key.contains("session") || key.contains("logout")) yield "Session Management";
                yield "Login and Access Issues";
            }
            case PAYMENT -> {
                if (key.contains("refund")) yield "Refund Delays";
                if (key.contains("upi")) yield "UPI Payment Issues";
                if (key.contains("card")) yield "Card Payment Issues";
                if (key.contains("checkout")) yield "Checkout Failures";
                if (key.contains("invoice") || key.contains("billing")) yield "Billing Issues";
                yield "Payment Failures";
            }
            case PRICING -> {
                if (key.contains("free trial")) yield "Free Trial Feedback";
                if (key.contains("subscription") || key.contains("plan")) yield "Subscription Pricing Concerns";
                yield "Pricing Concerns";
            }
            case PERFORMANCE -> {
                if (key.contains("battery")) yield "Battery Drain";
                if (key.contains("memory")) yield "Memory Usage";
                if (key.contains("load") || key.contains("slow")) yield "Slow Loading and Performance";
                yield "App Performance";
            }
            case UI_UX -> {
                if (key.contains("navigation") || key.contains("menu")) yield "Navigation Issues";
                if (key.contains("dark mode")) yield "Dark Mode Feedback";
                if (key.contains("accessibility")) yield "Accessibility Feedback";
                yield "User Interface Feedback";
            }
            case SECURITY -> {
                if (key.contains("fraud") || key.contains("scam")) yield "Fraud and Security Concern";
                if (key.contains("privacy") || key.contains("data")) yield "Privacy Concern";
                if (key.contains("unauthorized") || key.contains("hack")) yield "Unauthorized Access";
                yield "Security Concern";
            }
            case BUG_REPORT -> {
                if (key.contains("crash")) yield "Application Crash";
                if (key.contains("freeze") || key.contains("hang")) yield "Application Freezes";
                if (key.contains("error") || key.contains("exception")) yield "Application Error";
                yield "Bug Report";
            }
            case CUSTOMER_SUPPORT -> {
                if (key.contains("ticket")) yield "Ticket Handling";
                if (key.contains("agent") || key.contains("representative")) yield "Support Agent Experience";
                yield "Customer Support Response";
            }
            case FEATURE_REQUEST -> features.isEmpty() ? "Feature Request" : "Feature Request: " + features.get(0).name();
            default -> "General Feedback";
        };
    }

    private String subtopic(String lower, FeedbackCategory category, String primaryKeyword) {
        List<String> keywords = CATEGORY_KEYWORDS.getOrDefault(category, List.of());
        return keywords.stream()
                .filter(keyword -> !keyword.equals(primaryKeyword) && lower.contains(keyword))
                .max(Comparator.comparingInt(String::length))
                .map(TextUtils::titleCase)
                .orElse(null);
    }

    private Emotion emotion(String lower, Sentiment sentiment) {
        Map<Emotion, Integer> scores = new EnumMap<>(Emotion.class);
        EMOTION_WORDS.forEach((emotion, words) -> {
            int score = 0;
            for (String word : words) {
                if (lower.contains(word)) {
                    score++;
                }
            }
            if (score > 0) {
                scores.put(emotion, score);
            }
        });
        if (scores.isEmpty()) {
            return switch (sentiment) {
                case POSITIVE -> Emotion.SATISFACTION;
                case NEGATIVE -> Emotion.DISAPPOINTMENT;
                default -> Emotion.NEUTRAL;
            };
        }
        return scores.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse(Emotion.NEUTRAL);
    }

    private Severity severity(String lower, Sentiment sentiment, FeedbackCategory category, Integer rating) {
        if (sentiment == Sentiment.POSITIVE) {
            return Severity.LOW;
        }
        Severity base = switch (category) {
            case SECURITY, PAYMENT -> Severity.HIGH;
            case AUTHENTICATION, BUG_REPORT -> Severity.HIGH;
            case PERFORMANCE, CUSTOMER_SUPPORT -> Severity.MEDIUM;
            case PRICING, UI_UX -> Severity.LOW;
            default -> Severity.MEDIUM;
        };
        int rank = base.ordinal();
        if (containsAny(lower, "data loss", "lost my money", "lost money", "fraud", "hacked", "breach",
                "charged twice", "double charged", "cannot access my account", "locked out of my account",
                "outage", "everyone is affected", "security vulnerability")) {
            rank = Severity.CRITICAL.ordinal();
        } else if (containsAny(lower, "crash", "not working", "doesn't work", "does not work", "unable to pay",
                "payment failed", "refund not", "urgent", "asap", "immediately")) {
            rank = Math.max(rank, Severity.HIGH.ordinal());
        }
        if (rating != null) {
            if (rating == 1) {
                rank = Math.min(Severity.CRITICAL.ordinal(), rank + 1);
            } else if (rating >= 4) {
                rank = Math.max(Severity.LOW.ordinal(), rank - 1);
            }
        }
        return Severity.values()[rank];
    }

    private Urgency urgency(String lower, Severity severity, Sentiment sentiment) {
        if (sentiment == Sentiment.POSITIVE) {
            return Urgency.LOW;
        }
        boolean urgentLanguage = containsAny(lower, "urgent", "asap", "immediately", "critical", "blocked", "cannot use");
        if (severity == Severity.CRITICAL) {
            return Urgency.CRITICAL;
        }
        if (severity == Severity.HIGH) {
            return urgentLanguage ? Urgency.CRITICAL : Urgency.HIGH;
        }
        if (severity == Severity.MEDIUM) {
            return urgentLanguage ? Urgency.HIGH : Urgency.MEDIUM;
        }
        return Urgency.LOW;
    }

    private String bugDescription(String text, FeedbackCategory category, Sentiment sentiment) {
        if (category != FeedbackCategory.BUG_REPORT && category != FeedbackCategory.PAYMENT
                && category != FeedbackCategory.AUTHENTICATION && category != FeedbackCategory.PERFORMANCE) {
            return null;
        }
        if (sentiment == Sentiment.POSITIVE) {
            return null;
        }
        List<String> sentences = TextUtils.sentences(text);
        for (String sentence : sentences) {
            String lower = sentence.toLowerCase(Locale.ROOT);
            if (containsAny(lower, "crash", "error", "fail", "broken", "not working", "doesn't work", "freeze",
                    "stuck", "cannot", "unable", "deducted", "charged", "blank")) {
                return TextUtils.truncate(sentence, 300);
            }
        }
        return sentences.isEmpty() ? null : TextUtils.truncate(sentences.get(0), 300);
    }

    private String summary(String text, List<AiAnalysisInput.FeatureRequestResult> features, Sentiment sentiment) {
        String first = TextUtils.firstSentence(text, 240);
        if (first == null || first.isBlank()) {
            return "No summary available.";
        }
        if (!features.isEmpty() && sentiment != Sentiment.POSITIVE) {
            return TextUtils.truncate(first + " Requested feature: " + features.get(0).name() + ".", 300);
        }
        return first;
    }

    private List<AiAnalysisInput.FeatureRequestResult> extractFeatureRequests(String text) {
        Set<String> found = new LinkedHashSet<>();
        List<AiAnalysisInput.FeatureRequestResult> results = new ArrayList<>();
        for (Pattern pattern : List.of(FEATURE_ADD, FEATURE_SUPPORT_FOR, FEATURE_WOULD_LIKE, FEATURE_WISH,
                FEATURE_MISSING, FEATURE_REQUEST_LABEL, FEATURE_ABILITY, FEATURE_WOULD_HELP,
                FEATURE_CAN_WE_GET, FEATURE_WE_NEED)) {
            Matcher matcher = pattern.matcher(text);
            int matchCount = 0;
            while (matcher.find() && matchCount < 2) {
                String candidate = cleanFeatureName(matcher.group(1));
                if (candidate != null) {
                    String key = TextUtils.normalizeFeatureKey(candidate);
                    if (!key.isBlank() && found.add(key)) {
                        results.add(new AiAnalysisInput.FeatureRequestResult(candidate,
                                "Mentioned in customer feedback", 0.7));
                        matchCount++;
                    }
                }
            }
        }
        return results.size() > 3 ? results.subList(0, 3) : results;
    }

    private String cleanFeatureName(String raw) {
        if (raw == null) {
            return null;
        }
        String value = raw.trim()
                .replaceAll("(?i)\\s+(please|asap|urgently|in the app|on the app|for me|thanks|thank you)$", "")
                .replaceAll("(?i)\\s+(so that|because|since|but|and then).*$", "")
                .replaceAll("(?i)\\s+(option|feature|support|button|mode|setting)s?\\s+(?:for|to)\\s+.*$", "")
                .replaceAll("^[\\s,;:\\-]+|[\\s,;:\\-]+$", "")
                .trim();
        value = value.replaceAll("(?i)^(a|an|the|option for|option to|support for|ability to|for)\\s+", "").trim();
        value = value.replaceAll("(?i)^(a|an|the|option for|option to|support for|ability to|for)\\s+", "").trim();
        if (value.length() < 3 || value.length() > 90) {
            return null;
        }
        if (value.matches("(?i)^(it|this|that|something|anything|more|better|help|fix|work)$")) {
            return null;
        }
        return Character.toUpperCase(value.charAt(0)) + value.substring(1);
    }

    private boolean containsAny(String text, String... phrases) {
        for (String phrase : phrases) {
            if (text.contains(phrase)) {
                return true;
            }
        }
        return false;
    }

    private String toJson(Object value) {
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(value);
        } catch (Exception ex) {
            return null;
        }
    }

    private double round(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
