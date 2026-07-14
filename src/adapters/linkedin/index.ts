import type { Action, ActionResult, ActionType } from "../../core/entities/action.js";
import type { AuthorInput } from "../../core/entities/author.js";
import type { PostInput, PostRef } from "../../core/entities/post.js";
import {
  NetworkTimeoutError,
  PageStructureChangedError,
  PlatformError,
  UnknownPlatformError,
} from "../../core/errors/index.js";
import type { PlatformPort, SearchCriteria } from "../../core/ports/platform-port.js";
import { getPage } from "./browser.js";
import { LINKEDIN_BASE_URL } from "./config.js";
import { actionDelay, navigationDelay, SessionActionCounter } from "./pacing.js";
import { captureFailureScreenshot } from "./screenshot.js";
import { assertAuthenticated as assertAuthenticatedOnPage, assertNotLoggedOut } from "./session.js";

const SUPPORTED_ACTIONS: ActionType[] = ["CONNECT", "MESSAGE", "FOLLOW", "LIKE", "COMMENT"];

/**
 * Playwright-driven LinkedIn adapter (D6). Contains only mechanics — no
 * decision-making about whether to search, evaluate, or act (that's the core
 * engine's job entirely).
 *
 * TODO(verify): the DOM selectors marked below are structural placeholders,
 * not yet verified against live LinkedIn markup. Navigation, pacing, session
 * detection, error classification, and screenshot capture around them are
 * real and functional. See docs/ARCHITECTURE.md §5 — "Open verification
 * items" — before relying on search/collect/executeAction in production use.
 */
class LinkedInAdapter implements PlatformPort {
  readonly platform = "linkedin";
  private readonly actionCounter = new SessionActionCounter();

  async assertAuthenticated(): Promise<void> {
    const page = await getPage();
    await assertAuthenticatedOnPage(page);
  }

  supportedActions(): ActionType[] {
    return SUPPORTED_ACTIONS;
  }

  async search(criteria: SearchCriteria): Promise<PostRef[]> {
    const page = await getPage();
    try {
      const query = encodeURIComponent(criteria.keywords.join(" "));
      await page.goto(`${LINKEDIN_BASE_URL}/search/results/content/?keywords=${query}`, {
        waitUntil: "domcontentloaded",
      });
      await assertNotLoggedOut(page);
      await navigationDelay();

      // TODO(verify): confirm the actual result-card selector and how to read the
      // post permalink (D13's sourceUrl) from search results without an extra
      // click per post. Placeholder selector below.
      const resultLinks = await page
        .locator("a[href*='/feed/update/']")
        .evaluateAll((nodes) => nodes.map((n) => (n as HTMLAnchorElement).href));

      const unique = Array.from(new Set(resultLinks)).slice(0, criteria.maxResults);
      return unique.map((href) => ({ platform: this.platform, sourceUrl: normalizeUrl(href) }));
    } catch (err) {
      const screenshotPath = await captureFailureScreenshot(page, "search_failed");
      throw wrapAdapterError(err, screenshotPath);
    }
  }

  async collectPost(ref: PostRef): Promise<PostInput> {
    const page = await getPage();
    try {
      await page.goto(ref.sourceUrl, { waitUntil: "domcontentloaded" });
      await assertNotLoggedOut(page);
      await navigationDelay();

      // TODO(verify): confirm the post-text selector; expand "…see more" before
      // reading text so truncation never produces a false dedup/content mismatch.
      const text = await page.locator("[data-test-post-text]").innerText().catch(() => "");

      return {
        platform: this.platform,
        sourceUrl: ref.sourceUrl,
        text,
        postedAt: null,
        collectedAt: new Date(),
        raw: null,
      };
    } catch (err) {
      const screenshotPath = await captureFailureScreenshot(page, "collect_post_failed");
      throw wrapAdapterError(err, screenshotPath);
    }
  }

  async collectAuthor(ref: PostRef): Promise<AuthorInput> {
    const page = await getPage();
    try {
      await page.goto(ref.sourceUrl, { waitUntil: "domcontentloaded" });
      await assertNotLoggedOut(page);
      await navigationDelay();

      // TODO(verify): confirm author name/headline/profile-link selectors.
      const profileUrl = await page
        .locator("a[href*='/in/']")
        .first()
        .getAttribute("href")
        .catch(() => null);
      if (!profileUrl) {
        throw new PageStructureChangedError({ detail: "author profile link not found" });
      }
      const name = await page.locator("[data-test-author-name]").innerText().catch(() => "Unknown");
      const headline = await page
        .locator("[data-test-author-headline]")
        .innerText()
        .catch(() => null);

      return {
        platform: this.platform,
        profileUrl: normalizeUrl(profileUrl),
        name,
        headline,
        company: null,
        raw: null,
      };
    } catch (err) {
      const screenshotPath = await captureFailureScreenshot(page, "collect_author_failed");
      throw wrapAdapterError(err, screenshotPath);
    }
  }

  async executeAction(action: Action): Promise<ActionResult> {
    const page = await getPage();
    try {
      this.actionCounter.recordAction();

      await page.goto(action.authorProfileUrl, { waitUntil: "domcontentloaded" });
      await assertNotLoggedOut(page);
      await actionDelay();

      // TODO(verify): confirm the actual button selectors per action type — these
      // are structural placeholders. CONNECT/FOLLOW/LIKE are single clicks;
      // MESSAGE/COMMENT additionally need a text-entry step for messageContent.
      switch (action.type) {
        case "CONNECT":
          await page.locator("button[aria-label*='Connect']").first().click();
          break;
        case "FOLLOW":
          await page.locator("button[aria-label*='Follow']").first().click();
          break;
        case "LIKE":
          await page.goto(action.postSourceUrl, { waitUntil: "domcontentloaded" });
          await assertNotLoggedOut(page);
          await page.locator("button[aria-label*='Like']").first().click();
          break;
        case "MESSAGE":
        case "COMMENT":
          // TODO(verify): open compose UI and type action.messageContent.
          throw new PageStructureChangedError({
            detail: `${action.type} execution not yet implemented — needs live selector verification`,
          });
      }

      return { success: true };
    } catch (err) {
      const screenshotPath = await captureFailureScreenshot(page, `execute_${action.type}_failed`);
      throw wrapAdapterError(err, screenshotPath);
    }
  }
}

function normalizeUrl(rawUrl: string): string {
  const url = new URL(rawUrl, LINKEDIN_BASE_URL);
  url.search = ""; // strip tracking params (?trk=...) per D13
  url.hash = "";
  return url.toString().replace(/\/$/, "");
}

function wrapAdapterError(err: unknown, screenshotPath: string): Error {
  // Errors thrown deliberately at the point of failure (e.g. session.ts's
  // SessionExpiredError/CheckpointChallengeError) already captured their own
  // screenshot right there — don't reclassify, just propagate as-is.
  if (err instanceof PlatformError) {
    if (err.screenshotPath === null) err.screenshotPath = screenshotPath;
    return err;
  }
  if (isTimeoutError(err)) {
    return new NetworkTimeoutError({ detail: (err as Error).message });
  }
  return new UnknownPlatformError(err, { screenshotPath });
}

function isTimeoutError(err: unknown): boolean {
  return err instanceof Error && /timeout/i.test(err.message);
}

export const linkedInAdapter = new LinkedInAdapter();
