-- Lets hot_news_daily rows come from either admin-curated keyword matching
-- (the original selection in src/lib/hot-news-matching.ts) or a same-day
-- "최신 경제 뉴스" supplement (src/lib/hot-news-supplement.ts) used to keep
-- the HOT 뉴스 section from looking sparse on days fewer than 3 keywords
-- match. See src/app/api/cron/hot-news/route.ts.
--
-- Existing rows get source = 'keyword' via the column default (Postgres
-- backfills existing rows with an ADD COLUMN ... NOT NULL DEFAULT the same
-- way it would any other default, no separate UPDATE needed) — correct,
-- since every row written before this migration came from keyword matching
-- only. No data is deleted or reset by this migration.
alter table public.hot_news_daily
  add column if not exists source text not null default 'keyword';

alter table public.hot_news_daily
  add constraint hot_news_daily_source_check
  check (source in ('keyword', 'supplement'));

-- A supplement row has no admin keyword behind it, so keyword must be able
-- to be null — but only for a supplement row; a keyword-sourced row must
-- still always carry one. Drop the old blanket NOT NULL and replace it with
-- that same invariant, now conditioned on source.
alter table public.hot_news_daily
  alter column keyword drop not null;

alter table public.hot_news_daily
  add constraint hot_news_daily_keyword_source_check
  check (
    (source = 'keyword' and keyword is not null) or
    (source = 'supplement' and keyword is null)
  );
