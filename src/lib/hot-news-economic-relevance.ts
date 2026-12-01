import { classifySectorV2, evaluateNonEconomicFilter } from "./news-classification-v2";

/**
 * HOT 뉴스("지금 주목할 뉴스") 전용 경제 관련성 판정.
 *
 * news-classification-v2.ts의 classifySectorV2는 "어느 섹터로 보여줄까"를 정하는
 * 전시용 분류이고, 이 파일은 "지금 주목할 뉴스에 보여줄 만큼 경제 관련성이 있는가"를
 * 완전히 분리된 질문으로 따로 판정한다 — 설계 요청("섹터 분류와 경제 관련성 판단을
 * 분리") 그대로:
 *
 *  - 섹터가 "기타"로 분류돼도 경제 관련성이 있다고 판정될 수 있다 (아래 2단계,
 *    GENERAL_ECONOMIC_SIGNAL_PATTERN). "기타 섹터를 무조건 제외하지 말 것"의 구현.
 *  - 섹터가 특정 경제 섹터로 분류됐어도(강한 키워드가 우연히 걸린 경우) 경제
 *    관련성이 없다고 판정될 수 있다 (아래 0단계 — OBITUARY/FAMILY_DRAMA 하드
 *    오버라이드는 강한 키워드 적중 여부와 무관하게 항상 먼저 검사한다). "단순히
 *    경제 관련 단어가 포함됐다는 이유만으로 경제 기사로 판단하지 않기"의 구현.
 *
 * classifySectorV2의 scores/strong 키워드, evaluateNonEconomicFilter의 제외 규칙을
 * 그대로 재사용한다 — 별도 사전을 새로 만들어 둘이 따로 놀게 하지 않는다. 새로
 * 추가하는 것은 (a) 사전 매칭만으론 못 거르는 두 가지 하드 오버라이드 패턴(부고,
 * 가족 생활 사연)과 (b) SECTOR_KEYWORDS_V2에는 없지만 명백히 경제성 있는 거시/생활
 * 경제 어휘(GENERAL_ECONOMIC_SIGNAL_PATTERN) 뿐이다.
 *
 * 호출 지점은 단 하나로 충분하다 — /api/cron/hot-news가 fetchAllNewsItems()로 받은
 * 기사 풀을 selectHotNews/buildFinalHotNews에 넘기기 전에 이 함수로 한 번
 * 선필터링하면, 키워드 매칭 선정과 보충 선정 양쪽에 동일하게 적용된다(요청: "보충
 * 기사뿐만 아니라 기존 키워드 매칭 선정 기사에도 적용"). hot-news-matching.ts /
 * hot-news-supplement.ts 자체는 수정하지 않는다.
 */

export interface EconomicRelevanceResult {
  isEconomic: boolean;
  /** 디버그/검증용 — 어느 단계에서 어떤 근거로 판정됐는지. */
  reason: string;
}

/**
 * 부고(별세/타계/부고) 기사 — 기본은 제외다. 단, "기업인의 단순 별세 소식"과
 * "경영권 승계 등 경제적 영향이 있는 기사"는 구분한다(설계 검토 피드백 반영):
 * 제목에 기업인 직함(회장/대표/창업주 등)이 있다는 것만으로는 면제하지 않고,
 * 경영권 승계·지분·매각·상속 같은 실제 경제적 파급 신호가 **함께** 있어야만
 * 경제 기사로 인정한다. "OO그룹 회장 별세" 단독은 계속 제외되고, "OO그룹 회장
 * 별세, 경영권 승계 절차 본격화"만 포함된다.
 */
const OBITUARY_PATTERN = /별세|타계|부고/;
const OBITUARY_BUSINESS_FIGURE = /회장|부회장|대표이사|대표\)|사장|창업주|오너|CEO|경영진/;
const OBITUARY_ECONOMIC_IMPACT = /경영권|후계|승계|지분|매각|상속/;

/**
 * 부부/가족 생활 사연. "부부"/"가족" 단독은 "부부 공동명의 주택"처럼 부동산 기사와
 * 겹칠 수 있어 위험하므로, 갈등·다툼·불화·싸움 등 분쟁 서술어가 함께 나올 때만
 * 매칭한다. "이혼"은 그 자체로 생활 사연 쪽이 압도적으로 많아 단독으로도 허용.
 */
const FAMILY_DRAMA_PATTERN =
  /(부부|가족|형제|고부|부모\s*자식).{0,6}(갈등|다툼|불화|싸움)|이혼(\s*(소송|위기|사연|숙려))?|불륜/;

/**
 * 하드 오버라이드: 강한 경제 키워드 적중(=섹터가 기타가 아님) 여부와 **무관하게**
 * 항상 먼저 검사한다. 실제 신고된 두 사례(정치인 부고, 부부 갈등 생활 사연 기사)가
 * 바로 이 두 패턴을 노린 것 — 기사 제목에 "증시"/"환율" 같은 단어가 우연히
 * 같이 들어있어도 이 단계가 먼저 걸려 경제 기사로 판정되지 않는다.
 */
function isHardNonEconomicOverride(title: string): string | null {
  if (OBITUARY_PATTERN.test(title)) {
    const isRealEconomicImpact =
      OBITUARY_BUSINESS_FIGURE.test(title) && OBITUARY_ECONOMIC_IMPACT.test(title);
    if (!isRealEconomicImpact) {
      return "obituary_non_business";
    }
  }
  if (FAMILY_DRAMA_PATTERN.test(title)) {
    return "family_drama";
  }
  return null;
}

/**
 * SECTOR_KEYWORDS_V2에는 없지만 명백히 경제·시황 관련인 어휘 — "기타"로 분류된
 * 기사도 경제 기사로 인정할 수 있는 통로. 거시/고용/기업실적/무역/에너지 시황 등,
 * 사전 커버리지가 비기 때문에 섹터 점수로는 안 잡히는 흔한 경제 기사 패턴을
 * 모아뒀다. "경기"/"내수"처럼 범용성이 높은 단어는 단독으로는 risk가 있어
 * "경기 둔화/침체/회복/부양" 같이 구체적 조합으로만 넣었다.
 *
 * "수입"은 반드시 무역 맥락 접미사와 함께일 때만 매칭한다 — 실제 운영 데이터
 * 검증 중 "아내 밥도 굶고 장사하는데...'수입 0원' 남편..."(부부 생활 사연,
 * "수입"="가구 소득") 기사가 바로 이 단어 하나로 경제 기사로 잘못 인정되는 걸
 * 발견해 좁혔다 — "수입"은 "소득"과 "수입품" 두 뜻을 다 가지는 동음이의어라
 * 단독으로 두면 정확히 신고된 유형(생활 사연)의 오탐을 다시 만든다.
 */
// 주의: JS 정규식의 \b(word boundary)는 ASCII \w 기준이라 한글 앞뒤에서는 거의
// 항상 매칭되지 않는다("공시\b"는 "...공시]"에 매칭되지 않음 — 실제 검증 중 발견한
// 버그). 이 프로젝트의 다른 모든 키워드 매칭(SECTOR_KEYWORDS_V2 등)과 동일하게
// 순수 부분 문자열(.includes 상당)로만 작성한다.
const GENERAL_ECONOMIC_SIGNAL_PATTERN =
  /상장폐지|상폐|공모주|IPO|실업률|고용률|취업난|구조조정|인수합병|인수|지분|자사주|M&A|영업이익|매출|적자|흑자|주주총회|배당|파업|노사|실적\s*발표|공시|경기\s*(둔화|침체|회복|부양)|소비심리|스태그플레이션|무역|수출|수입\s*(규제|관세|물량|증가|감소)|관세|FTA|유가|원자재|원유|증권|경영권|후계|승계|기금/;

/**
 * 하나의 기사 제목에 대해 "지금 주목할 뉴스"에 보일 만큼 경제 관련성이 있는지
 * 판정한다. 기존 evaluateNonEconomicFilter와 가장 크게 다른 지점은 기본값이다 —
 * 기존은 "경제 신호가 하나도 없고 블록리스트에도 안 걸리면 통과(=기타로 노출)"가
 * 기본값이었지만, 여기서는 "아무 경제 신호가 없으면 기본값은 비경제"다. 이 반전이
 * "경제 관련 후보가 부족하면 억지로 채우지 않는다"는 목표의 전제 조건이다 — 그대로
 * 두면 사실상 모든 "증거 없음" 기사가 보충 후보 자격을 얻어 지금의 버그가 재발한다.
 */
export function evaluateEconomicRelevance(title: string): EconomicRelevanceResult {
  const hardOverride = isHardNonEconomicOverride(title);
  if (hardOverride) {
    return { isEconomic: false, reason: hardOverride };
  }

  // evaluateNonEconomicFilter(날씨/강력범죄/지역공직자 PR/축제/특정 외교 이슈/
  // 인플루언서 가십)를 그대로 재사용하되, **항상 빈 scores({})를 넘겨 패턴
  // 검사가 무조건 실행되게 강제한다** — 원래 이 함수는 "경제 신호가 하나라도
  // 있으면 패턴 검사 자체를 건너뛰고 무조건 면제"하는 설계라, 그대로 쓰면
  // 강한 키워드 적중이 이 블록리스트 전체를 우회하는 길이 열린다(설계 검토
  // 피드백: "비경제 기사 제외 규칙이 strong 키워드 적중으로 우회되지 않는지
  // 확인"). LOCAL_OFFICIAL_PATTERN 자체의 경제성 예외(투자유치/예산 등)는
  // 제목 텍스트를 직접 보는 별도 로직이라 이 강제와 무관하게 그대로 동작한다.
  const legacy = evaluateNonEconomicFilter(title, {});
  if (legacy.excluded) {
    return { isEconomic: false, reason: `legacy_filter:${legacy.reason}` };
  }

  const classification = classifySectorV2(title);
  const hasSectorSignal = Object.keys(classification.scores).length > 0;
  if (hasSectorSignal) {
    return { isEconomic: true, reason: `sector_keyword:${classification.sector}` };
  }

  if (GENERAL_ECONOMIC_SIGNAL_PATTERN.test(title)) {
    return { isEconomic: true, reason: "general_economic_signal" };
  }

  return { isEconomic: false, reason: "no_economic_signal" };
}
