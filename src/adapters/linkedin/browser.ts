import { chromium, type BrowserContext, type Page } from "playwright";
import { USER_DATA_DIR } from "./config.js";

// One persistent, headful context reused across the process lifetime (D6).
// Reusing your real logged-in session — never a fresh/incognito context — is
// deliberate: it looks like continued normal usage rather than a new device
// logging in repeatedly, which is the more suspicious pattern to LinkedIn.
let context: BrowserContext | null = null;

export async function getContext(): Promise<BrowserContext> {
  if (context) return context;
  context = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: false,
    viewport: { width: 1280, height: 900 },
  });
  return context;
}

export async function getPage(): Promise<Page> {
  const ctx = await getContext();
  const existing = ctx.pages();
  return existing[0] ?? (await ctx.newPage());
}

export async function closeContext(): Promise<void> {
  if (context) {
    await context.close();
    context = null;
  }
}
