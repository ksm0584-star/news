import type { PublicHotNews } from "./hot-news-public";

/**
 * localStorage-backed "last known-good 지금 주목할 뉴스 set", read back by
 * HotNewsSection on mount so a remount (tab switch back to home, app
 * relaunch before the server-rendered first paint's own fetch in
 * src/app/page.tsx even runs) always has something to show immediately
 * instead of the blank gap a fresh client-side fetch would otherwise leave.
 * Deliberately never stores an empty set — see writeHotNewsCache — so a
 * day with nothing new to show can never overwrite a previously-cached
 * good one.
 */

const STORAGE_KEY = "moayo:hot-news-cache";

export function readHotNewsCache(): PublicHotNews | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PublicHotNews> | null;
    if (!parsed || typeof parsed.effectiveDate !== "string" || !Array.isArray(parsed.articles)) {
      return null;
    }
    return parsed as PublicHotNews;
  } catch {
    return null;
  }
}

export function writeHotNewsCache(entry: PublicHotNews): void {
  if (entry.articles.length === 0) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Private browsing / storage disabled — just no cache for next time.
  }
}
