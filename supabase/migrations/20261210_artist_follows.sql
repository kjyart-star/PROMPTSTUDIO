-- 아티스트 팔로우(2026-12-10) — 추가만. 화면의 팔로워 수는 이 표의 집계값만 쓴다(수동 입력·localStorage 숫자 폐기).
-- artist_id 는 사용자 프로필 id 또는 artists 표 id 어느 쪽이든 가리킨다(두 종류의 아티스트 페이지가 있어 FK 를 걸지 않고 함수에서 존재를 확인한다).
-- 적용은 대표 승인 뒤 한 번에. 되돌리기: drop function / drop table (아래 주석 참고).
create table if not exists public.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  artist_id   uuid not null,
  created_at  timestamptz not null default now(),
  primary key (follower_id, artist_id)
);
create index if not exists idx_follows_artist on public.follows (artist_id);

alter table public.follows enable row level security;
-- 본인이 한 팔로우만 읽고 넣고 지울 수 있다. 팔로워 수는 아래 security definer 함수가 집계값만 내보낸다.
drop policy if exists "own follows select" on public.follows;
create policy "own follows select" on public.follows for select to authenticated using (follower_id = (select auth.uid()));
drop policy if exists "own follows insert" on public.follows;
create policy "own follows insert" on public.follows for insert to authenticated with check (follower_id = (select auth.uid()));
drop policy if exists "own follows delete" on public.follows;
create policy "own follows delete" on public.follows for delete to authenticated using (follower_id = (select auth.uid()));

-- 팔로우 토글. 자기 자신은 팔로우할 수 없고, 없는 아티스트는 P0002.
create or replace function public.toggle_follow(p_artist uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  rc int;
  now_following boolean;
  n bigint;
begin
  if uid is null then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
  if p_artist = uid then
    raise exception 'self_follow' using errcode = '22023';
  end if;
  if not (exists (select 1 from public.profiles where id = p_artist) or exists (select 1 from public.artists where id = p_artist)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  delete from public.follows where follower_id = uid and artist_id = p_artist;
  get diagnostics rc = row_count;
  if rc > 0 then
    now_following := false;
  else
    insert into public.follows (follower_id, artist_id) values (uid, p_artist) on conflict do nothing;
    now_following := true;
  end if;
  select count(*) into n from public.follows where artist_id = p_artist;
  return jsonb_build_object('following', now_following, 'follower_count', n);
end $$;
revoke all on function public.toggle_follow(uuid) from public, anon;
grant execute on function public.toggle_follow(uuid) to authenticated;

-- 팔로워 수(누구나) + 내가 팔로우 중인지(로그인 시). 집계값만 내보낸다.
create or replace function public.follow_state(p_artist uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'follower_count', (select count(*) from public.follows where artist_id = p_artist),
    'following', coalesce((select true from public.follows where artist_id = p_artist and follower_id = auth.uid()), false)
  );
$$;
revoke all on function public.follow_state(uuid) from public;
grant execute on function public.follow_state(uuid) to anon, authenticated;

-- 월 청취자 = 최근 30일 유효 재생(song_play_log.valid, 의심 표시 없음)을 한 서로 다른 청취자 수.
-- 아티스트의 공개 곡(만든 사람이거나 채널 주인)만 센다. 재생 기록이 없으면 0 — 화면은 0 이면 표시하지 않는다.
create or replace function public.artist_monthly_listeners(p_artist uuid)
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(distinct l.listener)::bigint
  from public.song_play_log l
  join public.song_history s on s.id = l.song_id
  where l.valid and l.suspect is null
    and l.played_at >= now() - interval '30 days'
    and s.is_published = true and s.trashed_at is null
    and (s.user_id = p_artist or s.channel_id = p_artist::text);
$$;
revoke all on function public.artist_monthly_listeners(uuid) from public;
grant execute on function public.artist_monthly_listeners(uuid) to anon, authenticated;

-- 되돌리기: drop function public.artist_monthly_listeners(uuid); drop function public.follow_state(uuid);
--           drop function public.toggle_follow(uuid); drop table public.follows;
