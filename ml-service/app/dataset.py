"""Synthetic labelled feedback dataset.

Every row in this dataset was written by the project authors to exercise the
baseline scikit-learn pipeline. It is SYNTHETIC: it is not scraped from real
customers and must not be presented as real-world training data. The dataset is
small on purpose so the whole service stays reproducible offline.

Columns:
    text      - the feedback sentence
    sentiment - POSITIVE | NEUTRAL | NEGATIVE
    category  - one of the FeedbackIQ feedback categories

The label distribution is intentionally balanced so the macro metrics reported
by the service are meaningful for this synthetic sample.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Example:
    text: str
    sentiment: str
    category: str


# ---------------------------------------------------------------------------
# POSITIVE examples
# ---------------------------------------------------------------------------
POSITIVE = [
    ("Love the new dashboard, it is intuitive and fast.", "UI_UX"),
    ("The AI summaries are genuinely useful and saved me hours.", "FEATURE_REQUEST"),
    ("Customer support replied quickly and solved my problem.", "CUSTOMER_SUPPORT"),
    ("The CSV import worked perfectly and saved us a lot of manual work.", "FEATURE_REQUEST"),
    ("Thank you for the quick fix, the app works perfectly now.", "BUG_REPORT"),
    ("Setup was easy and the onboarding guide was very clear.", "UI_UX"),
    ("I really like the issue tracking view, prioritisation is much easier.", "UI_UX"),
    ("The product is reliable and I highly recommend it to other teams.", "OTHER"),
    ("Great experience overall, the checkout flow is smooth.", "PAYMENT"),
    ("The new navigation is clean and everything is easy to find.", "UI_UX"),
    ("Reports generate quickly and the charts are clear.", "PERFORMANCE"),
    ("The export to CSV feature works exactly as expected.", "FEATURE_REQUEST"),
    ("I appreciate the fast response from the support team.", "CUSTOMER_SUPPORT"),
    ("The dark mode looks great and is easy on the eyes.", "UI_UX"),
    ("Login with Google works seamlessly now.", "AUTHENTICATION"),
    ("The pricing page is clear and the plans are fair.", "PRICING"),
    ("The mobile app is responsive and does not crash anymore.", "BUG_REPORT"),
    ("Fantastic update, the feedback explorer is much faster.", "PERFORMANCE"),
    ("The API documentation is clear and easy to follow.", "OTHER"),
    ("Excellent product, the analytics are accurate and helpful.", "OTHER"),
    ("The search filters work well and return relevant results.", "UI_UX"),
    ("Payment went through instantly and the receipt arrived by email.", "PAYMENT"),
    ("The two-factor authentication setup was quick and painless.", "SECURITY"),
    ("The weekly digest email is a great addition.", "FEATURE_REQUEST"),
    ("The team is responsive and clearly cares about customers.", "CUSTOMER_SUPPORT"),
    ("Everything loads fast and the interface feels polished.", "PERFORMANCE"),
    ("I had a billing question and it was resolved the same day.", "CUSTOMER_SUPPORT"),
    ("The onboarding checklist made it easy to get started.", "UI_UX"),
    ("The duplicate detection feature is surprisingly accurate.", "FEATURE_REQUEST"),
    ("The refund was processed quickly, thank you.", "PAYMENT"),
    ("The new filters are exactly what our team needed.", "FEATURE_REQUEST"),
    ("The product handles large imports without any issues.", "PERFORMANCE"),
    ("The dashboard is visually appealing and well organised.", "UI_UX"),
    ("The notifications work reliably on both Android and iOS.", "BUG_REPORT"),
    ("The audit log is clear and useful for compliance.", "SECURITY"),
    ("I love how easy it is to compare sentiment over time.", "FEATURE_REQUEST"),
    ("The password reset flow is now smooth and fast.", "AUTHENTICATION"),
    ("Your support agent was patient and very helpful.", "CUSTOMER_SUPPORT"),
    ("The issue priority score matches what our team expected.", "OTHER"),
    ("The export to PDF feature is a huge time saver.", "FEATURE_REQUEST"),
    ("The app starts quickly and feels lightweight.", "PERFORMANCE"),
    ("The Slack integration works flawlessly.", "FEATURE_REQUEST"),
    ("The product is worth the price for a growing team.", "PRICING"),
    ("The new release fixed the crashes on older phones.", "BUG_REPORT"),
    ("The UI is accessible and the fonts are easy to read.", "UI_UX"),
]

# ---------------------------------------------------------------------------
# NEGATIVE examples
# ---------------------------------------------------------------------------
NEGATIVE = [
    ("I cannot log in with my Google account, it shows a blank screen.", "AUTHENTICATION"),
    ("The password reset email never arrives and I am locked out.", "AUTHENTICATION"),
    ("My payment was charged twice and the order is still pending.", "PAYMENT"),
    ("UPI payments keep failing and money is deducted anyway.", "PAYMENT"),
    ("Checkout crashes with a server error when I apply a coupon.", "BUG_REPORT"),
    ("The refund has not arrived after twelve days.", "PAYMENT"),
    ("The dashboard is extremely slow with more than 500 items.", "PERFORMANCE"),
    ("The app freezes and crashes when I scroll quickly.", "BUG_REPORT"),
    ("Battery drain is terrible on Android after the update.", "PERFORMANCE"),
    ("Customer support has not replied to my ticket for five days.", "CUSTOMER_SUPPORT"),
    ("Exporting to CSV produces an empty file every time.", "BUG_REPORT"),
    ("Notifications are not working on iOS at all.", "BUG_REPORT"),
    ("The search bar ignores filters and returns unrelated results.", "BUG_REPORT"),
    ("The subscription price is far too expensive for a small team.", "PRICING"),
    ("I was charged for an annual plan I did not select.", "PAYMENT"),
    ("The OTP verification code is always marked invalid.", "AUTHENTICATION"),
    ("Two-factor authentication setup fails when I scan the QR code.", "AUTHENTICATION"),
    ("Our team account shows feedback from another workspace, this is a privacy issue.", "SECURITY"),
    ("I received a suspicious email asking for my password.", "SECURITY"),
    ("Reports time out and I lose all my progress.", "PERFORMANCE"),
    ("The navigation is confusing and the export button disappeared.", "UI_UX"),
    ("The layout on mobile is cluttered and buttons overlap.", "UI_UX"),
    ("The session expires too quickly and I have to log in repeatedly.", "AUTHENTICATION"),
    ("The API returns a 500 error when I submit a rating.", "BUG_REPORT"),
    ("The app drains memory and eventually crashes.", "PERFORMANCE"),
    ("The new update broke the feedback detail screen for long comments.", "BUG_REPORT"),
    ("Sync fails silently and my feedback is lost.", "BUG_REPORT"),
    ("The pricing page hides add-ons and the total is misleading.", "PRICING"),
    ("Refunds are ignored and no one answers my emails.", "CUSTOMER_SUPPORT"),
    ("The login page keeps returning me to the start.", "AUTHENTICATION"),
    ("The dashboard takes forever to load in the morning.", "PERFORMANCE"),
    ("The merge feature duplicated all of my records.", "BUG_REPORT"),
    ("Dark mode flashes white screens and hurts my eyes.", "UI_UX"),
    ("The billing invoice shows the wrong currency.", "PAYMENT"),
    ("I cannot export my data and there is no backup.", "SECURITY"),
    ("The support chat disconnected three times in a row.", "CUSTOMER_SUPPORT"),
    ("The app crashes when I upload an Excel file.", "BUG_REPORT"),
    ("The filter resets every time I change the date range.", "UI_UX"),
    ("The free plan limit is too restrictive and blocks my work.", "PRICING"),
    ("The webhook never fires for critical issues.", "BUG_REPORT"),
    ("The page is unresponsive when I open more than ten tabs.", "PERFORMANCE"),
    ("I was logged out and could not recover my account.", "AUTHENTICATION"),
    ("The report totals do not match the dashboard numbers.", "OTHER"),
    ("The app shows an error after every single action.", "BUG_REPORT"),
    ("The password rules are not explained and block valid passwords.", "AUTHENTICATION"),
]

# ---------------------------------------------------------------------------
# NEUTRAL examples
# ---------------------------------------------------------------------------
NEUTRAL = [
    ("How do I change the owner of a product workspace?", "OTHER"),
    ("Can you clarify the difference between category and topic?", "OTHER"),
    ("Is there a limit on how many feedback items I can import per month?", "OTHER"),
    ("Please add a dark mode option for the dashboard.", "FEATURE_REQUEST"),
    ("I would like an option to export analytics reports to PDF.", "FEATURE_REQUEST"),
    ("It would help to tag feedback by customer segment.", "FEATURE_REQUEST"),
    ("Please add support for SSO and SAML login.", "FEATURE_REQUEST"),
    ("I wish there was a way to schedule weekly reports.", "FEATURE_REQUEST"),
    ("Missing an option to merge duplicate feedback into one issue.", "FEATURE_REQUEST"),
    ("Would like a public roadmap widget that customers can upvote.", "FEATURE_REQUEST"),
    ("Please add an integration to import feedback from Intercom.", "FEATURE_REQUEST"),
    ("Need the ability to assign issues to team members.", "FEATURE_REQUEST"),
    ("Can we get webhooks for critical issues?", "FEATURE_REQUEST"),
    ("The dashboard is okay but the colour contrast could be better.", "UI_UX"),
    ("The product is fine, though I expected more integrations.", "OTHER"),
    ("The report is accurate but the filters take a moment to apply.", "OTHER"),
    ("The trial lasted seven days and then the account paused.", "PRICING"),
    ("The onboarding email arrived one day after sign up.", "OTHER"),
    ("The new layout changed where the settings menu lives.", "UI_UX"),
    ("I used the CSV import for around two hundred rows.", "OTHER"),
    ("The plan includes three seats and additional seats cost extra.", "PRICING"),
    ("The API returns JSON and requires a bearer token.", "OTHER"),
    ("The mobile app needs Android 8 or newer.", "OTHER"),
    ("The dashboard can be filtered by date and product.", "OTHER"),
    ("The current theme is light only.", "UI_UX"),
    ("The issue list sorts by priority score by default.", "OTHER"),
    ("The export contains all rows and the selected columns.", "OTHER"),
    ("The sentiment chart updates once per day.", "OTHER"),
    ("The workspace supports one owner and multiple members.", "OTHER"),
    ("The free plan is limited to one product.", "PRICING"),
    ("The documentation mentions a rate limit of sixty requests per minute.", "OTHER"),
    ("The upload accepts CSV and Excel files up to ten megabytes.", "OTHER"),
    ("The feedback detail page shows the analysis history.", "OTHER"),
    ("The admin panel lists users and audit events.", "OTHER"),
    ("The notification bell shows unread counts.", "OTHER"),
    ("The account settings allow changing the display name.", "OTHER"),
    ("The issue status can be open, in progress or resolved.", "OTHER"),
    ("The product page shows the public form key.", "OTHER"),
    ("The ML page explains that the model uses synthetic data.", "OTHER"),
    ("The assistant answers from stored analytics values.", "OTHER"),
    ("The import history lists completed and failed jobs.", "OTHER"),
    ("The data sources page lists ten ingestion sources.", "OTHER"),
    ("The trend chart supports daily and weekly granularity.", "OTHER"),
    ("The anomaly page flags spikes in negative feedback.", "OTHER"),
    ("The feature requests page shows a weighted priority score.", "OTHER"),
]


def all_examples() -> list[Example]:
    examples: list[Example] = []
    for text, category in POSITIVE:
        examples.append(Example(text, "POSITIVE", category))
    for text, category in NEGATIVE:
        examples.append(Example(text, "NEGATIVE", category))
    for text, category in NEUTRAL:
        examples.append(Example(text, "NEUTRAL", category))
    return examples
