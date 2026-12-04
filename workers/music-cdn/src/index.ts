/**
 * cookiemusic-cdn — R2 버킷 `cookiemusic-tracks` 의 음원을 공개로 스트리밍한다.
 *
 * GET /<key>  → R2 오브젝트를 스트리밍. Range 헤더를 지키므로 206 부분 응답이 나가고,
 *               브라우저 <audio> 가 통째 다운로드 없이 탐색·재생할 수 있다.
 * 키는 uuid 라 내용이 바뀌지 않는다 → immutable 로 1년 캐시하고 Cache API 에 올려서
 * 반복 재생이 R2 를 다시 때리지 않게 한다.
 */

import { checkTicket, isPublicKey, type GateEnv } from './gate';

interface Env extends GateEnv {
  TRACKS: R2Bucket;
}

/** 허용 오리진 — 운영 도메인과 로컬 개발 서버만 (openai-relay 워커와 같은 규칙) */
const ALLOWED_ORIGIN =
  /^https:\/\/([a-z0-9-]+\.)*cookieplay\.app$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const CACHE_CONTROL = 'public, max-age=31536000, immutable';

/** Cache API 에 올릴 최대 크기. 그보다 크면 매번 R2 에서 스트리밍한다. */
const MAX_CACHEABLE_BYTES = 100 * 1024 * 1024;

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
};

function corsHeaders(origin: string | null): Headers {
  const headers = new Headers();
  // Origin 이 없거나 허용 밖이어도 항상 Vary: Origin — 안 그러면 CORS 없는 요청(<audio> 기본)이 받은 immutable 응답이
  // 브라우저 HTTP 캐시에 남아, 같은 주소를 crossOrigin 으로 열 때 ACAO 없는 응답이 재사용되어 재생이 실패한다.
  headers.set('vary', 'Origin');
  if (origin && ALLOWED_ORIGIN.test(origin)) {
    headers.set('access-control-allow-origin', origin);
  }
  headers.set(
    'access-control-expose-headers',
    'Content-Length, Content-Range, Accept-Ranges, ETag, X-Cdn-Cache',
  );
  return headers;
}

function contentTypeFor(key: string, meta?: R2HTTPMetadata): string {
  if (meta?.contentType) return meta.contentType;
  const ext = key.split('.').pop()?.toLowerCase() ?? '';
  return CONTENT_TYPE_BY_EXT[ext] ?? 'application/octet-stream';
}

/** `bytes=0-1023` / `bytes=500-` / `bytes=-1024` 를 R2Range 로. 문법이 틀리면 null(=전체). */
function parseRange(
  header: string,
  size: number,
): { r2: R2Range; start: number; end: number } | 'unsatisfiable' | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return null;
  const [, rawStart, rawEnd] = m;

  if (rawStart === '' && rawEnd === '') return null;

  if (rawStart === '') {
    // suffix range: 마지막 N 바이트
    const suffix = Number(rawEnd);
    if (suffix <= 0) return 'unsatisfiable';
    const length = Math.min(suffix, size);
    return { r2: { suffix: length }, start: size - length, end: size - 1 };
  }

  const start = Number(rawStart);
  if (start >= size) return 'unsatisfiable';
  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  if (end < start) return 'unsatisfiable';
  return { r2: { offset: start, length: end - start + 1 }, start, end };
}

function baseHeaders(key: string, obj: R2Object, origin: string | null): Headers {
  const headers = corsHeaders(origin);
  headers.set('content-type', contentTypeFor(key, obj.httpMetadata));
  headers.set('etag', obj.httpEtag);
  headers.set('accept-ranges', 'bytes');
  headers.set('cache-control', CACHE_CONTROL);
  return headers;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const origin = request.headers.get('origin');
    const url = new URL(request.url);
    const key = decodeURIComponent(url.pathname.replace(/^\/+/, ''));

    if (request.method === 'OPTIONS') {
      const headers = corsHeaders(origin);
      headers.set('access-control-allow-methods', 'GET, HEAD, PUT, OPTIONS');
      headers.set('access-control-allow-headers', 'range, content-type');
      headers.set('access-control-max-age', '86400');
      return new Response(null, { status: 204, headers });
    }

    // 올리기·이동·삭제 — 앱이 발급한 표(t)가 있어야 하고, 올리기는 이미 있는 키를 덮어쓰지 않는다.
    // 삭제는 앱이 「격리(quarantine/)」 키에만 표를 내준다(관리자 버튼). 공개 곡 파일은 이 경로로 지워지지 않는다.
    const ticket = url.searchParams.get('t') ?? '';
    if (request.method === 'PUT') {
      const len = Number(request.headers.get('content-length') ?? '0');
      if (!ticket || !(len > 0)) return new Response('Bad Request', { status: 400, headers: corsHeaders(origin) });
      if (!(await checkTicket('put', key, ticket, env, { len }))) return new Response('Forbidden', { status: 403, headers: corsHeaders(origin) });
      const ext = key.split('.').pop()?.toLowerCase() ?? '';
      const done = await env.TRACKS.put(key, request.body, {
        httpMetadata: { contentType: CONTENT_TYPE_BY_EXT[ext] ?? 'application/octet-stream' },
        onlyIf: { etagDoesNotMatch: '*' },
      });
      return new Response(done ? 'Created' : 'Conflict', { status: done ? 201 : 409, headers: corsHeaders(origin) });
    }
    if (request.method === 'POST' && url.searchParams.get('op') === 'move') {
      const to = url.searchParams.get('to') ?? '';
      if (!ticket || !to) return new Response('Bad Request', { status: 400 });
      if (!(await checkTicket('move', key, ticket, env, { to }))) return new Response('Forbidden', { status: 403 });
      const src = await env.TRACKS.get(key);
      if (!src) return new Response('Not Found', { status: 404 });
      const put = await env.TRACKS.put(to, src.body, { httpMetadata: src.httpMetadata, onlyIf: { etagDoesNotMatch: '*' } });
      if (!put) return new Response('Conflict', { status: 409 });
      await env.TRACKS.delete(key); // 임시 위치의 같은 파일(옮기기 완료 뒤에만)
      return new Response('Moved', { status: 200 });
    }
    if (request.method === 'DELETE') {
      if (!ticket) return new Response('Bad Request', { status: 400 });
      if (!(await checkTicket('delete', key, ticket, env))) return new Response('Forbidden', { status: 403 });
      await env.TRACKS.delete(key);
      return new Response('Deleted', { status: 200 });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const headers = corsHeaders(origin);
      headers.set('allow', 'GET, HEAD, PUT, OPTIONS');
      return new Response('Method Not Allowed', { status: 405, headers });
    }

    if (!key) {
      return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
    }

    // HEAD 는 캐시를 타지 않는다 — 마이그레이션 스크립트가 존재·크기 확인에 쓴다.
    if (request.method === 'HEAD') {
      const head = await env.TRACKS.head(key);
      if (!head) {
        return new Response(null, { status: 404, headers: corsHeaders(origin) });
      }
      const headers = baseHeaders(key, head, origin);
      headers.set('content-length', String(head.size));
      return new Response(null, { status: 200, headers });
    }

    // 표가 붙은 읽기(올리기 직후 서버 검사·주인 미리듣기) — 공개 곡이 아니어도 앱이 표를 확인하면 내준다. 캐시하지 않는다.
    if (ticket) {
      if (!(await checkTicket('get', key, ticket, env))) return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
      const head = await env.TRACKS.head(key);
      if (!head) return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
      const rangeHeader = request.headers.get('range');
      const parsed = rangeHeader ? parseRange(rangeHeader, head.size) : null;
      if (parsed === 'unsatisfiable') {
        const h = corsHeaders(origin);
        h.set('content-range', `bytes */${head.size}`);
        return new Response(null, { status: 416, headers: h });
      }
      const part = await env.TRACKS.get(key, parsed ? { range: parsed.r2 } : undefined);
      if (!part) return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
      const h = baseHeaders(key, part, origin);
      h.set('cache-control', 'private, no-store');
      if (parsed) {
        h.set('content-length', String(parsed.end - parsed.start + 1));
        h.set('content-range', `bytes ${parsed.start}-${parsed.end}/${head.size}`);
        return new Response(part.body, { status: 206, headers: h });
      }
      h.set('content-length', String(head.size));
      return new Response(part.body, { status: 200, headers: h });
    }

    // 비공개·정지 곡은 Cache API 도 R2 도 열기 전에 404 (감사 M-7) — 예전에 캐시된 사본도 나가지 않는다.
    if (!(await isPublicKey(key, env))) {
      return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
    }

    const cache = caches.default;
    const cacheKey = new Request(url.toString(), { method: 'GET' });

    // Cache API 는 캐시된 전체 응답에 Range 를 적용해 206 으로 돌려준다.
    const cached = await cache.match(request);
    if (cached) {
      const headers = new Headers(cached.headers);
      for (const [k, v] of corsHeaders(origin)) headers.set(k, v);
      headers.set('x-cdn-cache', 'HIT');
      return new Response(cached.body, { status: cached.status, headers });
    }

    const rangeHeader = request.headers.get('range');

    if (rangeHeader) {
      const head = await env.TRACKS.head(key);
      if (!head) {
        return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
      }
      const parsed = parseRange(rangeHeader, head.size);

      if (parsed === 'unsatisfiable') {
        const headers = corsHeaders(origin);
        headers.set('content-range', `bytes */${head.size}`);
        return new Response(null, { status: 416, headers });
      }

      if (parsed) {
        const part = await env.TRACKS.get(key, { range: parsed.r2 });
        if (!part) {
          return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
        }
        // 다음 요청부터는 캐시에서 나가도록 전체 오브젝트를 백그라운드로 채운다.
        ctx.waitUntil(populateCache(env, cache, cacheKey, key, head));
        const headers = baseHeaders(key, part, origin);
        headers.set('content-length', String(parsed.end - parsed.start + 1));
        headers.set('content-range', `bytes ${parsed.start}-${parsed.end}/${head.size}`);
        headers.set('x-cdn-cache', 'MISS');
        return new Response(part.body, { status: 206, headers });
      }
      // parsed === null → 문법이 이상한 Range. 전체 응답으로 떨어진다.
    }

    const obj = await env.TRACKS.get(key);
    if (!obj) {
      return new Response('Not Found', { status: 404, headers: corsHeaders(origin) });
    }

    const headers = baseHeaders(key, obj, origin);
    headers.set('content-length', String(obj.size));

    const response = new Response(obj.body, { status: 200, headers });
    if (obj.size <= MAX_CACHEABLE_BYTES) {
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
    }

    const out = new Headers(headers);
    out.set('x-cdn-cache', 'MISS');
    return new Response(response.body, { status: 200, headers: out });
  },
};

/** 전체 오브젝트를 캐시에 올린다(Range 미스 뒤 백그라운드용). */
async function populateCache(
  env: Env,
  cache: Cache,
  cacheKey: Request,
  key: string,
  head: R2Object,
): Promise<void> {
  if (head.size > MAX_CACHEABLE_BYTES) return;
  if (await cache.match(cacheKey)) return;
  const full = await env.TRACKS.get(key);
  if (!full) return;
  const headers = baseHeaders(key, full, null);
  headers.set('content-length', String(full.size));
  await cache.put(cacheKey, new Response(full.body, { status: 200, headers }));
}
