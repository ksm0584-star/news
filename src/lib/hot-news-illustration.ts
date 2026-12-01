import type { NewsCategory } from "./news-categories";
import { classifySectorV2 } from "./news-classification-v2";
import { evaluateEconomicRelevance } from "./hot-news-economic-relevance";

/**
 * Fallback illustration for a HOT 뉴스 card when the article has no real,
 * rights-cleared thumbnail (see HotNewsCard.tsx — also used when a real
 * photo URL fails to load at runtime). Pre-rendered static SVGs under
 * public/illustrations/hot-news/, not a per-request image-generation call
 * (MVP scope — see the project's HOT 뉴스 구현 보고). Picking one of these
 * is purely a display concern; it never affects whether an article is
 * selected for HOT 뉴스 (hot-news-matching.ts has no thumbnail gate).
 */
export type IllustrationTheme =
  | "semiconductor-ai-it"
  | "stock-market"
  | "finance-rate-fx"
  | "real-estate"
  | "energy-commodity"
  | "auto-manufacturing"
  | "global-trade"
  | "corporate-earnings"
  | "policy-indicator"
  | "general-economy";

const ILLUSTRATION_THEMES: readonly IllustrationTheme[] = [
  "semiconductor-ai-it",
  "stock-market",
  "finance-rate-fx",
  "real-estate",
  "energy-commodity",
  "auto-manufacturing",
  "global-trade",
  "corporate-earnings",
  "policy-indicator",
  "general-economy",
];

/**
 * Each sector's default theme. The 10-value NewsCategory taxonomy
 * (news-categories.ts) doesn't line up 1:1 with the 10 illustration themes
 * requested for this feature (e.g. there's one "금융" sector but two
 * finance-flavored themes, 증시 vs 금리·환율) — keywordTheme() below refines
 * 금융/정책·거시경제 further using the article's own title. Every other
 * sector maps straight through.
 */
const SECTOR_DEFAULT_THEME: Record<NewsCategory, IllustrationTheme> = {
  전체: "general-economy",
  반도체: "semiconductor-ai-it",
  "AI·테크": "semiconductor-ai-it",
  금융: "finance-rate-fx",
  "바이오·헬스케어": "general-economy",
  에너지: "energy-commodity",
  "자동차·모빌리티": "auto-manufacturing",
  "소비재·유통": "corporate-earnings",
  "부동산·건설": "real-estate",
  "정책·거시경제": "policy-indicator",
  기타: "general-economy",
};

/** Keyword groups checked in this order — first match wins. */
const TITLE_KEYWORD_THEMES: ReadonlyArray<[IllustrationTheme, readonly string[]]> = [
  ["stock-market", ["코스피", "코스닥", "증시", "주가", "상장", "공모주", "IPO"]],
  ["finance-rate-fx", ["금리", "환율", "기준금리", "원달러", "원·달러", "통화정책"]],
  ["global-trade", ["무역", "수출", "수입", "관세", "FTA", "글로벌", "세계경제"]],
  ["energy-commodity", ["유가", "원자재", "원유", "ETN"]],
];

/**
 * Picks the illustration theme for one article — title keywords first
 * (narrows the ambiguous 금융/정책·거시경제 sectors into a more specific
 * theme), then the sector's own default, then the shared fallback. Never
 * throws: an unrecognized sector still resolves to "general-economy".
 */
export function resolveIllustrationTheme(article: {
  title: string;
  sector: NewsCategory;
}): IllustrationTheme {
  for (const [theme, keywords] of TITLE_KEYWORD_THEMES) {
    if (keywords.some((keyword) => article.title.includes(keyword))) return theme;
  }
  return SECTOR_DEFAULT_THEME[article.sector] ?? "general-economy";
}

/** Static public path for a theme's pre-rendered SVG illustration. */
export function illustrationSrc(theme: IllustrationTheme): string {
  return `/illustrations/hot-news/${theme}.svg`;
}

/** Only for tests/diagnostics — the full theme list in file order. */
export function listIllustrationThemes(): readonly IllustrationTheme[] {
  return ILLUSTRATION_THEMES;
}

/**
 * resolveIllustrationTheme의 개선판 (설계 검토용 — 아직 어디서도 호출되지 않음).
 * 기존 함수와의 가장 큰 차이: 제목 키워드 검사를 **경제 관련성이 이미 확인된
 * 기사에만** 적용한다. 기존 함수는 article.sector를 전혀 보지 않고 제목에 특정
 * 단어가 있으면 그 섹터가 무엇이든(심지어 "기타"라도) 해당 테마로 확정해버려서,
 * 비경제 기사(정치인 부고, 생활 사연 등)에 제목에 우연히 섞인 경제 단어 하나로
 * 전혀 무관한 금융/시황 아이콘이 붙는 문제가 있었다 — 이 함수는 evaluateEconomicRelevance로
 * 먼저 "이 기사가 경제 기사인가"를 가른 뒤에만 세부 테마를 고른다.
 *
 * 세부 테마를 고를 때도 별도의 독립된 키워드 사전을 새로 두지 않고, 이미 그
 * 기사를 해당 섹터로 분류되게 만든 바로 그 근거(classifySectorV2의 판정 결과)를
 * 그대로 재사용한다 — 금융(주가/증시/코스피/코스닥 vs 금리/은행/환율 등)과
 * 섹터 사전에 없는 범세계/상품 시황(무역, 에너지 원자재)만 예외적으로 세부
 * 구분이 필요해 별도 처리한다.
 */
const SECTOR_KEYWORD_THEME_SOURCE: Partial<Record<NewsCategory, IllustrationTheme>> = {
  반도체: "semiconductor-ai-it",
  "AI·테크": "semiconductor-ai-it",
  "자동차·모빌리티": "auto-manufacturing",
  "부동산·건설": "real-estate",
  "소비재·유통": "corporate-earnings",
  에너지: "energy-commodity",
  "정책·거시경제": "policy-indicator",
};

/** 금융 섹터의 strong 키워드 중 "증시/시세" 쪽 — 나머지는 finance-rate-fx로 수렴. */
const FINANCE_STOCK_WORDS = ["주가", "증시", "코스피", "코스닥"];

/**
 * SECTOR_KEYWORDS_V2 어디에도 강한 키워드로 없는 범세계/상품 시황 테마. 경제
 * 관련성이 이미 확인된 기사에서만 참고하는 보조 신호로 범위를 좁혀, 기존처럼
 * 비경제 기사까지 끌어들이지 않도록 한다.
 */
const GLOBAL_TRADE_WORDS = ["무역", "수출", "수입", "관세", "FTA", "글로벌 공급망", "세계경제"];
const ENERGY_COMMODITY_WORDS = ["유가", "원자재", "원유", "ETN"];

export function resolveIllustrationThemeV2(article: {
  title: string;
  sector: NewsCategory;
}): IllustrationTheme {
  const relevance = evaluateEconomicRelevance(article.title);
  if (!relevance.isEconomic) return "general-economy";

  // 섹터가 이미 구체적인 테마로 매핑되는 경우(반도체/AI·테크/자동차/부동산/소비재/
  // 에너지/정책·거시경제) 그 매핑을 최우선으로 쓴다 — 범세계/상품 시황 키워드를
  // 먼저 검사했을 때, "수출"/"무역" 같은 단어가 기사의 부차적인 한 구절에만 섞여
  // 있어도 기사의 실제 주제(예: 반도체 시장, 코스피 등락)를 가리는 역순위 문제가
  // 실제 데이터 검증에서 발견돼 이 순서로 바꿨다.
  const classification = classifySectorV2(article.title);
  if (classification.sector === "금융") {
    return FINANCE_STOCK_WORDS.some((word) => article.title.includes(word))
      ? "stock-market"
      : "finance-rate-fx";
  }
  const mapped = SECTOR_KEYWORD_THEME_SOURCE[classification.sector];
  if (mapped) return mapped;

  // 여기 도달하는 경우는 섹터가 "기타"(general_economic_signal로만 경제성이
  // 인정된 기사)이거나 바이오·헬스케어처럼 전용 에셋이 없는 섹터뿐이다 — 섹터
  // 사전에 없는 범세계/상품 시황 보조 신호를 마지막으로 참고하고, 그래도 없으면
  // 중립 일러스트로 대체한다.
  if (GLOBAL_TRADE_WORDS.some((word) => article.title.includes(word))) return "global-trade";
  if (ENERGY_COMMODITY_WORDS.some((word) => article.title.includes(word))) return "energy-commodity";
  return "general-economy";
}
