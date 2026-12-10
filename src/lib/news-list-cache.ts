import type { LatestNewsItem } from "./news-rss";
import { isNonEconomicEntertainmentOrSports } from "./news-classification-v2";

/**
 * 홈 최신 뉴스 목록의 복원용 저장소. 기사 원문을 보고 홈으로 돌아오면 페이지가
 * 새로 마운트되므로, 마지막으로 받은 기사 목록(localStorage — 다음 방문에도
 * 즉시 보여 주기 위함)과 보던 상태(sessionStorage — 이 탭의 카테고리·펼친
 * 기사 수·스크롤 위치)를 저장해 두었다가 되돌려 준다. 모든 접근은 실패해도
 * 조용히 "복원할 것 없음"으로 처리한다.
 */
const ARTICLES_KEY = "moayo:news-list:articles";
const VIEW_KEY = "moayo:news-list:view";

export interface NewsListViewState {
  category: string;
  visibleCount: number;
  scrollY: number;
}

export function readCachedArticles(): LatestNewsItem[] | null {
  try {
    const raw = localStorage.getItem(ARTICLES_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const articles = (parsed as LatestNewsItem[]).filter(
      (article) => typeof article?.title === "string" && !isNonEconomicEntertainmentOrSports(article.title),
    );
    return articles.length ? articles : null;
  } catch {
    return null;
  }
}

export function writeCachedArticles(articles: LatestNewsItem[]): void {
  try {
    localStorage.setItem(ARTICLES_KEY, JSON.stringify(articles));
  } catch {
    // quota / private mode — 복원만 안 될 뿐
  }
}

export function readViewState(): NewsListViewState | null {
  try {
    const raw = sessionStorage.getItem(VIEW_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<NewsListViewState> | null;
    if (
      !v ||
      typeof v.category !== "string" ||
      typeof v.visibleCount !== "number" ||
      typeof v.scrollY !== "number"
    ) {
      return null;
    }
    return v as NewsListViewState;
  } catch {
    return null;
  }
}

export function writeViewState(state: NewsListViewState): void {
  try {
    sessionStorage.setItem(VIEW_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}
