-- 생년월일 저장 동시 요청 잠금(추가형). 한 계정당 한 행, 서버(service role)만 쓴다.
CREATE TABLE IF NOT EXISTS public.user_legal_lock (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.user_legal_lock ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_legal_lock FROM anon, authenticated;
