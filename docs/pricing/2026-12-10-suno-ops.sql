-- 쿠키뮤직 곡 도구(APIPASS 수노) 단가 등록 — 2026-12-10. **실행하지 않은 초안**: 대표 확인 뒤 한 번만 실행한다.
-- 단가: 모든 수노 기능 3 CR (credits=3000 밀리크레딧, cost_krw=87). 원가 $0.06/회 — apipass.dev/features/suno (2026-12-10 확인).
-- 행 형식(2026-12-10 운영 D1 읽기 확인): credit_prices(service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
--   예) cookiemusic | music.stem2 | 스템 분리 (보컬/악기) | 3000 | 1 | <unix초> | 87 | NULL
-- 실행(쓰기라 운영 D1 훅이 막는다 — 대표 승인 뒤 D1_EXPLAINED=1 을 붙여서):
--   npx wrangler d1 execute cookieplay-platform --remote --config ".../workers/admin-api/wrangler.toml" --file docs/pricing/2026-12-10-suno-ops.sql
-- 대상 행이 몇 줄뿐이라 읽기·쓰기 행 수는 무시할 수준이다(PK/UNIQUE 조회). 실행 뒤 npm run check:credits 로 대조.

-- 1) 새 곡 도구 6줄 (이미 있으면 건너뜀)
INSERT INTO credit_prices (service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
SELECT 'cookiemusic', v.action, v.label, 3000, 1, CAST(strftime('%s','now') AS INTEGER), 87, NULL
FROM (
  SELECT 'music.extend' AS action, '곡 연장 (1회)' AS label
  UNION ALL SELECT 'music.replace', '구간 다시 만들기 (1회)'
  UNION ALL SELECT 'music.remix', '스타일 바꾸기 (1회)'
  UNION ALL SELECT 'music.add_vocals', '보컬 추가 (1회)'
  UNION ALL SELECT 'music.add_instrumental', '반주 추가 (1회)'
  UNION ALL SELECT 'music.midi', 'MIDI 받기 (1회)'
) v
WHERE NOT EXISTS (SELECT 1 FROM credit_prices c WHERE c.service_id = 'cookiemusic' AND c.action = v.action);

-- 2) 기존 수노 3줄도 3 CR 로 (생성 8→3, 커버 8→3, 스템 3 유지)
UPDATE credit_prices
SET credits = 3000, cost_krw = 87, updated_at = CAST(strftime('%s','now') AS INTEGER)
WHERE service_id = 'cookiemusic' AND action IN ('music.generate', 'music.cover', 'music.stem2');

-- 확인(읽기)
SELECT action, label, credits, cost_krw, enabled FROM credit_prices WHERE service_id = 'cookiemusic' AND action LIKE 'music.%' ORDER BY action;
