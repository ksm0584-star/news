import { createClient } from "@supabase/supabase-js";
import { kstDateString } from "./kst-date";
import { fetchLatestHotNews } from "./hot-news-lookup";
import type { LatestNewsItem } from "./news-rss";

export interface PublicHotNews {
  effectiveDate: string;
  articles: LatestNewsItem[];
}

/**
 * The public (anon-key) read of the latest frozen "지금 주목할 뉴스" picks —
 * shared by GET /api/hot-news (the client's own background revalidation
 * fetch, see src/components/HotNewsSection.tsx) and the home page's
 * server-rendered first paint (src/app/page.tsx), so the two can never
 * disagree about what "the current set" means. A plain anon-key client,
 * not the service-role one, since hot_news_daily's RLS already allows
 * public select (supabase/migrations/0008_hot_news.sql).
 *
 * Falls back to the latest prior KST date within HOT_NEWS_MAX_STALE_DAYS
 * (src/lib/hot-news-lookup.ts) whenever today has no rows yet, and returns
 * an empty article list (never throws) on a missing env var or no row
 * within that window at all — callers decide what "empty" means for them.
 */
export async function fetchPublicHotNews(): Promise<PublicHotNews> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const today = kstDateString();
  if (!url || !anonKey) {
    return { effectiveDate: today, articles: [] };
  }

  const supabase = createClient(url, anonKey);
  const result = await fetchLatestHotNews(supabase, today);
  if (!result) {
    return { effectiveDate: today, articles: [] };
  }

  const articles: LatestNewsItem[] = result.rows.map((row) => ({
    title: row.title,
    url: row.url,
    press: row.press,
    sector: row.sector as LatestNewsItem["sector"],
    publishedAt: row.published_at,
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
  }));

  return { effectiveDate: result.effectiveDate, articles };
}
