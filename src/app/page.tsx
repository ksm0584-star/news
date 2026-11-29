import HomeClient from "@/components/HomeClient";
import { fetchPublicHotNews } from "@/lib/hot-news-public";

/** Same reasoning as GET /api/hot-news (src/app/api/hot-news/route.ts):
 * this reads live DB state, never a build-time snapshot. */
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialHotNews = await fetchPublicHotNews();
  return <HomeClient initialHotNews={initialHotNews} />;
}
