import type { LatestNewsItem } from "./news-rss";
import type { HotNewsPick } from "./hot-news-matching";

/**
 * How many cards the HOT 뉴스 section always tries to show. Keyword matches
 * beyond this are discarded (not stored) — "상위 3개" per the admin's own
 * priority order, never all matched keywords.
 */
export const HOT_NEWS_DISPLAY_LIMIT = 3;

export type HotNewsItemSource = "keyword" | "supplement";

export interface HotNewsFinalItem {
  source: HotNewsItemSource;
  /** Only set for a "keyword" item — null for a "supplement" one. */
  keyword: string | null;
  article: LatestNewsItem;
}

/**
 * Finalizes the day's HOT 뉴스 set: the top `limit` keyword matches
 * (admin-priority order, unchanged from selectHotNews), padded out to
 * `limit` with the most recently published articles from the same article
 * pool when keyword matching alone falls short — so a day with only 1-2
 * keyword matches doesn't render a sparse 1-2 card row. Never fabricates an
 * article: if the pool (minus whatever's already picked) has fewer than
 * `limit` distinct URLs, the result is simply shorter than `limit`.
 *
 * Dedupes defensively by URL — both against the already-picked keyword
 * matches (never show the same article twice) and within the supplement
 * candidates themselves, even though the caller's article pool
 * (fetchAllNewsItems) is already deduped — so this stays correct even if
 * called with a pool that isn't.
 */
export function buildFinalHotNews(
  picks: readonly HotNewsPick[],
  articles: readonly LatestNewsItem[],
  limit: number = HOT_NEWS_DISPLAY_LIMIT,
): HotNewsFinalItem[] {
  const topPicks = picks.slice(0, limit);
  const final: HotNewsFinalItem[] = topPicks.map((pick) => ({
    source: "keyword",
    keyword: pick.keyword,
    article: pick.article,
  }));

  const needed = limit - final.length;
  if (needed <= 0) return final;

  const excludedUrls = new Set(topPicks.map((pick) => pick.article.url));
  const seenUrls = new Set<string>();
  const supplementCandidates = articles
    .filter((article) => {
      if (excludedUrls.has(article.url) || seenUrls.has(article.url)) return false;
      seenUrls.add(article.url);
      return true;
    })
    .slice()
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  for (const article of supplementCandidates) {
    if (final.length >= limit) break;
    final.push({ source: "supplement", keyword: null, article });
  }

  return final;
}
