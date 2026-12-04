-- 쿠키뮤직 수익 시스템 0원 보완 ① (2026-12-06) — 추가만. 기존 행·정책·함수는 건드리지 않는다.
-- 재생 세션·기기 id / 정산 대상 필터 / 이상치 자동 보류·소명 / 확정 회차·조정 줄 / 제재 단계

-- 1) 유효 재생 원장: 기기 해시·세션 시작·출처(홍보 자리 기록용). 앱은 이 열이 없어도 옛 열만으로 기록한다.
alter table public.song_play_log add column if not exists device_hash text;
alter table public.song_play_log add column if not exists session_start timestamptz;
alter table public.song_play_log add column if not exists source text;
create index if not exists idx_song_play_log_device_hash on public.song_play_log (device_hash, played_at desc) where device_hash is not null;
-- 같은 세션 표로 두 번 유효 재생을 만들 수 없다
create unique index if not exists uq_song_play_log_session on public.song_play_log (listener, song_id, session_start) where session_start is not null;
create index if not exists idx_song_play_log_overlap on public.song_play_log (listener, played_at desc) where valid;

-- 2) 계정 제재 단계 기록(0 안내·1 경고·2 제한·3 정지·4 해지). 서버(서비스 키)만 쓴다. 본인 것만 읽는다.
create table if not exists public.account_sanctions (
  id         bigserial primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  level      smallint not null check (level between 0 and 4),
  reason     text not null,
  song_id    uuid references public.song_history(id) on delete set null,
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz,                                   -- null = 기한 없음(해지)
  created_by uuid references auth.users(id) on delete set null,   -- null = 규칙(자동)
  created_at timestamptz not null default now()
);
create index if not exists idx_account_sanctions_user on public.account_sanctions (user_id, created_at desc);
alter table public.account_sanctions enable row level security;
drop policy if exists "own sanctions" on public.account_sanctions;
create policy "own sanctions" on public.account_sanctions for select using ((select auth.uid()) = user_id);

-- 3) 정산 입력 v2 — 정산 대상 필터. 기존 settlement_inputs 는 그대로 둔다.
create or replace function public.settlement_inputs_v2(
  p_from timestamptz, p_to timestamptz,
  p_logged_in_only boolean default true, p_exclude_admin boolean default true, p_upload_only boolean default true
)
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
      and (not p_logged_in_only or l.listener not like 'ip:%')
  ), per_day as (select song_id, d, count(*) c from v group by 1, 2),
  per_listener as (select song_id, listener, count(*) c from v group by 1, 2)
  select s.user_id, v2.song_id, v2.plays, v2.listeners, pd.maxd, pd.days, pl.topl
  from (select song_id, count(*)::bigint plays, count(distinct listener)::bigint listeners from v group by 1) v2
  join public.song_history s on s.id = v2.song_id
  join (select song_id, max(c)::bigint maxd, count(*)::bigint days from per_day group by 1) pd on pd.song_id = v2.song_id
  join (select song_id, max(c)::bigint topl from per_listener group by 1) pl on pl.song_id = v2.song_id
  where s.is_published = true
    and s.trashed_at is null
    and (not p_upload_only or s.form->>'kind' = 'upload')
    and coalesce(s.form->>'review', 'approved') = 'approved'          -- 보류·반려·숨김 곡 제외
    and coalesce(s.form->>'settle_hold', '') <> 'true'                -- 권리 통지·제재로 정산 보류된 곡 제외
    and coalesce(s.form->>'version_of', '') = ''                      -- 같은 곡의 다른 버전(음원 지문)은 원곡 한 곡만 센다
    and not exists (select 1 from public.profiles p where p.id = s.user_id and (p.is_banned = true or (p_exclude_admin and p.is_admin = true)))
    and not exists (select 1 from public.account_sanctions a where a.user_id = s.user_id and a.level >= 3 and (a.ends_at is null or a.ends_at > now()))
$$;
revoke all on function public.settlement_inputs_v2(timestamptz, timestamptz, boolean, boolean, boolean) from public, anon, authenticated;
grant execute on function public.settlement_inputs_v2(timestamptz, timestamptz, boolean, boolean, boolean) to service_role;

-- 4) 이상치 자동 보류·소명. 정산 회차가 이상치를 찾으면 그 창작자의 그달 몫을 보류로 둔다.
create table if not exists public.settlement_holds (
  id           bigserial primary key,
  month        date not null,
  creator_id   uuid not null references auth.users(id) on delete cascade,
  run_id       bigint references public.settlement_runs(id),
  codes        text[] not null default '{}',
  detail       jsonb not null default '[]'::jsonb,
  status       text not null default 'hold' check (status in ('hold', 'appealed', 'released', 'kept')),
  appeal_text  text,
  appeal_due   timestamptz,                                  -- 소명 기한(생성 +14일)
  appeal_at    timestamptz,
  resolved_at  timestamptz,
  resolved_by  uuid references auth.users(id) on delete set null,   -- null = 다음 회차 재계산(자동)
  resolve_note text,
  created_at   timestamptz not null default now(),
  unique (month, creator_id)
);
create index if not exists idx_settlement_holds_status on public.settlement_holds (status, created_at desc);
alter table public.settlement_holds enable row level security;
drop policy if exists "own settlement holds" on public.settlement_holds;
create policy "own settlement holds" on public.settlement_holds for select using ((select auth.uid()) = creator_id);

-- 원장 줄 상태에 'hold' 추가(허용 값을 넓힐 뿐 기존 행은 그대로)
alter table public.settlement_ledger drop constraint if exists settlement_ledger_status_check;
alter table public.settlement_ledger add constraint settlement_ledger_status_check
  check (status in ('ratio_only', 'event_record', 'carryover', 'payout_pending', 'hold'));

-- 5) 확정 회차 1개 + 이후 조정 줄(±). 확정 뒤 재계산해도 정산서는 확정 회차를 보인다.
create table if not exists public.settlement_finalizations (
  month        date primary key,
  run_id       bigint not null references public.settlement_runs(id),
  finalized_by uuid references auth.users(id) on delete set null,
  finalized_at timestamptz not null default now()
);
alter table public.settlement_finalizations enable row level security;     -- 정책 없음: 서버만

create table if not exists public.settlement_adjustments (
  id          bigserial primary key,
  month       date not null,                                 -- 조정 대상 월
  apply_month date not null,                                 -- 반영하는 달(다음 정산)
  creator_id  uuid not null references auth.users(id),
  amount_krw  bigint not null,                               -- ± (확정 뒤 재계산 차액)
  reason      text not null,
  from_run_id bigint references public.settlement_runs(id),
  created_at  timestamptz not null default now(),
  unique (month, creator_id, from_run_id)
);
alter table public.settlement_adjustments enable row level security;
drop policy if exists "own settlement adjustments" on public.settlement_adjustments;
create policy "own settlement adjustments" on public.settlement_adjustments for select using ((select auth.uid()) = creator_id);

drop trigger if exists trg_settlement_final_immutable on public.settlement_finalizations;
create trigger trg_settlement_final_immutable before update or delete on public.settlement_finalizations for each row execute function public.settlement_immutable();
drop trigger if exists trg_settlement_adj_immutable on public.settlement_adjustments;
create trigger trg_settlement_adj_immutable before update or delete on public.settlement_adjustments for each row execute function public.settlement_immutable();
