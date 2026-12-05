-- 가사 싱크 의무화(2026-12-05 대표 결정, 미적용 — 운영 DB 적용은 메인이 판단)
-- 가사가 있는 곡은 시간표 없이는 어떤 역할로도 공개되지 않는다. 24시간 뒤 싱크 없이 공개(lrc_sync_skipped)하던 서버 경로는 코드에서 제거했고,
-- 여기서는 DB 규칙에서 service_role 우회를 없앤다: 서버가 쓰더라도 시간표가 있어야 공개되고, 없으면 공개 대기(form.publish_pending)로 바뀐다.
-- 관리자 SQL(postgres·supabase_admin)은 그대로 통과한다. 이미 공개된 곡(lrc_sync_skipped·lrc_auto_fail 로 공개된 기존 곡 포함)은 건드리지 않는다.
-- 규칙은 src/lib/lyricsSync/publishGate.ts 와 같다.
create or replace function public.song_history_publish_gate()
returns trigger
language plpgsql
-- security invoker(기본): current_user 가 요청한 역할(authenticated·anon·service_role·postgres)이어야 우회 판단이 맞다
set search_path = public
as $$
declare
  lyr text;
  n int;
  synced boolean;
begin
  -- 관리자 SQL 만 우회한다(service_role 도 시간표 규칙을 지킨다)
  if current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;
  if not coalesce(new.is_published, false) then
    return new;
  end if;
  if tg_op = 'UPDATE' and coalesce(old.is_published, false) then
    return new; -- 이미 공개된 곡(백필된 기존 곡 포함)은 건드리지 않는다
  end if;

  synced := (
      new.form->>'lrc_by' = 'user'
      and jsonb_typeof(new.form->'lrc') = 'array'
      and jsonb_array_length(new.form->'lrc') >= 2
    ) or (
      coalesce(new.form->>'lrc_auto_v', '') ~ '^[0-9]+$'
      and (new.form->>'lrc_auto_v')::int >= 3
      and jsonb_typeof(new.form->'lrc_auto') = 'array'
      and jsonb_array_length(new.form->'lrc_auto') >= 2
    );
  if synced then
    if new.form ? 'publish_pending' then
      new.form := new.form - 'publish_pending';
    end if;
    return new;
  end if;

  lyr := coalesce(nullif(trim(new.lyrics), ''), nullif(trim(new.form->>'lyrics'), ''), nullif(trim(new.form->>'prompt'), ''), '');
  if lyr ~ '\[[0-9]{1,3}:[0-9]{2}' then
    return new; -- 시간 표시가 든 가사(LRC)는 그 자체가 시간표
  end if;
  select count(*) into n
    from regexp_split_to_table(lyr, E'\n') as l
    where trim(l) <> '' and trim(l) !~ '^[\[\(].*[\]\)]$';
  if n < 2 then
    return new; -- 경음악·가사 없음
  end if;

  new.is_published := false;
  new.form := coalesce(new.form, '{}'::jsonb)
    || jsonb_build_object('publish_pending', coalesce(
         case when tg_op = 'UPDATE' then old.form->'publish_pending' end,
         jsonb_build_object('at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
  return new;
end;
$$;

-- 트리거 자체는 20261102_song_publish_gate.sql 에서 만들어 둔 그대로 쓴다(함수만 교체).
