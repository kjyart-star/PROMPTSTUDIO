-- 쿠키뮤직 수익 시스템 0원 보완 ② (2026-12-06) — 추가만. 기존 행·정책·함수는 건드리지 않는다.
-- 신고 기각 기록 / 권리자 통지·재개 흐름 / 음원 지문(우리 곡끼리 재업로드 탐지)

-- 1) 신고 결과 표시 — 관리자가 기각한 신고(허위)는 신고자 가중에 쓴다. 기존 행은 null.
alter table public.song_reports add column if not exists outcome text check (outcome in ('upheld', 'dismissed'));
create index if not exists idx_song_reports_outcome on public.song_reports (reporter) where outcome = 'dismissed';

-- 2) 권리자 통지(전 서비스 공통 /rights 양식과 같은 항목). 읽기·쓰기 모두 서버(서비스 키)만 — 정책 없음.
create table if not exists public.rights_notices (
  id             bigserial primary key,
  song_id        uuid references public.song_history(id) on delete set null,
  owner_id       uuid references auth.users(id) on delete set null,
  kind           text not null default 'copyright' check (kind in ('copyright', 'privacy')),
  claimant_name  text not null,
  claimant_contact text not null,
  target_url     text not null,
  basis          text not null,                         -- 권리 근거
  description    text not null,                         -- 침해 설명
  declaration    boolean not null check (declaration),  -- 「사실과 다르면 책임진다」 확인
  status         text not null default 'received' check (status in ('received', 'hidden', 'counter', 'suit', 'restored', 'confirmed', 'closed')),
  was_published  boolean not null default false,        -- 숨기기 전 공개 상태(재개 때 되돌린다)
  counter_text   text,                                  -- 올린 사람의 재개 요구(권리 소명·진술)
  counter_at     timestamptz,
  restore_on     date,                                  -- 자동 재개 예정일(소송 제기 통지가 없으면)
  resolved_at    timestamptz,
  resolved_by    uuid references auth.users(id) on delete set null,
  resolve_note   text,
  ip_hash        text,
  created_at     timestamptz not null default now()
);
create index if not exists idx_rights_notices_status on public.rights_notices (status, created_at desc);
create index if not exists idx_rights_notices_owner on public.rights_notices (owner_id, created_at desc);
create index if not exists idx_rights_notices_restore on public.rights_notices (restore_on) where status = 'counter';
alter table public.rights_notices enable row level security;

-- 통지 원장(변경 불가) — 모든 단계를 남긴다. 반복 침해 횟수는 여기와 notices 의 confirmed 로 센다.
create table if not exists public.rights_notice_events (
  id         bigserial primary key,
  notice_id  bigint not null references public.rights_notices(id),
  event      text not null,                              -- received·hidden·counter·auto_restored·restored·suit·confirmed·closed
  note       text,
  actor      uuid references auth.users(id) on delete set null,   -- null = 규칙(자동) 또는 권리자
  created_at timestamptz not null default now()
);
create index if not exists idx_rights_notice_events_notice on public.rights_notice_events (notice_id, id);
alter table public.rights_notice_events enable row level security;
create or replace function public.rights_events_immutable()
returns trigger language plpgsql as $$
begin
  raise exception '권리자 통지 원장은 고칠 수 없습니다.';
end;
$$;
drop trigger if exists trg_rights_events_immutable on public.rights_notice_events;
create trigger trg_rights_events_immutable before update or delete on public.rights_notice_events for each row execute function public.rights_events_immutable();

-- 3) 음원 지문 — 우리 곡끼리 같은 녹음 재업로드 탐지(자체 구현: 봉우리 짝 해시).
--    fp[i] 는 24비트 해시, tm[i] 는 그 앵커의 프레임 번호(같은 순서). 곡당 최대 약 1,500개(수 KB).
create table if not exists public.song_fingerprints (
  song_id    uuid primary key references public.song_history(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  fp         integer[] not null,
  tm         integer[] not null,
  n          integer not null,
  verified   boolean not null default false,            -- 서버가 파일에서 다시 계산해 대조했는가(wav)
  created_at timestamptz not null default now()
);
create index if not exists idx_song_fingerprints_fp on public.song_fingerprints using gin (fp);
create index if not exists idx_song_fingerprints_user on public.song_fingerprints (user_id);
alter table public.song_fingerprints enable row level security;   -- 정책 없음: 서버만

-- 후보 찾기: 해시가 겹치는 곡을 겹침 수와 함께(서비스 키만). 시간차 확인은 앱이 후보 몇 곡만 받아 계산한다.
create or replace function public.fingerprint_candidates(p_fp integer[], p_limit integer default 10)
returns table (song_id uuid, user_id uuid, overlap integer, n integer)
language sql
stable
security definer
set search_path = public
as $$
  select f.song_id, f.user_id,
         (select count(*)::integer from unnest(f.fp) x where x = any(p_fp)) as overlap,
         f.n
  from public.song_fingerprints f
  where f.fp && p_fp
  order by 3 desc
  limit least(greatest(coalesce(p_limit, 10), 1), 50)
$$;
revoke all on function public.fingerprint_candidates(integer[], integer) from public, anon, authenticated;
grant execute on function public.fingerprint_candidates(integer[], integer) to service_role;
