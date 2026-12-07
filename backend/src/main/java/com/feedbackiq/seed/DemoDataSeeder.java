package com.feedbackiq.seed;

import com.feedbackiq.config.AppProperties;
import com.feedbackiq.domain.AnalysisJob;
import com.feedbackiq.domain.Feedback;
import com.feedbackiq.domain.FeedbackSource;
import com.feedbackiq.domain.IngestionJob;
import com.feedbackiq.domain.Product;
import com.feedbackiq.domain.Role;
import com.feedbackiq.domain.User;
import com.feedbackiq.domain.enums.AnalysisJobStatus;
import com.feedbackiq.domain.enums.AnalysisMode;
import com.feedbackiq.domain.enums.AnalysisProvider;
import com.feedbackiq.domain.enums.FeedbackSourceType;
import com.feedbackiq.domain.enums.FeedbackStatus;
import com.feedbackiq.domain.enums.IngestionStatus;
import com.feedbackiq.domain.enums.NotificationType;
import com.feedbackiq.domain.enums.ProductStatus;
import com.feedbackiq.domain.enums.RoleName;
import com.feedbackiq.domain.enums.Severity;
import com.feedbackiq.repository.AnalysisJobRepository;
import com.feedbackiq.repository.FeedbackRepository;
import com.feedbackiq.repository.FeedbackSourceRepository;
import com.feedbackiq.repository.IngestionJobRepository;
import com.feedbackiq.repository.ProductRepository;
import com.feedbackiq.repository.RoleRepository;
import com.feedbackiq.repository.UserRepository;
import com.feedbackiq.service.AnalysisService;
import com.feedbackiq.service.AuditService;
import com.feedbackiq.service.IssueGroupService;
import com.feedbackiq.service.NotificationService;
import com.feedbackiq.util.TextUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Seeds a clearly-labelled synthetic demo workspace so the dashboards, analytics, issue
 * grouping and feature-request views contain real computed values on a fresh install.
 *
 * The demo feedback is explicitly synthetic. It is not presented as real customer data and
 * every record carries a metadata disclaimer. The seeder is disabled with DEMO_SEED=false.
 */
@Component
@ConditionalOnProperty(name = "app.demo.seed", havingValue = "true", matchIfMissing = true)
public class DemoDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);
    private static final String DEMO_PRODUCT_NAME = "Nimbus Notes (Demo)";

    private final AppProperties properties;
    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final FeedbackSourceRepository sourceRepository;
    private final ProductRepository productRepository;
    private final FeedbackRepository feedbackRepository;
    private final IngestionJobRepository ingestionJobRepository;
    private final AnalysisJobRepository analysisJobRepository;
    private final AnalysisService analysisService;
    private final IssueGroupService issueGroupService;
    private final NotificationService notificationService;
    private final AuditService auditService;

    public DemoDataSeeder(AppProperties properties, RoleRepository roleRepository, UserRepository userRepository,
                          PasswordEncoder passwordEncoder, FeedbackSourceRepository sourceRepository,
                          ProductRepository productRepository, FeedbackRepository feedbackRepository,
                          IngestionJobRepository ingestionJobRepository, AnalysisJobRepository analysisJobRepository,
                          AnalysisService analysisService, IssueGroupService issueGroupService,
                          NotificationService notificationService, AuditService auditService) {
        this.properties = properties;
        this.roleRepository = roleRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.sourceRepository = sourceRepository;
        this.productRepository = productRepository;
        this.feedbackRepository = feedbackRepository;
        this.ingestionJobRepository = ingestionJobRepository;
        this.analysisJobRepository = analysisJobRepository;
        this.analysisService = analysisService;
        this.issueGroupService = issueGroupService;
        this.notificationService = notificationService;
        this.auditService = auditService;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Role adminRole = ensureRole(RoleName.ADMIN, "Full system administrator");
        Role managerRole = ensureRole(RoleName.PRODUCT_MANAGER, "Owns products and analyses feedback");

        User admin = ensureUser(properties.getDemo().getAdminEmail(), properties.getDemo().getAdminPassword(),
                "FeedbackIQ Admin", adminRole);
        User demoUser = ensureUser(properties.getDemo().getDemoEmail(), properties.getDemo().getDemoPassword(),
                "Demo Product Manager", managerRole);

        Map<FeedbackSourceType, FeedbackSource> sources = ensureSources();

        Product product = productRepository.findFirstByDemoDataTrueOrderByCreatedAtAsc()
                .orElseGet(() -> createDemoProduct(demoUser));

        long existing = feedbackRepository.countByProductId(product.getId());
        if (existing > 0) {
            log.info("FeedbackIQ demo data already present ({} feedback records for '{}'). Skipping seed.",
                    existing, product.getName());
            logSeedAccounts();
            return;
        }

        Instant now = Instant.now();
        List<Feedback> feedback = new ArrayList<>();
        List<SeedItem> items = demoItems();
        for (int i = 0; i < items.size(); i++) {
            SeedItem item = items.get(i);
            FeedbackSource source = sources.get(item.source());
            Feedback entry = new Feedback();
            entry.setProduct(product);
            entry.setSource(source);
            entry.setAuthorName(item.author());
            entry.setRating(item.rating());
            entry.setLanguage("en");
            String text = TextUtils.normalize(item.text());
            entry.setOriginalText(text);
            entry.setCleanedText(TextUtils.cleanForNlp(text));
            entry.setContentHash(TextUtils.contentHash(String.valueOf(product.getId()), text));
            entry.setSubmittedAt(now.minus(item.daysAgo(), ChronoUnit.DAYS)
                    .minus((i * 7L) % 20, ChronoUnit.HOURS));
            entry.setStatus(FeedbackStatus.PENDING);
            entry.setMetadataJson("{\"seed\":\"synthetic-demo\",\"disclaimer\":"
                    + "\"Synthetic sample feedback for demonstration only. Not real customer data.\"}");
            feedback.add(entry);
        }
        List<Feedback> saved = feedbackRepository.saveAll(feedback);

        analysisService.analyzeForSeed(saved.stream().map(Feedback::getId).toList());
        issueGroupService.rebuild(product.getId());

        seedIngestionJob(product, demoUser, sources.get(FeedbackSourceType.SAMPLE_DATASET), saved.size(), now);
        seedAnalysisJob(product, demoUser, saved.size(), now);
        seedNotifications(admin, demoUser, product, saved.size());
        auditService.logForUser(demoUser, "DEMO_DATA_SEEDED", "Product", product.getId(),
                "Synthetic demo dataset seeded with " + saved.size() + " feedback records");

        log.info("FeedbackIQ seeded synthetic demo workspace '{}' with {} feedback records, analysed with the local baseline.",
                product.getName(), saved.size());
        log.warn("The demo feedback is SYNTHETIC and must not be presented as real customer data.");
        logSeedAccounts();
    }

    private Role ensureRole(RoleName name, String description) {
        return roleRepository.findByName(name)
                .orElseGet(() -> roleRepository.save(new Role(name, description)));
    }

    private User ensureUser(String email, String password, String fullName, Role... roles) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseGet(() -> {
                    User user = new User();
                    user.setFullName(fullName);
                    user.setEmail(email.toLowerCase(Locale.ROOT));
                    user.setPasswordHash(passwordEncoder.encode(password));
                    user.setEnabled(true);
                    Set<Role> assigned = new LinkedHashSet<>(List.of(roles));
                    user.setRoles(assigned);
                    return userRepository.save(user);
                });
    }

    private Map<FeedbackSourceType, FeedbackSource> ensureSources() {
        Map<FeedbackSourceType, FeedbackSource> sources = new EnumMap<>(FeedbackSourceType.class);
        for (FeedbackSourceType type : FeedbackSourceType.values()) {
            FeedbackSource source = sourceRepository.findByType(type).orElseGet(() -> {
                String label = type.name().replace('_', ' ');
                label = label.charAt(0) + label.substring(1).toLowerCase(Locale.ROOT);
                return sourceRepository.save(new FeedbackSource(type, label,
                        "Feedback received through " + label + "."));
            });
            sources.put(type, source);
        }
        return sources;
    }

    private Product createDemoProduct(User owner) {
        Product product = new Product();
        product.setName(DEMO_PRODUCT_NAME);
        product.setDescription("Synthetic demonstration workspace. All feedback in this product is generated "
                + "sample data used to exercise the analytics, AI baseline, issue grouping and feature request views. "
                + "It is not real customer feedback.");
        product.setCategory("Productivity");
        product.setIndustry("SaaS");
        product.setStatus(ProductStatus.ACTIVE);
        product.setPublicKey(UUID.randomUUID().toString());
        product.setAutoAnalyze(false);
        product.setWebFormEnabled(true);
        product.setDemoData(true);
        product.setOwner(owner);
        return productRepository.save(product);
    }

    private void seedIngestionJob(Product product, User user, FeedbackSource source, int count, Instant now) {
        IngestionJob job = new IngestionJob();
        job.setProduct(product);
        job.setSourceType(FeedbackSourceType.SAMPLE_DATASET);
        job.setFileName("synthetic_demo_feedback.csv");
        job.setStatus(IngestionStatus.COMPLETED);
        job.setTotalRecords(count + 2);
        job.setSuccessCount(count);
        job.setDuplicateCount(2);
        job.setFailureCount(0);
        job.setReportJson("[]");
        job.setMessage(count + " synthetic demo records imported, 2 duplicates skipped, 0 invalid records");
        job.setCreatedBy(user);
        job.setStartedAt(now.minus(30, ChronoUnit.MINUTES));
        job.setCompletedAt(now.minus(29, ChronoUnit.MINUTES));
        ingestionJobRepository.save(job);
        log.debug("Seeded ingestion job using source {}", source.getName());
    }

    private void seedAnalysisJob(Product product, User user, int count, Instant now) {
        Feedback sample = feedbackRepository
                .findByProductIdOrderBySubmittedAtDesc(product.getId(), PageRequest.of(0, 1))
                .stream().findFirst().orElse(null);
        AnalysisProvider provider = sample != null && sample.getAnalysisProvider() != null
                ? sample.getAnalysisProvider() : AnalysisProvider.RULE_BASELINE;
        AnalysisMode mode = sample != null && sample.getAnalysisMode() != null
                ? sample.getAnalysisMode() : AnalysisMode.RULE_BASED;
        AnalysisJob job = new AnalysisJob();
        job.setProduct(product);
        job.setProvider(provider);
        job.setMode(mode);
        job.setStatus(AnalysisJobStatus.COMPLETED);
        job.setScope("ALL");
        job.setBatchSize(8);
        job.setTotalItems(count);
        job.setProcessedItems(count);
        job.setFailedItems(0);
        job.setCreatedBy(user);
        job.setStartedAt(now.minus(28, ChronoUnit.MINUTES));
        job.setCompletedAt(now.minus(26, ChronoUnit.MINUTES));
        analysisJobRepository.save(job);
    }

    private void seedNotifications(User admin, User demoUser, Product product, int count) {
        notificationService.notifyUser(demoUser, product, NotificationType.INFO,
                "Demo workspace ready",
                count + " synthetic feedback records were analysed so every dashboard has real computed values.",
                Severity.LOW, "/dashboard");
        notificationService.notifyUser(admin, product, NotificationType.INFO,
                "Demo dataset seeded",
                "A clearly-labelled synthetic demo product is available for administrator review.",
                Severity.LOW, "/admin");
    }

    private void logSeedAccounts() {
        log.info("Demo accounts: admin={} (password from ADMIN_PASSWORD), product manager={} (password from DEMO_USER_PASSWORD)",
                properties.getDemo().getAdminEmail(), properties.getDemo().getDemoEmail());
    }

    private record SeedItem(String text, FeedbackSourceType source, Integer rating, int daysAgo, String author) {
    }

    private List<SeedItem> demoItems() {
        return List.of(
                new SeedItem("I cannot log in with my Google account after the latest update. It shows a blank screen and returns me to the login page.", FeedbackSourceType.WEB_FORM, 1, 1, "Aarav S."),
                new SeedItem("Password reset email never arrives. I have tried three times and I am locked out of my account.", FeedbackSourceType.WEB_FORM, 1, 1, "Meera K."),
                new SeedItem("The OTP verification code is always marked invalid even though I enter it immediately.", FeedbackSourceType.PLAY_STORE, 1, 2, "Rohit V."),
                new SeedItem("Two-factor authentication setup fails when I scan the QR code with my authenticator app.", FeedbackSourceType.WEB_FORM, 1, 6, "Priya N."),
                new SeedItem("My payment was deducted twice but the order still shows pending. Please refund the extra charge urgently.", FeedbackSourceType.PLAY_STORE, 1, 1, "Kabir D."),
                new SeedItem("UPI payment failed three times today and money was deducted from my bank account.", FeedbackSourceType.PLAY_STORE, 1, 1, "Ananya R."),
                new SeedItem("Checkout fails with a server error whenever I apply a coupon code.", FeedbackSourceType.WEB_FORM, 2, 2, "Vikram T."),
                new SeedItem("Refund for the cancelled subscription has not arrived after 12 days.", FeedbackSourceType.SURVEY, 2, 8, "Neha P."),
                new SeedItem("I was charged for the annual plan even though I selected monthly billing.", FeedbackSourceType.CSV_UPLOAD, 1, 2, "Arjun M."),
                new SeedItem("The subscription price is too expensive for a small team. Please add a cheaper annual plan.", FeedbackSourceType.SURVEY, 3, 10, "Sara L."),
                new SeedItem("The free trial is too short. I would like a 30-day trial to evaluate the product properly.", FeedbackSourceType.WEB_FORM, 3, 12, "Dev C."),
                new SeedItem("The pricing page is confusing because add-ons are not included in the plan comparison.", FeedbackSourceType.MANUAL, 3, 20, "Ishaan B."),
                new SeedItem("The dashboard is extremely slow and takes forever to load when I have more than 500 feedback items.", FeedbackSourceType.PLAY_STORE, 2, 2, "Riya G."),
                new SeedItem("The app freezes and crashes when I scroll through the feedback explorer quickly.", FeedbackSourceType.PLAY_STORE, 1, 3, "Nikhil A."),
                new SeedItem("Battery drain is terrible on Android after the latest update.", FeedbackSourceType.PLAY_STORE, 2, 4, "Tara J."),
                new SeedItem("Reports take too long to generate and sometimes time out.", FeedbackSourceType.WEB_FORM, 2, 9, "Manav S."),
                new SeedItem("The new navigation is confusing and I cannot find the export button anymore.", FeedbackSourceType.WEB_FORM, 2, 5, "Zoya H."),
                new SeedItem("Please add a dark mode option for the dashboard.", FeedbackSourceType.MANUAL, 3, 3, "Aditya K."),
                new SeedItem("The font size is too small on the reports screen and it is hard to read. Accessibility needs work.", FeedbackSourceType.SURVEY, 3, 7, "Fatima Q."),
                new SeedItem("The layout on mobile is cluttered and some buttons overlap.", FeedbackSourceType.PLAY_STORE, 2, 11, "Karan W."),
                new SeedItem("I received a suspicious email asking for my password. Is this a phishing attempt from your team?", FeedbackSourceType.SOCIAL_MEDIA, 2, 6, "Lakshmi V."),
                new SeedItem("Our team account shows feedback from another workspace. This looks like a serious privacy and security issue.", FeedbackSourceType.WEB_FORM, 1, 1, "Omar F."),
                new SeedItem("Customer support has not replied to my ticket for five days. This is very frustrating.", FeedbackSourceType.SOCIAL_MEDIA, 1, 7, "Pooja D."),
                new SeedItem("The chat support agent was helpful and resolved my issue quickly.", FeedbackSourceType.WEB_FORM, 4, 13, "Rahul N."),
                new SeedItem("Exporting to CSV produces an empty file every time I click download.", FeedbackSourceType.WEB_FORM, 2, 3, "Simran B."),
                new SeedItem("Notifications are not working on iOS. I only see them when I open the app.", FeedbackSourceType.PLAY_STORE, 2, 5, "Yash T."),
                new SeedItem("The search bar ignores filters and returns unrelated feedback.", FeedbackSourceType.WEB_FORM, 2, 14, "Aisha M."),
                new SeedItem("Please add Slack integration so we can forward critical issues to our engineering channel.", FeedbackSourceType.MANUAL, 3, 2, "Varun P."),
                new SeedItem("I would like an option to export analytics reports to PDF.", FeedbackSourceType.WEB_FORM, 3, 4, "Naina S."),
                new SeedItem("Need the ability to tag feedback by customer segment and plan.", FeedbackSourceType.MANUAL, 3, 6, "Rohan C."),
                new SeedItem("Add support for SSO and SAML login for enterprise customers.", FeedbackSourceType.SURVEY, 3, 15, "Elena R."),
                new SeedItem("I wish there was an option to schedule weekly email reports.", FeedbackSourceType.WEB_FORM, 3, 18, "Gaurav L."),
                new SeedItem("Missing an option to merge duplicate feedback into a single issue.", FeedbackSourceType.MANUAL, 3, 9, "Divya K."),
                new SeedItem("Would like a public roadmap widget that customers can upvote.", FeedbackSourceType.SOCIAL_MEDIA, 3, 22, "Sameer J."),
                new SeedItem("Please add support for importing feedback from Intercom.", FeedbackSourceType.REST_API, 3, 25, "Hannah W."),
                new SeedItem("Love the new sentiment dashboard. It is intuitive and fast.", FeedbackSourceType.WEB_FORM, 5, 2, "Anil G."),
                new SeedItem("Great product. I highly recommend it to other product teams.", FeedbackSourceType.SURVEY, 5, 4, "Maya T."),
                new SeedItem("The CSV import worked well and saved us hours of manual work.", FeedbackSourceType.CSV_UPLOAD, 5, 6, "Rakesh V."),
                new SeedItem("Thank you for the quick fix. The app works perfectly now.", FeedbackSourceType.WEB_FORM, 5, 8, "Chitra N."),
                new SeedItem("The AI summaries are useful and surprisingly accurate.", FeedbackSourceType.MANUAL, 4, 10, "Imran A."),
                new SeedItem("Setup was easy and the onboarding guide was clear.", FeedbackSourceType.REST_API, 4, 16, "Sneha P."),
                new SeedItem("I like the new issue tracking view. It makes prioritisation much easier.", FeedbackSourceType.WEB_FORM, 4, 19, "Ajay R."),
                new SeedItem("How do I change the owner of a product workspace?", FeedbackSourceType.MANUAL, 3, 5, "Kavya S."),
                new SeedItem("Can you clarify the difference between category and topic in the analytics reports?", FeedbackSourceType.WEB_FORM, 3, 12, "Mohit D."),
                new SeedItem("The dashboard is okay but the colour contrast could be improved.", FeedbackSourceType.SURVEY, 3, 17, "Ira B."),
                new SeedItem("Is there a limit on how many feedback items I can import per month?", FeedbackSourceType.MANUAL, 3, 21, "Sahil M."),
                new SeedItem("The product is fine, but I expected more integrations at this price.", FeedbackSourceType.CSV_UPLOAD, 3, 23, "Nisha L."),
                new SeedItem("Logging in with email works, but the session expires too quickly.", FeedbackSourceType.REST_API, 2, 3, "Dhruv K."),
                new SeedItem("The mobile app crashes on the feedback detail screen for long comments.", FeedbackSourceType.PLAY_STORE, 2, 2, "Alka V."),
                new SeedItem("Payments are still failing for UPI users. This is blocking our team.", FeedbackSourceType.WEB_FORM, 1, 1, "Neel S."),
                new SeedItem("Please prioritise the login bug; our whole team is locked out today.", FeedbackSourceType.SOCIAL_MEDIA, 1, 1, "Ritika C."),
                new SeedItem("Support resolved my billing issue after I escalated it. Thank you.", FeedbackSourceType.WEB_FORM, 4, 9, "Faisal H."),
                new SeedItem("Dark mode would really help during late-night triage sessions.", FeedbackSourceType.MANUAL, 3, 4, "Tanvi R."),
                new SeedItem("We need an audit log export for compliance reporting.", FeedbackSourceType.REST_API, 3, 26, "George P."),
                new SeedItem("The API returns a 500 error when I submit feedback with a rating.", FeedbackSourceType.REST_API, 2, 7, "Meghna I."),
                new SeedItem("Can we get webhook notifications for critical issues?", FeedbackSourceType.MANUAL, 3, 28, "Vivek A.")
        );
    }
}
