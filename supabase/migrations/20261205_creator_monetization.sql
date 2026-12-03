-- 크리에이터 수익 구조(2026-12-05) — 추가만 한다. 기존 표의 행·정책은 건드리지 않는다.
-- 결제·정산은 아직 열리지 않았다. 이 파일은 「올리기·유효 재생 기록·신고·사전 신청」 기록 바닥만 만든다.

-- 1) 유효 재생 원장: 기존 song_play_log 에 열 추가(기존 행은 valid=false 로 남는다 — 정산 기준에 들어가지 않는다)
alter table public.song_play_log add column if not exists valid boolean not null default false;
alter table public.song_play_log add column if not exists played_sec integer;
alter table public.song_play_log add column if not exists suspect text;   -- 의심 사유(owner·same-device·repeat). 값이 있으면 정산·차트에서 뺀다
alter table public.song_play_log add column if not exists ip_hash text;   -- 같은 기기 다계정 판정용(되돌릴 수 없는 해시)
create index if not exists idx_song_play_log_valid_time on public.song_play_log (song_id, played_at desc) where valid;
create index if not exists idx_song_play_log_listener_day on public.song_play_log (song_id, listener, played_at desc) where valid;

-- 2) 외부 업로드 곡 기록(같은 파일 중복 차단·하루 업로드 수 제한). 쓰기는 서버(서비스 키)만.
create table if not exists public.creator_uploads (
  song_id      uuid primary key references public.song_history(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  sha256       text not null,
  size_bytes   bigint not null,
  duration_sec integer not null,
  consent_at   timestamptz not null default now(),
  created_at   timestamptz not null default now()
);
create unique index if not exists uq_creator_uploads_sha on public.creator_uploads (sha256);
create index if not exists idx_creator_uploads_user_time on public.creator_uploads (user_id, created_at desc);
alter table public.creator_uploads enable row level security;
drop policy if exists "own creator uploads" on public.creator_uploads;
create policy "own creator uploads" on public.creator_uploads for select using ((select auth.uid()) = user_id);

-- 3) 신고 — 서버(서비스 키)만 쓰고 읽는다(정책 없음). 같은 사람은 같은 곡을 한 번만 신고한다.
create table if not exists public.song_reports (
  id         bigserial primary key,
  song_id    uuid not null references public.song_history(id) on delete cascade,
  reporter   uuid not null references auth.users(id) on delete cascade,
  reason     text not null,
  created_at timestamptz not null default now(),
  unique (song_id, reporter)
);
alter table public.song_reports enable row level security;

-- 4) 멤버십·요금제 사전 신청 — 본인 것만 읽고 쓴다
create table if not exists public.membership_waitlist (
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('listener', 'creator')),
  created_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.membership_waitlist enable row level security;
drop policy if exists "own waitlist read" on public.membership_waitlist;
create policy "own waitlist read" on public.membership_waitlist for select using ((select auth.uid()) = user_id);
drop policy if exists "own waitlist insert" on public.membership_waitlist;
create policy "own waitlist insert" on public.membership_waitlist for insert with check ((select auth.uid()) = user_id);

-- 5) 내 곡의 일별 유효 재생·청취자 수(로그인한 본인 곡만 — auth.uid() 로 거른다). 한국 시각 기준 날짜.
create or replace function public.creator_valid_stats(p_days integer default 30)
returns table (day date, song_id uuid, valid_plays bigint, listeners bigint)
language sql
stable
security definer
set search_path = public
as $$
  select (l.played_at at time zone 'Asia/Seoul')::date, l.song_id, count(*)::bigint, count(distinct l.listener)::bigint
  from public.song_play_log l
  join public.song_history s on s.id = l.song_id
  where s.user_id = auth.uid()
    and l.valid and l.suspect is null
    and l.played_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90))
  group by 1, 2
$$;
revoke all on function public.creator_valid_stats(integer) from public, anon;
grant execute on function public.creator_valid_stats(integer) to authenticated;

-- 6) 같은 기간 전체 유효 재생 수(내 비율 계산용 — 개수 하나만 나간다)
create or replace function public.platform_valid_plays(p_days integer default 30)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::bigint from public.song_play_log l
  where l.valid and l.suspect is null and l.played_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90))
$$;
revoke all on function public.platform_valid_plays(integer) from public, anon;
grant execute on function public.platform_valid_plays(integer) to authenticated;

-- ───────────── 부정 재생 표시 ─────────────
create index if not exists idx_song_play_log_device on public.song_play_log (song_id, ip_hash, played_at desc) where ip_hash is not null;

-- 차트 집계에서 의심 재생을 뺀다(기존 함수를 같은 모양으로 다시 정의 — suspect 가 null 인 행만 센다)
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
    and l.suspect is null
  group by l.song_id
  order by 2 desc
  limit 500
$$;
revoke all on function public.chart_window_counts(timestamptz, timestamptz) from public;
grant execute on function public.chart_window_counts(timestamptz, timestamptz) to anon, authenticated, service_role;

-- ───────────── 업로드 심사 원장 ─────────────
-- 모든 판정(통과·반려·보류·신고 숨김·이의)을 한 줄씩 쌓는다. 읽기는 본인 것만, 쓰기는 서버(서비스 키)만.
create table if not exists public.upload_reviews (
  id         bigserial primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  song_id    uuid references public.song_history(id) on delete set null,
  title      text not null,
  audio_path text,                                  -- 반려된 파일(이의 제기용으로 비공개 저장소에 남는다)
  sha256     text,
  verdict    text not null check (verdict in ('pass', 'reject', 'hold', 'hidden', 'appeal', 'admin_approve', 'admin_reject', 'restore')),
  reasons    jsonb not null default '[]'::jsonb,    -- [{code, message}]
  payload    jsonb not null default '{}'::jsonb,    -- 이의 제기 때 다시 만들 곡 정보(제목·가사·카테고리 등)
  appealed   boolean not null default false,        -- 이 줄(반려·숨김)에 이의를 냈는가 — 1회만
  created_at timestamptz not null default now()
);
create index if not exists idx_upload_reviews_user on public.upload_reviews (user_id, created_at desc);
create index if not exists idx_upload_reviews_verdict on public.upload_reviews (verdict, created_at desc);
alter table public.upload_reviews enable row level security;
drop policy if exists "own upload reviews" on public.upload_reviews;
create policy "own upload reviews" on public.upload_reviews for select using ((select auth.uid()) = user_id);

-- 심사 상태(form.review)는 서버만 바꾼다 — 보류·반려·숨김 곡을 주인이 직접 공개하거나 상태를 고쳐 쓰지 못하게 막는다
create or replace function public.song_history_review_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.form := coalesce(new.form, '{}'::jsonb) - 'review' - 'review_reasons';
    return new;
  end if;
  new.form := coalesce(new.form, '{}'::jsonb) - 'review' - 'review_reasons';
  if old.form ? 'review' then
    new.form := new.form || jsonb_build_object('review', old.form->'review');
  end if;
  if old.form ? 'review_reasons' then
    new.form := new.form || jsonb_build_object('review_reasons', old.form->'review_reasons');
  end if;
  if coalesce(new.form->>'review', '') in ('held', 'rejected', 'hidden') then
    new.is_published := false;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_song_history_review_guard on public.song_history;
create trigger trg_song_history_review_guard before insert or update on public.song_history
  for each row execute function public.song_history_review_guard();

-- ───────────── 설정값(관리자만 고침) ─────────────
create table if not exists public.monetization_settings (
  id         integer primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.monetization_settings enable row level security;   -- 정책 없음: 서버(서비스 키)만 읽고 쓴다
insert into public.monetization_settings (id, data) values (1, '{}'::jsonb) on conflict (id) do nothing;

-- ───────────── 정산 회차·원장(변경 불가) ─────────────
create table if not exists public.settlement_runs (
  id          bigserial primary key,
  month       date not null,                         -- 정산 대상 월의 1일
  pool_krw    bigint,                                -- 설정의 월 정산 재원(null = 미정, 비율만)
  rate        numeric,                               -- 창작자 몫 비율(null = 미정)
  carry_min   bigint,
  total_valid bigint not null default 0,
  mode        text not null check (mode in ('ratio_only', 'event_record', 'mock_pay')),
  anomalies   jsonb not null default '[]'::jsonb,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.settlement_runs enable row level security;   -- 정책 없음: 서버만
create index if not exists idx_settlement_runs_month on public.settlement_runs (month, id desc);

create table if not exists public.settlement_ledger (
  id             bigserial primary key,
  run_id         bigint not null references public.settlement_runs(id),
  month          date not null,
  creator_id     uuid not null references auth.users(id),
  song_id        uuid references public.song_history(id) on delete set null,   -- null = 창작자 합계 줄
  kind           text not null check (kind in ('song', 'creator')),
  valid_plays    bigint not null,
  ratio          numeric not null,                   -- 전체 유효 재생 중 비율(0~1)
  gross_krw      bigint not null default 0,
  carry_in_krw   bigint not null default 0,
  withholding_krw bigint not null default 0,         -- 원천징수 3.3% 계산 칸(계산만, 납부·신고 아님)
  net_krw        bigint not null default 0,
  status         text not null check (status in ('ratio_only', 'event_record', 'carryover', 'payout_pending')),
  created_at     timestamptz not null default now()
);
create index if not exists idx_settlement_ledger_creator on public.settlement_ledger (creator_id, month desc, run_id desc);
alter table public.settlement_ledger enable row level security;
drop policy if exists "own settlement rows" on public.settlement_ledger;
create policy "own settlement rows" on public.settlement_ledger for select using ((select auth.uid()) = creator_id);

create or replace function public.settlement_immutable()
returns trigger language plpgsql as $$
begin
  raise exception '정산 원장은 고칠 수 없습니다. 다시 계산하면 새 회차로 기록됩니다.';
end;
$$;
drop trigger if exists trg_settlement_runs_immutable on public.settlement_runs;
create trigger trg_settlement_runs_immutable before update or delete on public.settlement_runs for each row execute function public.settlement_immutable();
drop trigger if exists trg_settlement_ledger_immutable on public.settlement_ledger;
create trigger trg_settlement_ledger_immutable before update or delete on public.settlement_ledger for each row execute function public.settlement_immutable();

-- 정산 입력: 한 달 곡별 유효 재생·청취자 수·최대 하루 재생·한 청취자 최대 재생(편중 경보용). 서비스 키만 부를 수 있다.
create or replace function public.settlement_inputs(p_from timestamptz, p_to timestamptz)
returns table (creator_id uuid, song_id uuid, valid_plays bigint, listeners bigint, max_day_plays bigint, active_days bigint, top_listener_plays bigint)
language sql
stable
security definer
set search_path = public
as $$
  with v as (
    select l.song_id, l.listener, (l.played_at at time zone 'Asia/Seoul')::date as d
    from public.song_play_log l
    where l.valid and l.suspect is null and l.played_at >= p_from and l.played_at < p_to
  ), per_day as (select song_id, d, count(*) c from v group by 1, 2),
  per_listener as (select song_id, listener, count(*) c from v group by 1, 2)
  select s.user_id, v2.song_id, v2.plays, v2.listeners, pd.maxd, pd.days, pl.topl
  from (select song_id, count(*)::bigint plays, count(distinct listener)::bigint listeners from v group by 1) v2
  join public.song_history s on s.id = v2.song_id
  join (select song_id, max(c)::bigint maxd, count(*)::bigint days from per_day group by 1) pd on pd.song_id = v2.song_id
  join (select song_id, max(c)::bigint topl from per_listener group by 1) pl on pl.song_id = v2.song_id
$$;
revoke all on function public.settlement_inputs(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.settlement_inputs(timestamptz, timestamptz) to service_role;
