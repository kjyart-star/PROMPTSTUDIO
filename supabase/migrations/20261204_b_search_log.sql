-- 인기 검색어용 검색 기록 — 추가만 한다(기존 표·행은 건드리지 않는다).
-- 저장하는 값은 검색어와 시각뿐(사용자·IP 등 식별 값 없음). 서버 라우트(/api/search/log)가 걸러낸 뒤 서비스 키로만 넣는다.
-- 정책을 하나도 두지 않아 공개 키로는 읽기·쓰기 모두 막힌다. 읽기는 아래 집계 함수(같은 검색어가 2번 이상일 때만 나온다).
create table if not exists public.search_log (
  id          bigserial primary key,
  q           text not null check (char_length(q) between 2 and 30),
  searched_at timestamptz not null default now()
);
create index if not exists idx_search_log_time on public.search_log (searched_at desc);
alter table public.search_log enable row level security;

create or replace function public.popular_searches(p_from timestamptz, p_limit int default 10)
returns table (q text, n bigint)
language sql
stable
security definer
set search_path = public
as $$
  select l.q, count(*)::bigint
  from public.search_log l
  where l.searched_at >= p_from
  group by l.q
  having count(*) >= 2
  order by 2 desc, 1
  limit least(greatest(p_limit, 1), 20)
$$;
revoke all on function public.popular_searches(timestamptz, int) from public;
grant execute on function public.popular_searches(timestamptz, int) to anon, authenticated, service_role;
