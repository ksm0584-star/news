"use client";

import { useEffect, useRef, useState } from "react";
import HotNewsCard from "./HotNewsCard";
import { track } from "@/lib/mixpanel";
import { readHotNewsCache, writeHotNewsCache } from "@/lib/hot-news-cache";
import type { PublicHotNews } from "@/lib/hot-news-public";

/**
 * "지금 주목할 뉴스" — a horizontal-scroll row of admin-curated,
 * keyword-matched articles (see src/lib/hot-news-matching.ts), sourced
 * from GET /api/hot-news (the cron job's latest frozen row set in
 * hot_news_daily — today's KST date if already written, else the most
 * recent prior day, per src/lib/hot-news-lookup.ts). Renders nothing at
 * all — not even the section title — only once nothing at all is
 * available anywhere (server, this component's own fetch, and the local
 * cache below all empty): a fetch failure or a truly empty window never
 * blocks or alters anything below it on the home screen (LatestNewsList is
 * a separate component, untouched either way).
 *
 * Never shows a loading state and never blanks out an already-shown set.
 * `initialData` (src/app/page.tsx's server-rendered fetch) covers the
 * very first paint, a localStorage cache (src/lib/hot-news-cache.ts)
 * covers every later remount (tab switch back to home, app relaunch)
 * without waiting on a network round trip, and the background revalidation
 * fetch below only ever *replaces* the shown set — on an error or an empty
 * response (cron hasn't produced a new set yet today) it leaves whatever
 * was already on screen exactly as it was.
 *
 * Layout borrows the already-designed (but unused in production)
 * NewsCard/NewsCarousel pattern — snap-x horizontal scroll, rounded-2xl
 * image box, type-article-title + line-clamp-2 — rather than reusing those
 * components directly, since they're built around NewsArticle/mock-news.ts
 * (a different, mock data shape) and are explicitly documented in
 * DESIGN.md as unused; this is a new component over the real
 * LatestNewsItem shape instead.
 */
export default function HotNewsSection({ initialData }: { initialData?: PublicHotNews }) {
  const [data, setData] = useState<PublicHotNews | null>(
    initialData && initialData.articles.length > 0 ? initialData : null,
  );
  const trackedViewRef = useRef(false);

  // Only matters when the server-rendered first paint had nothing to show
  // (initialData empty) — reads localStorage in an effect, never in the
  // useState initializer above, since this component is also rendered on
  // the server for that first paint and `localStorage` doesn't exist there
  // (same one-time-external-read pattern as LatestNewsList's readUrls
  // effect). If `data` is already set, this is a no-op.
  useEffect(() => {
    if (data) return;
    const cached = readHotNewsCache();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- see comment above
    if (cached) setData(cached);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally mount-only, like LatestNewsList's readUrls effect
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/hot-news", { cache: "no-store" })
      .then((res) => res.json())
      .then((json: PublicHotNews) => {
        // A failed/empty revalidation keeps whatever's already shown —
        // never swap in an empty set over a good one.
        if (cancelled || json.articles.length === 0) return;
        setData(json);
      })
      .catch(() => {
        // Keep the last known-good set; see the function doc above.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keeps the local cache in sync with whatever's actually on screen,
  // regardless of whether it got there via initialData, the cache itself
  // (re-writing is a harmless no-op), or a successful revalidation fetch.
  useEffect(() => {
    if (data && data.articles.length > 0) writeHotNewsCache(data);
  }, [data]);

  // Guards against React Strict Mode's dev-only double effect invoke, same
  // pattern as home_viewed in src/app/page.tsx.
  useEffect(() => {
    if (!data || data.articles.length === 0 || trackedViewRef.current) return;
    trackedViewRef.current = true;
    track("hot_news_section_viewed", {
      article_count: data.articles.length,
      effective_date: data.effectiveDate,
    });
  }, [data]);

  if (!data || data.articles.length === 0) return null;

  return (
    <section className="pt-5">
      <h2 className="px-5 text-[15px] font-bold text-foreground">지금 주목할 뉴스</h2>
      <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-5 pb-1 snap-x snap-mandatory scroll-px-5">
        {data.articles.map((article, index) => (
          <HotNewsCard
            key={article.url}
            article={article}
            position={index}
            effectiveDate={data.effectiveDate}
          />
        ))}
      </div>
    </section>
  );
}
