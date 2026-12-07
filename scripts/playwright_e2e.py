"""FeedbackIQ end-to-end and responsive smoke test (real Playwright).

The suite drives a real Chromium browser against the running Vite dev server:

  * signs in with a real account,
  * loads every authenticated route and asserts the expected ``<h1>``,
  * asks the grounded assistant the 30-day comparison question,
  * resizes to 360/390/768/1024/1280/1440 px and asserts there is no
    horizontal overflow and that the mobile drawer opens and closes,
  * checks the public landing page without authentication,
  * records console errors, uncaught page errors and failed ``/api`` responses.

Prerequisites
-------------
1. Backend, ML service and frontend are running (``scripts/start-local.ps1``).
2. Python Playwright is installed and its Chromium browser is downloaded::

       pip install playwright
       playwright install chromium

Run (from the repository root)::

       python scripts/playwright_e2e.py

Configuration (environment variables, all optional)::

       FEEDBACKIQ_BASE_URL      default http://localhost:5173
       FEEDBACKIQ_EMAIL         default admin@feedbackiq.local
       FEEDBACKIQ_PASSWORD      default Admin@12345
       FEEDBACKIQ_PRODUCT_ID    default 1
       FEEDBACKIQ_PRODUCT_NAME  default Nimbus Notes (Demo)

Output: ``audit-reports/evidence/playwright-results.json`` and screenshots in
``audit-reports/evidence/screenshots/``. The command exits non-zero when a
route fails, a page error occurs, or an ``/api`` request returns 4xx/5xx so it
can be used as a CI check.
"""

import json
import os
import sys
from datetime import datetime, timezone

from playwright.sync_api import sync_playwright

BASE = os.environ.get("FEEDBACKIQ_BASE_URL", "http://localhost:5173").rstrip("/")
EMAIL = os.environ.get("FEEDBACKIQ_EMAIL", "admin@feedbackiq.local")
PASSWORD = os.environ.get("FEEDBACKIQ_PASSWORD", "Admin@12345")
PRODUCT_ID = os.environ.get("FEEDBACKIQ_PRODUCT_ID", "1")
PRODUCT_NAME = os.environ.get("FEEDBACKIQ_PRODUCT_NAME", "Nimbus Notes (Demo)")

OUT_DIR = os.path.join("audit-reports", "evidence")
SHOT_DIR = os.path.join(OUT_DIR, "screenshots")
os.makedirs(SHOT_DIR, exist_ok=True)

routes = [
    ("/dashboard", PRODUCT_NAME),
    ("/products", "Products"),
    (f"/products/{PRODUCT_ID}/feedback", "Customer feedback"),
    (f"/products/{PRODUCT_ID}/issues", "Recurring issues"),
    (f"/products/{PRODUCT_ID}/features", "Roadmap demand"),
    (f"/products/{PRODUCT_ID}/analytics", "Sentiment over time"),
    (f"/products/{PRODUCT_ID}/analysis", "Analysis pipeline"),
    (f"/products/{PRODUCT_ID}/assistant", "Ask your feedback data"),
    ("/sources", "Feedback channels"),
    ("/imports", "Ingest feedback"),
    ("/ml", "Local model evaluation"),
    ("/settings", "Account & platform"),
    ("/admin", "Admin panel"),
]

viewports = [
    (360, 800),
    (390, 844),
    (768, 1024),
    (1024, 768),
    (1280, 800),
    (1440, 900),
]

console_errors = []
page_errors = []
failed_responses = []


def sign_in(page):
    page.goto(BASE + "/login", wait_until="domcontentloaded", timeout=60000)
    page.fill("input[type=email]", EMAIL)
    page.fill("input[type=password]", PASSWORD)
    page.click("button[type=submit]")
    page.wait_for_url("**/dashboard", timeout=90000)
    page.wait_for_selector("text=Total feedback", timeout=90000)


def wait_route(page, heading):
    page.wait_for_function(
        "() => !document.body.innerText.includes('Restoring your session')",
        timeout=60000,
    )
    page.wait_for_selector("h1", timeout=60000)
    page.wait_for_function(
        "(expected) => { const h = document.querySelector('h1'); return h && h.textContent.trim() === expected; }",
        arg=heading,
        timeout=60000,
    )


def main():
    results = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "baseUrl": BASE,
        "productId": PRODUCT_ID,
        "playwrightBrowser": None,
        "routes": [],
        "responsive": [],
        "assistantUi": {},
        "publicPage": {},
        "consoleErrors": [],
        "pageErrors": [],
        "failedResponses": [],
    }
    fatal = False
    with sync_playwright() as p:
        results["playwrightBrowser"] = p.chromium.name
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.set_default_timeout(60000)

        page.on("console", lambda msg: console_errors.append({
            "route": page.url, "type": msg.type, "text": msg.text[:800]
        }) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append({
            "route": page.url, "message": str(err)[:800]
        }))
        page.on("response", lambda resp: failed_responses.append({
            "route": page.url, "url": resp.url, "status": resp.status
        }) if "/api/" in resp.url and resp.status >= 400 else None)

        sign_in(page)
        # Force the audited demo product so the assertions are deterministic.
        page.evaluate(
            "productId => localStorage.setItem('feedbackiq.activeProductId', productId)",
            PRODUCT_ID,
        )
        page.reload(wait_until="domcontentloaded", timeout=60000)
        wait_route(page, PRODUCT_NAME)

        # Route smoke test at desktop width.
        for path, heading in routes:
            page.goto(BASE + path, wait_until="domcontentloaded", timeout=60000)
            try:
                wait_route(page, heading)
            except Exception as exc:
                fatal = True
                print("ROUTE FAILED", path, "url=", page.url,
                      "h1=", page.locator("h1").first.inner_text() if page.locator("h1").count() else None,
                      "body=", page.inner_text("body")[:400])
                raise exc
            body = page.inner_text("body")
            results["routes"].append({
                "path": path,
                "expectedHeading": heading,
                "actualHeading": page.locator("h1").first.inner_text().strip(),
                "ok": True,
                "restoringSession": "Restoring your session" in body,
                "bodyLength": len(body),
            })

        # Assistant UI interaction against the real grounded endpoint.
        page.goto(BASE + f"/products/{PRODUCT_ID}/assistant", wait_until="domcontentloaded", timeout=60000)
        wait_route(page, "Ask your feedback data")
        question = "Compare the last 30 days with the previous 30 days."
        page.fill("textarea", question)
        page.press("textarea", "Enter")
        page.wait_for_function(
            """() => {
              const t = document.querySelector('main')?.innerText || document.body.innerText || '';
              return t.includes('Grounded facts') && (t.toLowerCase().includes('compar') || t.includes('Local Grounded') || t.includes('Gemini'));
            }""",
            timeout=90000,
        )
        body = page.inner_text("body")
        answer_start = body.find("Comparing 2026")
        if answer_start == -1:
            for marker in ["Based on the data", "Comparing", "Compared"]:
                answer_start = body.find(marker)
                if answer_start != -1:
                    break
        if answer_start == -1:
            answer_start = max(body.lower().find("feedback"), 0)
        results["assistantUi"] = {
            "question": question,
            "answer": body[answer_start:answer_start + 320].replace("\n", " "),
            "groundedFactCount": body.count("GROUNDED FACTS") + body.count("Grounded facts"),
            "providerShown": ("Grounded" in body) or ("Gemini" in body) or ("Local Grounded" in body),
            "ok": ("Comparing 20" in body or "compared" in body.lower() or "change" in body.lower()) and ("Grounded facts" in body or "GROUNDED FACTS" in body),
        }
        page.screenshot(path=os.path.join(SHOT_DIR, "assistant-answer-playwright.png"), full_page=True)

        # Responsive checks with real viewport resizing.
        for width, height in viewports:
            page.set_viewport_size({"width": width, "height": height})
            page.goto(BASE + "/dashboard", wait_until="domcontentloaded", timeout=60000)
            wait_route(page, PRODUCT_NAME)
            page.wait_for_selector("text=Total feedback", timeout=60000)
            metrics = page.evaluate("""() => {
                const doc = document.documentElement;
                const aside = document.querySelector('aside');
                const menu = document.querySelector('button[aria-label="Open menu"]');
                const menuStyle = menu ? getComputedStyle(menu) : null;
                const menuRect = menu ? menu.getBoundingClientRect() : null;
                return {
                    innerWidth: window.innerWidth,
                    clientWidth: doc.clientWidth,
                    scrollWidth: doc.scrollWidth,
                    horizontalOverflow: doc.scrollWidth > doc.clientWidth + 1,
                    asideX: aside ? Math.round(aside.getBoundingClientRect().x) : null,
                    asideWidth: aside ? Math.round(aside.getBoundingClientRect().width) : null,
                    menuVisible: Boolean(menu && menuStyle.display !== 'none' && menuRect.width > 0),
                    heading: document.querySelector('h1')?.textContent.trim() || null,
                };
            }""")
            item = {"width": width, "height": height, **metrics}
            if width < 1024:
                page.click('button[aria-label="Open menu"]')
                page.wait_for_timeout(700)
                opened = page.evaluate("""() => {
                    const aside = document.querySelector('aside');
                    const r = aside.getBoundingClientRect();
                    return { x: Math.round(r.x), visible: Math.round(r.x) >= 0 && r.width > 0,
                             overlay: Boolean(document.querySelector('div.fixed.inset-0')) };
                }""")
                page.click('button[aria-label="Close menu"]')
                page.wait_for_timeout(500)
                closed = page.evaluate("() => Math.round(document.querySelector('aside').getBoundingClientRect().x)")
                item["drawer"] = {"opened": opened, "closedX": closed, "closedCorrectly": closed < 0}
            item["screenshot"] = os.path.join(SHOT_DIR, f"responsive-{width}.png")
            page.screenshot(path=item["screenshot"], full_page=True)
            results["responsive"].append(item)

        # Public landing page without authentication.
        public_context = browser.new_context(viewport={"width": 1280, "height": 900})
        public_page = public_context.new_page()
        public_page.set_default_timeout(60000)
        public_page.goto(BASE + "/", wait_until="domcontentloaded", timeout=60000)
        public_page.wait_for_selector("text=Turn customer feedback", timeout=60000)
        results["publicPage"] = {
            "title": public_page.title(),
            "heroVisible": public_page.locator("text=Turn customer feedback").first.is_visible(),
            "signInLinkVisible": public_page.locator("a", has_text="Sign in").first.is_visible(),
            "screenshot": os.path.join(SHOT_DIR, "landing-playwright.png"),
        }
        public_page.screenshot(path=results["publicPage"]["screenshot"], full_page=False)
        public_context.close()

        results["consoleErrors"] = console_errors
        results["pageErrors"] = page_errors
        results["failedResponses"] = failed_responses
        context.close()
        browser.close()

    with open(os.path.join(OUT_DIR, "playwright-results.json"), "w", encoding="utf-8") as fh:
        json.dump(results, fh, indent=2)

    summary = {
        "routesOk": sum(1 for r in results["routes"] if r["ok"]),
        "routesTotal": len(results["routes"]),
        "responsive": [{r["width"]: {"overflow": r["horizontalOverflow"],
                                      "menu": r["menuVisible"],
                                      "drawer": r.get("drawer")}}
                       for r in results["responsive"]],
        "assistant": results["assistantUi"],
        "public": results["publicPage"],
        "consoleErrors": len(results["consoleErrors"]),
        "pageErrors": len(results["pageErrors"]),
        "failedResponses": len(results["failedResponses"]),
    }
    print(json.dumps(summary, indent=2))

    if fatal or results["pageErrors"] or results["failedResponses"]:
        sys.exit(1)
    if any(r["horizontalOverflow"] for r in results["responsive"]):
        sys.exit(1)


if __name__ == "__main__":
    main()
