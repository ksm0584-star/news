"use client";

import { useEffect, useRef } from "react";
import LatestNewsList from "./LatestNewsList";
import HotNewsSection from "./HotNewsSection";
import ArticleReturnBanner from "./ArticleReturnBanner";
import { useArticleReturnBanner } from "@/lib/use-article-return-banner";
import { track } from "@/lib/mixpanel";
import type { PublicHotNews } from "@/lib/hot-news-public";

/** The home screen's actual UI — split out of src/app/page.tsx (now a thin
 * Server Component) purely so that page can fetch the day's HOT 뉴스 set
 * server-side and hand it down as `initialHotNews`, letting the very first
 * paint already show cards instead of the client-only fetch's blank gap
 * (see HotNewsSection for how that initial set is used). */
export default function HomeClient({ initialHotNews }: { initialHotNews: PublicHotNews }) {
  const { info: articleReturnInfo, onRecord, onDismiss } = useArticleReturnBanner();

  // Guards against React Strict Mode's dev-only double effect invoke,
  // which would otherwise double-count every home_viewed in development
  // (see record_viewed/dictionary_history_open for the same pattern).
  const trackedViewRef = useRef(false);
  useEffect(() => {
    if (trackedViewRef.current) return;
    trackedViewRef.current = true;
    track("home_viewed");
  }, []);

  return (
    <div style={{ paddingBottom: "calc(7.5rem + env(safe-area-inset-bottom))" }}>
      <header className="flex items-center justify-between px-5 pt-6 pb-1">
        <h1 className="text-xl font-extrabold text-foreground">모아요</h1>
      </header>

      <HotNewsSection initialData={initialHotNews} />

      <LatestNewsList />

      {articleReturnInfo ? (
        // Keyed by the return trip's own timestamp: a second "left for an
        // article, came back" trip while this banner is still up (a new
        // card tapped before the first banner's 5s elapsed) gets a fresh
        // component instance — a fresh 5s auto-dismiss timer and enter
        // animation for the new article — instead of reusing this one's
        // already-running timer.
        <ArticleReturnBanner
          key={articleReturnInfo.openedAt}
          onRecord={onRecord}
          onDismiss={onDismiss}
        />
      ) : null}
    </div>
  );
}
