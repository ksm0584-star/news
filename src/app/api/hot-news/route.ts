import { NextResponse } from "next/server";
import { fetchPublicHotNews, type PublicHotNews } from "@/lib/hot-news-public";

/**
 * Always runs per-request: a force-static + revalidate cache here froze a
 * pre-cron empty response in production until the next deploy, since the
 * CDN snapshot never revalidated on its own. The underlying query is a
 * single indexed row lookup, so per-request cost is negligible.
 */
export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, must-revalidate" };

/**
 * Public read of the most recently generated HOT 뉴스 picks — see
 * src/lib/hot-news-public.ts (shared with the home page's server-rendered
 * first paint) for the actual lookup/fallback behavior.
 */
export async function GET() {
  const payload = await fetchPublicHotNews();
  return NextResponse.json<PublicHotNews>(payload, { headers: NO_STORE_HEADERS });
}
