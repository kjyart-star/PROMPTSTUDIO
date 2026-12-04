-- 환불 대기 기록 — 추가만 한다(기존 테이블·행은 건드리지 않는다).
-- 선차감한 크레딧을 돌려주려다 실패했을 때(스위트 워커 장애·토큰 문제) 한 줄 남기고, 자동으로 다시 시도한다.
-- 사용자는 자기 줄만 읽고 넣고 갱신할 수 있다(남의 환불·남의 크레딧에는 영향이 없다). 관리자는 서비스 키로 전체를 본다:
--   select * from public.refund_pending where resolved_at is null order by created_at;
create table if not exists public.refund_pending (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  ledger_id   text not null unique,       -- 스위트 원장의 차감 id(같은 차감은 한 줄만)
  action      text not null,              -- music.generate · music.cover · music.stem2 · lyrics
  ref         text,                       -- 곡 기록 id 등
  reason      text not null,
  detail      jsonb,                      -- 공급사 실패 원문 요약 등(키·개인정보 제외)
  attempts    int not null default 1,
  last_error  text,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists idx_refund_pending_open on public.refund_pending (created_at) where resolved_at is null;
alter table public.refund_pending enable row level security;
drop policy if exists refund_pending_select_own on public.refund_pending;
create policy refund_pending_select_own on public.refund_pending for select to authenticated using (user_id = auth.uid());
drop policy if exists refund_pending_insert_own on public.refund_pending;
create policy refund_pending_insert_own on public.refund_pending for insert to authenticated with check (user_id = auth.uid());
drop policy if exists refund_pending_update_own on public.refund_pending;
create policy refund_pending_update_own on public.refund_pending for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
