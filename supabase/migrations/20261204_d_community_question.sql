-- 커뮤니티 말머리에 'question'(질문) 추가 — 기존 값·기존 글은 그대로 두고 허용 값만 늘린다.
alter table public.community_posts drop constraint if exists community_posts_category_check;
alter table public.community_posts add constraint community_posts_category_check
  check (category in ('notice','free','promo','tips','question'));
