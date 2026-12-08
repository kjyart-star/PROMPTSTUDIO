-- 좋아요 구조 개편(2026-12-08, 운영 적용 이름: song_likes_and_toggle_like_rpc + toggle_like_rpc_final)
-- 곡(song_history) 좋아요는 song_likes(사용자·곡 유니크), 앨범 트랙은 기존 likes 표.
-- 카운트는 toggle_like RPC(security definer)가 같은 문장 안에서 원자 증감. song_history.liked 컬럼은 스튜디오 즐겨찾기용으로 그대로 둔다.
CREATE TABLE IF NOT EXISTS public.song_likes (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  song_id uuid NOT NULL REFERENCES public.song_history(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, song_id)
);
CREATE INDEX IF NOT EXISTS idx_song_likes_song ON public.song_likes (song_id);
ALTER TABLE public.song_likes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own song likes select" ON public.song_likes;
CREATE POLICY "own song likes select" ON public.song_likes FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "own song likes insert" ON public.song_likes;
CREATE POLICY "own song likes insert" ON public.song_likes FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "own song likes delete" ON public.song_likes;
CREATE POLICY "own song likes delete" ON public.song_likes FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

-- 기존 「내가 좋아요한 곡」은 새 표로 옮겨 화면이 그대로 보이게 한다(like_count 는 건드리지 않음).
INSERT INTO public.song_likes (user_id, song_id)
SELECT s.user_id, s.id FROM public.song_history s
WHERE s.liked = true AND s.user_id IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = s.user_id)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.toggle_like(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid uuid := auth.uid();
  n bigint;
  rc int;
  is_song boolean;
  now_liked boolean;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING errcode = '28000';
  END IF;

  SELECT true INTO is_song FROM public.song_history s
   WHERE s.id = p_id AND (s.is_published = true OR s.user_id = uid);

  IF is_song THEN
    DELETE FROM public.song_likes WHERE user_id = uid AND song_id = p_id;
    GET DIAGNOSTICS rc = ROW_COUNT;
    IF rc > 0 THEN
      now_liked := false;
    ELSE
      INSERT INTO public.song_likes (user_id, song_id) VALUES (uid, p_id) ON CONFLICT DO NOTHING;
      GET DIAGNOSTICS rc = ROW_COUNT;
      now_liked := true;
    END IF;
    IF rc > 0 THEN
      UPDATE public.song_history s
         SET form = jsonb_set(
               coalesce(s.form, '{}'::jsonb), '{like_count}',
               to_jsonb(greatest(0::bigint,
                 (CASE WHEN coalesce(s.form->>'like_count', '') ~ '^[0-9]+$' THEN (s.form->>'like_count')::bigint
                       WHEN s.liked THEN 1 ELSE 0 END)
                 + (CASE WHEN now_liked THEN 1 ELSE -1 END))))
       WHERE s.id = p_id
       RETURNING (s.form->>'like_count')::bigint INTO n;
    ELSE
      SELECT CASE WHEN coalesce(s.form->>'like_count', '') ~ '^[0-9]+$' THEN (s.form->>'like_count')::bigint WHEN s.liked THEN 1 ELSE 0 END
        INTO n FROM public.song_history s WHERE s.id = p_id;
    END IF;
    RETURN jsonb_build_object('liked', now_liked, 'like_count', coalesce(n, 0));
  END IF;

  -- 앨범 트랙: likes 표(트리거 update_like_counts 가 tracks.like_count 를 원자 증감)
  PERFORM 1 FROM public.tracks t WHERE t.id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING errcode = 'P0002';
  END IF;
  DELETE FROM public.likes WHERE user_id = uid AND track_id = p_id;
  GET DIAGNOSTICS rc = ROW_COUNT;
  IF rc > 0 THEN
    now_liked := false;
  ELSE
    INSERT INTO public.likes (user_id, track_id) VALUES (uid, p_id) ON CONFLICT DO NOTHING;
    now_liked := true;
  END IF;
  SELECT t.like_count INTO n FROM public.tracks t WHERE t.id = p_id;
  RETURN jsonb_build_object('liked', now_liked, 'like_count', coalesce(n, 0));
END $$;

REVOKE ALL ON FUNCTION public.toggle_like(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_like(uuid) TO authenticated;
