-- 쿠키뮤직 곡 도구(APIPASS 수노) 단가 — 2026-12-10 대표 지시(우리 기준으로 책정)로 적용.
-- 단가: 모든 수노 기능 3 CR (credits=3000 밀리크레딧, cost_krw=87). 원가 $0.06/회 — apipass.dev/features/suno (2026-12-10 확인).
-- 산식: ceil(0.06×1450×2÷80)=3. doremi(곡 생성 5cr≈₩160)에 마진 2배 기준 안에서 가장 가깝게.
-- D1 은 compound SELECT(UNION) 항 수 제한이 있어 한 줄씩 넣는다.

INSERT INTO credit_prices (service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
SELECT 'cookiemusic', 'music.extend', '곡 연장 (1회)', 3000, 1, CAST(strftime('%s','now') AS INTEGER), 87, NULL
WHERE NOT EXISTS (SELECT 1 FROM credit_prices WHERE service_id = 'cookiemusic' AND action = 'music.extend');

INSERT INTO credit_prices (service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
SELECT 'cookiemusic', 'music.replace', '구간 다시 만들기 (1회)', 3000, 1, CAST(strftime('%s','now') AS INTEGER), 87, NULL
WHERE NOT EXISTS (SELECT 1 FROM credit_prices WHERE service_id = 'cookiemusic' AND action = 'music.replace');

INSERT INTO credit_prices (service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
SELECT 'cookiemusic', 'music.remix', '스타일 바꾸기 (1회)', 3000, 1, CAST(strftime('%s','now') AS INTEGER), 87, NULL
WHERE NOT EXISTS (SELECT 1 FROM credit_prices WHERE service_id = 'cookiemusic' AND action = 'music.remix');

INSERT INTO credit_prices (service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
SELECT 'cookiemusic', 'music.add_vocals', '보컬 추가 (1회)', 3000, 1, CAST(strftime('%s','now') AS INTEGER), 87, NULL
WHERE NOT EXISTS (SELECT 1 FROM credit_prices WHERE service_id = 'cookiemusic' AND action = 'music.add_vocals');

INSERT INTO credit_prices (service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
SELECT 'cookiemusic', 'music.add_instrumental', '반주 추가 (1회)', 3000, 1, CAST(strftime('%s','now') AS INTEGER), 87, NULL
WHERE NOT EXISTS (SELECT 1 FROM credit_prices WHERE service_id = 'cookiemusic' AND action = 'music.add_instrumental');

INSERT INTO credit_prices (service_id, action, label, credits, enabled, updated_at, cost_krw, nexus_credits)
SELECT 'cookiemusic', 'music.midi', 'MIDI 받기 (1회)', 3000, 1, CAST(strftime('%s','now') AS INTEGER), 87, NULL
WHERE NOT EXISTS (SELECT 1 FROM credit_prices WHERE service_id = 'cookiemusic' AND action = 'music.midi');

UPDATE credit_prices
SET credits = 3000, cost_krw = 87, updated_at = CAST(strftime('%s','now') AS INTEGER)
WHERE service_id = 'cookiemusic' AND action IN ('music.generate', 'music.cover', 'music.stem2');
