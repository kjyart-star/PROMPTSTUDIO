-- 쿠키뮤직 커뮤니티(크리에이터 라운지) — 새 표만 추가한다(기존 표·행은 건드리지 않는다).
-- 접근 원칙: 모든 쓰기는 서버 라우트(/api/community/*)가 서비스 키로만 한다. 공개 키(anon/authenticated)로는 쓰기 정책이 없어 막힌다.
--   · 읽기: 보이는 글·댓글만 공개 읽기 정책. 좋아요·신고 표는 정책이 없어 공개 키로는 읽기도 쓰기도 불가.
--   · 숫자(좋아요·댓글 수)는 트리거가 맞춘다. 조회수는 서버가 묶어서 한 번에 올린다(community_add_views).

create table if not exists public.community_posts (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null references auth.users(id) on delete cascade,
  category      text not null check (category in ('notice','free','promo','tips')),
  title         text not null check (char_length(title) between 2 and 80),
  body          text not null check (char_length(body) between 1 and 5000),
  song_id       uuid references public.song_history(id) on delete set null, -- 곡 홍보 글에 붙인 내 곡
  wants_feedback boolean not null default false,
  status        text not null default 'visible' check (status in ('visible','hidden','deleted')),
  hidden_reason text,                       -- 'reports' | 'admin'
  like_count    int not null default 0,
  comment_count int not null default 0,
  view_count    int not null default 0,
  report_count  int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_community_posts_list on public.community_posts (status, category, created_at desc);
create index if not exists idx_community_posts_author on public.community_posts (author_id, created_at desc);
create index if not exists idx_community_posts_song on public.community_posts (song_id, created_at desc);

create table if not exists public.community_comments (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid not null references public.community_posts(id) on delete cascade,
  author_id    uuid not null references auth.users(id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 1000),
  status       text not null default 'visible' check (status in ('visible','hidden','deleted')),
  hidden_reason text,
  report_count int not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists idx_community_comments_post on public.community_comments (post_id, created_at);
create index if not exists idx_community_comments_author on public.community_comments (author_id, created_at desc);

create table if not exists public.community_post_likes (
  post_id    uuid not null references public.community_posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists idx_community_post_likes_user on public.community_post_likes (user_id, created_at desc);

create table if not exists public.community_reports (
  id          uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('post','comment')),
  target_id   uuid not null,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason      text not null default '' check (char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  unique (target_type, target_id, reporter_id)
);

alter table public.community_posts enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_post_likes enable row level security;
alter table public.community_reports enable row level security;

-- 읽기만 공개(보이는 것만). 쓰기 정책은 두지 않는다.
drop policy if exists "community posts public read" on public.community_posts;
create policy "community posts public read" on public.community_posts for select using (status = 'visible');
drop policy if exists "community comments public read" on public.community_comments;
create policy "community comments public read" on public.community_comments for select using (status = 'visible');

-- 좋아요·댓글 수 자동 집계
create or replace function public.community_like_count_sync() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.community_posts set like_count = like_count + 1 where id = new.post_id;
  elsif tg_op = 'DELETE' then
    update public.community_posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists trg_community_like_count on public.community_post_likes;
create trigger trg_community_like_count after insert or delete on public.community_post_likes
  for each row execute function public.community_like_count_sync();

create or replace function public.community_comment_count_sync() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'visible' then
    update public.community_posts set comment_count = comment_count + 1 where id = new.post_id;
  elsif tg_op = 'UPDATE' and old.status = 'visible' and new.status <> 'visible' then
    update public.community_posts set comment_count = greatest(comment_count - 1, 0) where id = new.post_id;
  elsif tg_op = 'UPDATE' and old.status <> 'visible' and new.status = 'visible' then
    update public.community_posts set comment_count = comment_count + 1 where id = new.post_id;
  end if;
  return null;
end $$;
drop trigger if exists trg_community_comment_count on public.community_comments;
create trigger trg_community_comment_count after insert or update of status on public.community_comments
  for each row execute function public.community_comment_count_sync();

-- 조회수 묶음 반영: 서버가 모아 둔 (글 id, 늘릴 수) 목록을 한 번에 올린다. 서비스 키로만 실행.
create or replace function public.community_add_views(p_ids uuid[], p_counts int[]) returns void
  language sql security definer set search_path = public as $$
  update public.community_posts p set view_count = p.view_count + least(greatest(v.n, 0), 1000)
  from (select unnest(p_ids) as id, unnest(p_counts) as n) v
  where p.id = v.id
$$;
revoke all on function public.community_add_views(uuid[], int[]) from public, anon, authenticated;
grant execute on function public.community_add_views(uuid[], int[]) to service_role;

-- 공개 키로는 쓰기 권한 자체를 거둔다(정책 부재와 이중 방어). 좋아요·신고 표는 읽기도 거둔다.
revoke insert, update, delete, truncate on public.community_posts, public.community_comments, public.community_post_likes, public.community_reports from anon, authenticated;
revoke select on public.community_post_likes, public.community_reports from anon, authenticated;
