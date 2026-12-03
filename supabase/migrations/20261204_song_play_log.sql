-- 기간별 차트(일간·주간·월간·급상승)용 재생 기록 — 추가만 한다(기존 테이블·행은 건드리지 않는다).
-- 기존 play_events 는 tracks(id) 외래키라 song_history 곡을 못 담아 비어 있다(2026-12-04 확인). 그래서 곡 id 가 song_history 를 가리키는 새 표를 둔다.
-- 쓰기: 서버 라우트(/api/play)가 서비스 키로만 넣는다. 정책을 하나도 두지 않아 공개 키로는 읽기·쓰기 모두 막힌다.
-- 읽기: 아래 집계 함수만(곡별 서로 다른 청취자 수 — 개인 식별 값은 나가지 않는다).
create table if not exists public.song_play_log (
  id         bigserial primary key,
  song_id    uuid not null references public.song_history(id) on delete cascade,
  listener   text not null,                 -- 로그인 사용자 id 또는 IP 해시(같은 사람의 반복 재생을 한 번으로 세기 위한 값)
  played_at  timestamptz not null default now()
);
create index if not exists idx_song_play_log_time on public.song_play_log (played_at desc);
create index if not exists idx_song_play_log_song_time on public.song_play_log (song_id, played_at desc);
alter table public.song_play_log enable row level security;

-- 기간 안에 곡별로 서로 다른 청취자가 몇 명인지(공개된 곡만).
create or replace function public.chart_window_counts(p_from timestamptz, p_to timestamptz)
returns table (song_id uuid, listeners bigint)
language sql
stable
security definer
set search_path = public
as $$
  select l.song_id, count(distinct l.listener)::bigint
  from public.song_play_log l
  join public.song_history s on s.id = l.song_id
  where l.played_at >= p_from and l.played_at < p_to
    and s.is_published = true
  group by l.song_id
  order by 2 desc
  limit 500
$$;
revoke all on function public.chart_window_counts(timestamptz, timestamptz) from public;
grant execute on function public.chart_window_counts(timestamptz, timestamptz) to anon, authenticated, service_role;
