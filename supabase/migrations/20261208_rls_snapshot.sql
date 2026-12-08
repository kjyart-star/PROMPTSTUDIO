-- RLS 스냅샷(2026-12-08, 운영 DB 현행을 그대로 재현). 새 프로젝트 복구·정책 변경 추적용.
-- 멱등: 정책은 DROP IF EXISTS 후 CREATE. storage.objects 정책은 storage 소유자 권한 필요(대시보드 SQL 편집기).
-- 같은 날 lock_system_settings_and_tracks_bucket_limit 적용 후의 상태(system_settings 정책 없음, tracks 200MB).

-- 1) RLS 켜기
ALTER TABLE public.account_sanctions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chart_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creator_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matte_studio_allowed_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_waitlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monetization_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.play_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refund_pending ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rights_notice_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rights_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_finalizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlement_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.song_fingerprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.song_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.song_history_form_backup_20261101 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.song_lrc_auto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.song_lrc_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.song_play_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.song_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.studio_usage_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upload_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_guides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_legal_lock ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_playlists ENABLE ROW LEVEL SECURITY;

-- 2) public 정책
DROP POLICY IF EXISTS "own sanctions" ON public.account_sanctions;
CREATE POLICY "own sanctions" ON public.account_sanctions AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.uid() AS uid) = user_id));

DROP POLICY IF EXISTS "admin write albums" ON public.albums;
CREATE POLICY "admin write albums" ON public.albums AS PERMISSIVE FOR ALL TO public
  USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "public read published albums" ON public.albums;
CREATE POLICY "public read published albums" ON public.albums AS PERMISSIVE FOR SELECT TO public
  USING (((status = 'published'::text) OR is_admin()));

DROP POLICY IF EXISTS "관리자만 공지 쓰기" ON public.announcements;
CREATE POLICY "관리자만 공지 쓰기" ON public.announcements AS PERMISSIVE FOR ALL TO public
  USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "누구나 공지 읽기" ON public.announcements;
CREATE POLICY "누구나 공지 읽기" ON public.announcements AS PERMISSIVE FOR SELECT TO public
  USING (true);

DROP POLICY IF EXISTS "admin write artists" ON public.artists;
CREATE POLICY "admin write artists" ON public.artists AS PERMISSIVE FOR ALL TO public
  USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "public read artists" ON public.artists;
CREATE POLICY "public read artists" ON public.artists AS PERMISSIVE FOR SELECT TO public
  USING (true);

DROP POLICY IF EXISTS "admin write charts" ON public.chart_snapshots;
CREATE POLICY "admin write charts" ON public.chart_snapshots AS PERMISSIVE FOR ALL TO public
  USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "public read charts" ON public.chart_snapshots;
CREATE POLICY "public read charts" ON public.chart_snapshots AS PERMISSIVE FOR SELECT TO public
  USING (true);

DROP POLICY IF EXISTS "community comments public read" ON public.community_comments;
CREATE POLICY "community comments public read" ON public.community_comments AS PERMISSIVE FOR SELECT TO public
  USING ((status = 'visible'::text));
DROP POLICY IF EXISTS "community posts public read" ON public.community_posts;
CREATE POLICY "community posts public read" ON public.community_posts AS PERMISSIVE FOR SELECT TO public
  USING ((status = 'visible'::text));

DROP POLICY IF EXISTS "own creator uploads" ON public.creator_uploads;
CREATE POLICY "own creator uploads" ON public.creator_uploads AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.uid() AS uid) = user_id));

DROP POLICY IF EXISTS "users manage own likes" ON public.likes;
CREATE POLICY "users manage own likes" ON public.likes AS PERMISSIVE FOR ALL TO public
  USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));

DROP POLICY IF EXISTS matte_allowed_delete ON public.matte_studio_allowed_users;
CREATE POLICY matte_allowed_delete ON public.matte_studio_allowed_users AS PERMISSIVE FOR DELETE TO authenticated
  USING (matte_studio_is_admin());
DROP POLICY IF EXISTS matte_allowed_insert ON public.matte_studio_allowed_users;
CREATE POLICY matte_allowed_insert ON public.matte_studio_allowed_users AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (matte_studio_is_admin());
DROP POLICY IF EXISTS matte_allowed_select ON public.matte_studio_allowed_users;
CREATE POLICY matte_allowed_select ON public.matte_studio_allowed_users AS PERMISSIVE FOR SELECT TO authenticated
  USING (((email = lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text))) OR matte_studio_is_admin()));
DROP POLICY IF EXISTS matte_allowed_update ON public.matte_studio_allowed_users;
CREATE POLICY matte_allowed_update ON public.matte_studio_allowed_users AS PERMISSIVE FOR UPDATE TO authenticated
  USING (matte_studio_is_admin()) WITH CHECK (matte_studio_is_admin());

DROP POLICY IF EXISTS "own waitlist insert" ON public.membership_waitlist;
CREATE POLICY "own waitlist insert" ON public.membership_waitlist AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((( SELECT auth.uid() AS uid) = user_id));
DROP POLICY IF EXISTS "own waitlist read" ON public.membership_waitlist;
CREATE POLICY "own waitlist read" ON public.membership_waitlist AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.uid() AS uid) = user_id));

DROP POLICY IF EXISTS "admin read play events" ON public.play_events;
CREATE POLICY "admin read play events" ON public.play_events AS PERMISSIVE FOR SELECT TO public
  USING (is_admin());
DROP POLICY IF EXISTS "anyone insert play events" ON public.play_events;
CREATE POLICY "anyone insert play events" ON public.play_events AS PERMISSIVE FOR INSERT TO public
  WITH CHECK (true);

DROP POLICY IF EXISTS "관리자 프로필 읽기" ON public.profiles;
CREATE POLICY "관리자 프로필 읽기" ON public.profiles AS PERMISSIVE FOR SELECT TO authenticated
  USING (is_admin_user());
DROP POLICY IF EXISTS "본인 프로필 생성" ON public.profiles;
CREATE POLICY "본인 프로필 생성" ON public.profiles AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() = id));
DROP POLICY IF EXISTS "본인 프로필 수정" ON public.profiles;
CREATE POLICY "본인 프로필 수정" ON public.profiles AS PERMISSIVE FOR UPDATE TO authenticated
  USING ((auth.uid() = id)) WITH CHECK ((auth.uid() = id));
DROP POLICY IF EXISTS "본인 프로필 읽기" ON public.profiles;
CREATE POLICY "본인 프로필 읽기" ON public.profiles AS PERMISSIVE FOR SELECT TO authenticated
  USING ((auth.uid() = id));

DROP POLICY IF EXISTS refund_pending_insert_own ON public.refund_pending;
CREATE POLICY refund_pending_insert_own ON public.refund_pending AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK ((user_id = auth.uid()));
DROP POLICY IF EXISTS refund_pending_select_own ON public.refund_pending;
CREATE POLICY refund_pending_select_own ON public.refund_pending AS PERMISSIVE FOR SELECT TO authenticated
  USING ((user_id = auth.uid()));
DROP POLICY IF EXISTS refund_pending_update_own ON public.refund_pending;
CREATE POLICY refund_pending_update_own ON public.refund_pending AS PERMISSIVE FOR UPDATE TO authenticated
  USING ((user_id = auth.uid())) WITH CHECK ((user_id = auth.uid()));

DROP POLICY IF EXISTS "own settlement adjustments" ON public.settlement_adjustments;
CREATE POLICY "own settlement adjustments" ON public.settlement_adjustments AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.uid() AS uid) = creator_id));
DROP POLICY IF EXISTS "own settlement holds" ON public.settlement_holds;
CREATE POLICY "own settlement holds" ON public.settlement_holds AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.uid() AS uid) = creator_id));
DROP POLICY IF EXISTS "own settlement rows" ON public.settlement_ledger;
CREATE POLICY "own settlement rows" ON public.settlement_ledger AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.uid() AS uid) = creator_id));

DROP POLICY IF EXISTS "Users can delete own song history" ON public.song_history;
CREATE POLICY "Users can delete own song history" ON public.song_history AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
DROP POLICY IF EXISTS "Users can insert own song history" ON public.song_history;
CREATE POLICY "Users can insert own song history" ON public.song_history AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
DROP POLICY IF EXISTS "Users can read own or published song history" ON public.song_history;
CREATE POLICY "Users can read own or published song history" ON public.song_history AS PERMISSIVE FOR SELECT TO public
  USING (((is_published = true) OR (auth.uid() = user_id)));
DROP POLICY IF EXISTS "Users can update own song history" ON public.song_history;
CREATE POLICY "Users can update own song history" ON public.song_history AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS song_lrc_auto_read_published ON public.song_lrc_auto;
CREATE POLICY song_lrc_auto_read_published ON public.song_lrc_auto AS PERMISSIVE FOR SELECT TO anon, authenticated
  USING ((EXISTS ( SELECT 1 FROM song_history s WHERE ((s.id = song_lrc_auto.song_id) AND s.is_published))));

DROP POLICY IF EXISTS "관리자만 가이드 쓰기" ON public.system_guides;
CREATE POLICY "관리자만 가이드 쓰기" ON public.system_guides AS PERMISSIVE FOR ALL TO public
  USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "누구나 가이드 읽기" ON public.system_guides;
CREATE POLICY "누구나 가이드 읽기" ON public.system_guides AS PERMISSIVE FOR SELECT TO public
  USING (true);

-- system_settings: 정책 없음(서비스 키 전용). 2026-12-08 에 공개 읽기·로그인 사용자 쓰기 정책을 제거했다.
DROP POLICY IF EXISTS "Allow public read" ON public.system_settings;
DROP POLICY IF EXISTS "Allow authenticated insert" ON public.system_settings;
DROP POLICY IF EXISTS "Allow authenticated update" ON public.system_settings;
DROP POLICY IF EXISTS "Allow authenticated delete" ON public.system_settings;
REVOKE ALL ON public.system_settings FROM anon, authenticated;

DROP POLICY IF EXISTS "admin write tracks" ON public.tracks;
CREATE POLICY "admin write tracks" ON public.tracks AS PERMISSIVE FOR ALL TO public
  USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "public read published tracks" ON public.tracks;
CREATE POLICY "public read published tracks" ON public.tracks AS PERMISSIVE FOR SELECT TO public
  USING ((is_admin() OR ((status = 'published'::text) AND (EXISTS ( SELECT 1 FROM albums WHERE ((albums.id = tracks.album_id) AND (albums.status = 'published'::text)))))));

DROP POLICY IF EXISTS "own upload reviews" ON public.upload_reviews;
CREATE POLICY "own upload reviews" ON public.upload_reviews AS PERMISSIVE FOR SELECT TO public
  USING ((( SELECT auth.uid() AS uid) = user_id));

DROP POLICY IF EXISTS "Users can delete own guides" ON public.user_guides;
CREATE POLICY "Users can delete own guides" ON public.user_guides AS PERMISSIVE FOR DELETE TO public
  USING ((auth.uid() = user_id));
DROP POLICY IF EXISTS "Users can insert own guides" ON public.user_guides;
CREATE POLICY "Users can insert own guides" ON public.user_guides AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((auth.uid() = user_id));
DROP POLICY IF EXISTS "Users can read own guides" ON public.user_guides;
CREATE POLICY "Users can read own guides" ON public.user_guides AS PERMISSIVE FOR SELECT TO public
  USING ((auth.uid() = user_id));
DROP POLICY IF EXISTS "Users can update own guides" ON public.user_guides;
CREATE POLICY "Users can update own guides" ON public.user_guides AS PERMISSIVE FOR UPDATE TO public
  USING ((auth.uid() = user_id));

DROP POLICY IF EXISTS "Public can view published playlists" ON public.user_playlists;
CREATE POLICY "Public can view published playlists" ON public.user_playlists AS PERMISSIVE FOR SELECT TO public
  USING ((is_published = true));
DROP POLICY IF EXISTS "Users can manage own playlists" ON public.user_playlists;
CREATE POLICY "Users can manage own playlists" ON public.user_playlists AS PERMISSIVE FOR ALL TO public
  USING ((auth.uid() = user_id));

-- 3) storage.objects 정책
DROP POLICY IF EXISTS "admin delete system_guides" ON storage.objects;
CREATE POLICY "admin delete system_guides" ON storage.objects AS PERMISSIVE FOR DELETE TO public
  USING (((bucket_id = 'system-guides'::text) AND is_admin()));
DROP POLICY IF EXISTS "admin read tracks bucket" ON storage.objects;
CREATE POLICY "admin read tracks bucket" ON storage.objects AS PERMISSIVE FOR SELECT TO public
  USING (((bucket_id = 'tracks'::text) AND ((auth.uid() = 'cb590d8b-7944-4543-b6fd-ae517de687df'::uuid) OR (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))));
DROP POLICY IF EXISTS "admin update system_guides" ON storage.objects;
CREATE POLICY "admin update system_guides" ON storage.objects AS PERMISSIVE FOR UPDATE TO public
  WITH CHECK (((bucket_id = 'system-guides'::text) AND is_admin()));
DROP POLICY IF EXISTS "admin upload system_guides" ON storage.objects;
CREATE POLICY "admin upload system_guides" ON storage.objects AS PERMISSIVE FOR INSERT TO public
  WITH CHECK (((bucket_id = 'system-guides'::text) AND is_admin()));
DROP POLICY IF EXISTS "admin upload tracks" ON storage.objects;
CREATE POLICY "admin upload tracks" ON storage.objects AS PERMISSIVE FOR INSERT TO public
  WITH CHECK (((bucket_id = 'tracks'::text) AND ((auth.uid() = 'cb590d8b-7944-4543-b6fd-ae517de687df'::uuid) OR (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.is_admin = true)))))));
DROP POLICY IF EXISTS "audio_uploads owner delete" ON storage.objects;
CREATE POLICY "audio_uploads owner delete" ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated
  USING (((bucket_id = 'audio_uploads'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
DROP POLICY IF EXISTS "audio_uploads owner insert" ON storage.objects;
CREATE POLICY "audio_uploads owner insert" ON storage.objects AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((bucket_id = 'audio_uploads'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
DROP POLICY IF EXISTS "audio_uploads owner update" ON storage.objects;
CREATE POLICY "audio_uploads owner update" ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated
  USING (((bucket_id = 'audio_uploads'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
DROP POLICY IF EXISTS "audio_uploads public read" ON storage.objects;
CREATE POLICY "audio_uploads public read" ON storage.objects AS PERMISSIVE FOR SELECT TO public
  USING ((bucket_id = 'audio_uploads'::text));
DROP POLICY IF EXISTS "public read avatars bucket" ON storage.objects;
CREATE POLICY "public read avatars bucket" ON storage.objects AS PERMISSIVE FOR SELECT TO public
  USING ((bucket_id = 'avatars'::text));
DROP POLICY IF EXISTS "public read system_guides bucket" ON storage.objects;
CREATE POLICY "public read system_guides bucket" ON storage.objects AS PERMISSIVE FOR SELECT TO public
  USING ((bucket_id = 'system-guides'::text));
DROP POLICY IF EXISTS "users can delete own avatars" ON storage.objects;
CREATE POLICY "users can delete own avatars" ON storage.objects AS PERMISSIVE FOR DELETE TO public
  USING (((bucket_id = 'avatars'::text) AND (owner = auth.uid())));
DROP POLICY IF EXISTS "users can update own avatars" ON storage.objects;
CREATE POLICY "users can update own avatars" ON storage.objects AS PERMISSIVE FOR UPDATE TO public
  USING (((bucket_id = 'avatars'::text) AND (owner = auth.uid())));
DROP POLICY IF EXISTS "users can upload avatars" ON storage.objects;
CREATE POLICY "users can upload avatars" ON storage.objects AS PERMISSIVE FOR INSERT TO public
  WITH CHECK (((bucket_id = 'avatars'::text) AND (auth.role() = 'authenticated'::text)));

-- 4) 버킷 설정
UPDATE storage.buckets SET public = false, file_size_limit = 209715200, allowed_mime_types = NULL WHERE id = 'tracks';
UPDATE storage.buckets SET public = true, file_size_limit = 52428800,
  allowed_mime_types = '{audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/ogg,audio/flac,image/png,image/jpeg,image/webp}'::text[] WHERE id = 'audio_uploads';
UPDATE storage.buckets SET public = true, file_size_limit = NULL, allowed_mime_types = NULL WHERE id = 'avatars';
UPDATE storage.buckets SET public = true, file_size_limit = NULL, allowed_mime_types = NULL WHERE id = 'system-guides';
