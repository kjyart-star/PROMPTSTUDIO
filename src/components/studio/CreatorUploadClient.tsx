'use client'

/**
 * 스튜디오 「내 곡 올리기」 — 다른 곳에서 만든 곡을 올려 쿠키뮤직 차트에 도전한다.
 * 올리기 → 자동 심사(통과·반려·보류) → 미리 듣기 → 공개. 사람 심사 없이 규칙으로 가리고, 신고가 쌓이면 자동으로 숨는다.
 * 마스터링 탭의 「보관함에 저장」과 같은 경로(서명 업로드 → 서버 기록)를 쓰므로 서버 원가는 0이다.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Upload, ShieldCheck, Loader2, AlertTriangle, CheckCircle2, Clock, BookOpen } from 'lucide-react'
import Link from 'next/link'
import { withBase } from '@/lib/basePath'
import { CHART_CATEGORIES, MAX_CATEGORIES } from '@/lib/charts/categories'
import { UPLOAD_COMMON_TOOLS } from '@/lib/monetization/uploadRules'
import { MONETIZATION } from '@/lib/monetization/config'
import { measureAudio, sha256Hex } from '@/lib/monetization/clientAudio'
import { EventBanner } from '@/components/monetization/EventBanner'

type Reason = { code: string; message: string }
type Credit = 'ai' | 'human'
type MyUpload = { id: string; title: string; is_published: boolean; image_url: string | null; review: string | null; reasons: Reason[]; created_at: string }
type MyReview = { id: number; song_id: string | null; title: string; verdict: string; reasons: Reason[]; appealed: boolean; created_at: string }
type MyNotice = { id: number; song_id: string | null; kind: string; status: string; restore_on: string | null; created_at: string }
type MySanction = { level: number; reason: string; ends_at: string | null; created_at: string }
type Outcome = { verdict: 'pass' | 'hold' | 'reject'; reasons: Reason[]; songId?: string; reviewId?: number | null }

const card = 'rounded-2xl border border-[#262626] bg-[#161616] p-5'
const input = 'w-full rounded-xl border border-[#262626] bg-[#0f0f0f] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-primary'
const chip = (on: boolean) => `px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${on ? 'bg-primary/15 border-primary text-primary' : 'border-[#262626] text-zinc-400 hover:text-white'}`

const REVIEW_LABEL: Record<string, { text: string; tone: string }> = {
  approved: { text: '심사 통과 — 공개할 수 있어요', tone: 'text-emerald-400' },
  held: { text: '운영팀 확인 중이에요', tone: 'text-amber-400' },
  rejected: { text: '반려됐어요', tone: 'text-rose-400' },
  hidden: { text: '신고가 쌓여 숨겨졌어요', tone: 'text-rose-400' },
}

export function CreatorUploadClient({ user, onChanged, refreshKey = 0 }: {
  user: { id: string } | null
  /** 올리기 통과·공개 요청 성공 뒤 — 보관함을 다시 읽어 가사 시간 자동 맞춤이 바로 시작되게 한다 */
  onChanged?: () => void
  /** 값이 바뀌면 「내가 올린 곡」을 다시 읽는다(가사 시간을 맞춘 뒤 자동 공개 반영) */
  refreshKey?: number
}) {
  const [file, setFile] = useState<File | null>(null)
  const [meta, setMeta] = useState<{ sha256: string; durationSec: number; peak: number; rms: number; fp?: { h: number[]; t: number[] } } | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [genre, setGenre] = useState('')
  const [lyrics, setLyrics] = useState('')
  const [cats, setCats] = useState<string[]>([])
  const [tools, setTools] = useState<string[]>([])
  const [toolText, setToolText] = useState('')
  const [credit, setCredit] = useState<{ vocal: Credit | ''; lyrics: Credit | ''; composition: Credit | '' }>({ vocal: '', lyrics: '', composition: '' })
  const [coverSong, setCoverSong] = useState('')
  const [coverOptions, setCoverOptions] = useState<{ id: string; title: string; image_url: string }[]>([])
  const [c1, setC1] = useState(false)
  const [c2, setC2] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [mine, setMine] = useState<{ songs: MyUpload[]; reviews: MyReview[]; rights?: MyNotice[]; sanctions?: MySanction[] }>({ songs: [], reviews: [] })
  const [notice, setNotice] = useState<string | null>(null)
  const pathRef = useRef<string | null>(null)

  const loadMine = useCallback(async () => {
    if (!user) return
    try {
      const r = await fetch(withBase('/api/creator/uploads'), { cache: 'no-store' })
      if (r.ok) setMine(await r.json())
    } catch { /* 목록은 없어도 올리기는 된다 */ }
  }, [user])

  useEffect(() => { loadMine() }, [loadMine, refreshKey])
  useEffect(() => {
    if (!user) return
    fetch(withBase('/api/song-history'), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).then((rows: any[]) => {
      setCoverOptions((rows || []).filter((s) => s.image_url && /^(https?:\/\/|\/)/.test(s.image_url)).slice(0, 50).map((s) => ({ id: s.id, title: s.title, image_url: s.image_url })))
    }).catch(() => {})
  }, [user])
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])

  async function pickFile(f: File | null) {
    setOutcome(null); setError(null); setMeta(null)
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null); setFile(f)
    if (!f) return
    const ext = f.name.split('.').pop()?.toLowerCase()
    if (ext !== 'mp3' && ext !== 'wav') { setError('mp3 또는 wav 파일만 올릴 수 있어요.'); setFile(null); return }
    if (f.size > MONETIZATION.upload.maxBytes) { setError(`파일은 ${Math.floor(MONETIZATION.upload.maxBytes / 1024 / 1024)}MB 까지 올릴 수 있어요.`); setFile(null); return }
    setBusy('파일을 확인하는 중')
    try {
      const buf = await f.arrayBuffer()
      const [sha256, m] = await Promise.all([sha256Hex(buf), measureAudio(buf)])
      setMeta({ sha256, ...m })
      setPreviewUrl(URL.createObjectURL(f))
      if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 100))
      if (m.durationSec < MONETIZATION.upload.minSeconds) setError(`${MONETIZATION.upload.minSeconds}초보다 짧은 곡은 올릴 수 없어요.`)
    } catch {
      setError('소리 파일을 읽지 못했어요. 파일이 깨졌는지 확인해 주세요.'); setFile(null)
    } finally { setBusy(null) }
  }

  const toggleCat = (id: string) => setCats((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_CATEGORIES ? c : [...c, id]))
  const toggleTool = (t: string) => setTools((c) => (c.includes(t) ? c.filter((x) => x !== t) : c.length >= MONETIZATION.upload.maxAiTools ? c : [...c, t]))
  const addTool = () => { const t = toolText.trim().slice(0, 30); if (t && !tools.includes(t) && tools.length < MONETIZATION.upload.maxAiTools) setTools([...tools, t]); setToolText('') }

  const ready = !!file && !!meta && !!title.trim() && !!credit.vocal && !!credit.lyrics && !!credit.composition && c1 && c2 && !busy && (meta?.durationSec ?? 0) >= MONETIZATION.upload.minSeconds

  async function submit() {
    if (!file || !meta) return
    setError(null); setOutcome(null)
    try {
      setBusy('올릴 준비를 하는 중')
      const ext = file.name.split('.').pop()!.toLowerCase()
      const prep = await fetch(withBase('/api/creator/upload/prepare'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ext, size: file.size, sha256: meta.sha256 }) })
      const p = await prep.json()
      if (!prep.ok) throw new Error(p.error || '올릴 수 없어요.')
      setBusy('파일을 올리는 중')
      const put = await fetch(p.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': p.contentType } }).catch(() => null)
      const upErr = put && put.ok ? null : new Error('upload failed')
      if (upErr) throw new Error('파일을 올리지 못했어요. 잠시 뒤 다시 시도해 주세요.')
      pathRef.current = p.path
      setBusy('자동 심사 중')
      const res = await fetch(withBase('/api/creator/upload/commit'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: p.path, title, lyrics, genre, categories: cats, aiTools: tools, aiCredit: credit,
          durationSec: meta.durationSec, loudness: { peak: meta.peak, rms: meta.rms }, fp: meta.fp,
          consentRights: c1, consentOriginal: c2, coverKind: coverSong ? 'song' : 'default', coverSongId: coverSong || undefined,
        }),
      })
      const out = await res.json()
      if (!res.ok) throw new Error(out.error || '심사를 마치지 못했어요.')
      setOutcome(out)
      loadMine()
      if (out.verdict === 'pass') onChanged?.()
    } catch (e: any) {
      setError(e?.message || '올리지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    } finally { setBusy(null) }
  }

  async function publish(id: string) {
    setNotice(null); setBusy('공개하는 중')
    try {
      const r = await fetch(withBase(`/api/song-history/${id}`), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_published: true, categories: cats.length ? cats : undefined }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error || '공개하지 못했어요.')
      setNotice(d.is_published ? '공개했어요. 이제 차트와 검색에 보여요.' : '가사 시간을 맞추는 중이에요. 끝나면 자동으로 공개돼요.')
      loadMine()
      onChanged?.()
    } catch (e: any) { setNotice(e?.message || '공개하지 못했어요.') } finally { setBusy(null) }
  }

  async function appeal(reviewId: number) {
    const message = window.prompt('운영팀에 전할 말을 적어 주세요(선택).') ?? ''
    setBusy('이의 제기를 접수하는 중')
    try {
      const r = await fetch(withBase('/api/creator/upload/appeal'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reviewId, message }) })
      const d = await r.json()
      setNotice(r.ok ? '이의 제기를 접수했어요. 운영팀이 확인하고 결과를 이 화면에 알려 드려요.' : d.error || '접수하지 못했어요.')
      setOutcome(null)
      loadMine()
    } finally { setBusy(null) }
  }

  async function counter(noticeId: number) {
    const statement = window.prompt('권리를 가지고 있다는 소명과 진술을 적어 주세요. 권리자에게 전달돼요. (10자 이상, 내용이 사실과 다르면 책임이 따라요)')
    if (statement === null) return
    setBusy('재개 요구를 접수하는 중')
    try {
      const r = await fetch(withBase('/api/creator/rights/counter'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ noticeId, statement }) })
      const d = await r.json()
      setNotice(r.ok ? `재개 요구를 접수했어요. 권리자가 ${d.restoreOn} 까지 소송 제기를 알리지 않으면 곡이 다시 공개돼요.` : d.error || '접수하지 못했어요.')
      loadMine()
    } finally { setBusy(null) }
  }

  if (!user) {
    return <div className={`${card} max-w-2xl mx-auto text-center space-y-3`}><p className="text-sm text-zinc-300 font-bold">로그인하면 내 곡을 올릴 수 있어요.</p><Link href="/login" className="inline-block px-4 py-2 rounded-xl bg-primary text-black text-xs font-black">로그인</Link></div>
  }

  const rejectedReviews = mine.reviews.filter((r) => (r.verdict === 'reject' || r.verdict === 'hidden') && !r.appealed)

  return (
    <div className="w-full max-w-3xl mx-auto space-y-5 pb-10">
      <div>
        <h2 className="text-xl font-black text-white flex items-center gap-2"><Upload className="w-5 h-5 text-primary" />내 곡 올리기</h2>
        <p className="text-xs text-zinc-400 mt-1 leading-relaxed">다른 곳에서 만든 곡도 쿠키뮤직 차트에 올릴 수 있어요. 올리면 자동으로 확인하고, 통과하면 미리 들어본 뒤 공개해요.</p>
        <Link href="/guide" className="inline-flex items-center gap-1 mt-2 text-xs font-bold text-primary hover:underline"><BookOpen className="w-3.5 h-3.5" />업로드 기준 보기</Link>
      </div>
      <EventBanner />

      {notice && <div role="status" className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs font-bold text-zinc-200">{notice}</div>}

      <section className={`${card} space-y-4`} aria-label="곡 올리기">
        <div>
          <label className="block text-xs font-black text-zinc-300 mb-1.5">음원 파일 (mp3 · wav, 30초 이상, {Math.floor(MONETIZATION.upload.maxBytes / 1024 / 1024)}MB 이하)</label>
          <input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} className="block w-full text-xs text-zinc-400 file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-[#262626] file:text-white file:font-bold file:cursor-pointer" />
          {meta && <p className="text-[11px] text-zinc-500 mt-1.5">길이 {Math.floor(meta.durationSec / 60)}분 {Math.round(meta.durationSec % 60)}초</p>}
          {previewUrl && <audio src={previewUrl} controls className="w-full mt-2" aria-label="올릴 곡 미리 듣기" />}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="block text-xs font-black text-zinc-300 mb-1.5" htmlFor="cu-title">제목</label><input id="cu-title" className={input} value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /></div>
          <div><label className="block text-xs font-black text-zinc-300 mb-1.5" htmlFor="cu-genre">장르 (선택)</label><input id="cu-genre" className={input} value={genre} maxLength={60} onChange={(e) => setGenre(e.target.value)} placeholder="예: K-Pop, 로파이" /></div>
        </div>
        <div><label className="block text-xs font-black text-zinc-300 mb-1.5" htmlFor="cu-lyrics">가사 (선택)</label><textarea id="cu-lyrics" className={`${input} min-h-28`} value={lyrics} onChange={(e) => setLyrics(e.target.value)} placeholder="가사를 붙여 넣으면 곡 화면에 보이고, 공개할 때 가사 시간도 자동으로 맞춰요." /></div>

        <div>
          <p className="text-xs font-black text-zinc-300 mb-1.5">어울리는 상황 (최대 {MAX_CATEGORIES}개)</p>
          <div className="flex flex-wrap gap-2">{CHART_CATEGORIES.map((c) => <button key={c.id} type="button" aria-pressed={cats.includes(c.id)} onClick={() => toggleCat(c.id)} className={chip(cats.includes(c.id))}>{c.ko}</button>)}</div>
        </div>

        <div>
          <p className="text-xs font-black text-zinc-300 mb-1.5">쓴 AI 도구 (최대 {MONETIZATION.upload.maxAiTools}개)</p>
          <div className="flex flex-wrap gap-2">
            {Array.from(new Set([...UPLOAD_COMMON_TOOLS, ...tools])).map((t) => <button key={t} type="button" aria-pressed={tools.includes(t)} onClick={() => toggleTool(t)} className={chip(tools.includes(t))}>{t}</button>)}
          </div>
          <div className="flex gap-2 mt-2"><input className={input} value={toolText} onChange={(e) => setToolText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTool() } }} placeholder="목록에 없으면 직접 적기" aria-label="AI 도구 직접 입력" /><button type="button" onClick={addTool} className="px-3 rounded-xl border border-[#262626] text-xs font-bold text-zinc-300 hover:text-white cursor-pointer shrink-0">추가</button></div>
        </div>

        <fieldset>
          <legend className="text-xs font-black text-zinc-300 mb-1.5">AI 크레딧 — 누가 만들었나요?</legend>
          <div className="grid sm:grid-cols-3 gap-3">
            {([['vocal', '보컬'], ['lyrics', '작사'], ['composition', '작곡']] as const).map(([k, label]) => (
              <div key={k} className="rounded-xl border border-[#262626] p-3">
                <p className="text-[11px] font-bold text-zinc-400 mb-2">{label}</p>
                <div className="flex gap-2">{(['ai', 'human'] as const).map((v) => <button key={v} type="button" aria-pressed={credit[k] === v} onClick={() => setCredit({ ...credit, [k]: v })} className={chip(credit[k] === v)}>{v === 'ai' ? 'AI' : '사람'}</button>)}</div>
              </div>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="block text-xs font-black text-zinc-300 mb-1.5" htmlFor="cu-cover">커버 이미지</label>
          <select id="cu-cover" className={input} value={coverSong} onChange={(e) => setCoverSong(e.target.value)}>
            <option value="">기본 이미지 사용</option>
            {coverOptions.map((o) => <option key={o.id} value={o.id}>내 곡 「{o.title}」 커버 쓰기</option>)}
          </select>
          <p className="text-[11px] text-zinc-500 mt-1">커버는 기본 이미지나 내 보관함 곡의 커버만 쓸 수 있어요.</p>
        </div>

        <div className="space-y-2 rounded-xl border border-[#262626] p-3">
          <label className="flex items-start gap-2 text-xs text-zinc-300 cursor-pointer"><input type="checkbox" checked={c1} onChange={(e) => setC1(e.target.checked)} className="mt-0.5 accent-[var(--color-primary,#a3e635)]" /><span>이 곡을 올릴 권리가 나에게 있고, 사용한 AI 도구의 약관상 공개·상업 이용이 허용돼요.</span></label>
          <label className="flex items-start gap-2 text-xs text-zinc-300 cursor-pointer"><input type="checkbox" checked={c2} onChange={(e) => setC2(e.target.checked)} className="mt-0.5 accent-[var(--color-primary,#a3e635)]" /><span>다른 사람의 저작물이나 목소리를 도용한 곡이 아니에요. 위반하면 곡이 내려갈 수 있어요.</span></label>
        </div>

        {error && <p role="alert" className="flex items-start gap-2 text-xs font-bold text-rose-400"><AlertTriangle className="w-4 h-4 shrink-0" />{error}</p>}
        <button type="button" disabled={!ready} onClick={submit} className="w-full py-3 rounded-xl bg-primary text-black text-sm font-black disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2">
          {busy ? <><Loader2 className="w-4 h-4 animate-spin" />{busy}</> : <><ShieldCheck className="w-4 h-4" />올리고 자동 심사 받기</>}
        </button>
        <p className="text-[11px] text-zinc-500">올리기는 이벤트 기간에 무료예요. 공개 전에는 나만 들을 수 있어요.</p>
      </section>

      {outcome && (
        <section className={`${card} space-y-3`} role="status" aria-live="polite">
          {outcome.verdict === 'pass' && (<>
            <p className="flex items-center gap-2 text-sm font-black text-emerald-400"><CheckCircle2 className="w-5 h-5" />자동 심사를 통과했어요</p>
            <p className="text-xs text-zinc-400">위에서 미리 들어본 뒤 공개해 주세요. 공개하면 차트·검색에 보여요.</p>
            {outcome.songId && <button type="button" onClick={() => publish(outcome.songId!)} disabled={!!busy} className="px-4 py-2 rounded-xl bg-primary text-black text-xs font-black cursor-pointer disabled:opacity-40">공개하기</button>}
          </>)}
          {outcome.verdict === 'hold' && (<>
            <p className="flex items-center gap-2 text-sm font-black text-amber-400"><Clock className="w-5 h-5" />운영팀이 확인해요</p>
            <ul className="list-disc pl-5 text-xs text-zinc-300 space-y-1">{outcome.reasons.map((r) => <li key={r.code}>{r.message}</li>)}</ul>
            <p className="text-xs text-zinc-500">확인이 끝나면 아래 「내가 올린 곡」에서 상태가 바뀌어요. 그 전에는 공개되지 않아요.</p>
          </>)}
          {outcome.verdict === 'reject' && (<>
            <p className="flex items-center gap-2 text-sm font-black text-rose-400"><AlertTriangle className="w-5 h-5" />이번에는 올릴 수 없어요</p>
            <ul className="list-disc pl-5 text-xs text-zinc-300 space-y-1">{outcome.reasons.map((r) => <li key={r.code}>{r.message}</li>)}</ul>
            <p className="text-xs text-zinc-500">내용을 고친 뒤 위 양식에서 다시 올리면 돼요. 판단이 잘못됐다고 생각하면 한 번 이의 제기할 수 있어요.</p>
            {outcome.reviewId != null && <button type="button" onClick={() => appeal(outcome.reviewId as number)} disabled={!!busy} className="px-4 py-2 rounded-xl border border-[#262626] text-xs font-black text-zinc-200 hover:text-white cursor-pointer disabled:opacity-40">이의 제기 (1회)</button>}
          </>)}
        </section>
      )}

      {(mine.sanctions ?? []).filter((x) => x.level >= 1 && (!x.ends_at || Date.parse(x.ends_at) > Date.now())).slice(0, 1).map((x) => (
        <p key={x.created_at} role="status" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-bold text-amber-300">
          {x.level === 1 ? '경고가 있어요' : x.level === 2 ? '곡 올리기가 제한돼요' : x.level === 3 ? '계정이 정지돼 있어요' : '계정이 해지됐어요'} — {x.reason}{x.ends_at ? ` (${x.ends_at.slice(0, 10)} 까지)` : ''}. 자세한 기준은 업로드 기준 페이지에서 볼 수 있어요.
        </p>))}

      <section className={`${card} space-y-3`} aria-label="내가 올린 곡">
        <h3 className="text-sm font-black text-white">내가 올린 곡</h3>
        {mine.songs.length === 0 && rejectedReviews.length === 0 && <p className="text-xs text-zinc-500">아직 올린 곡이 없어요. 위에서 첫 곡을 올려 보세요.</p>}
        <ul className="space-y-2">
          {mine.songs.map((s) => {
            const st = REVIEW_LABEL[s.review ?? ''] ?? { text: s.is_published ? '공개 중' : '비공개', tone: 'text-zinc-400' }
            const rn = (mine.rights ?? []).find((n) => n.song_id === s.id && ['hidden', 'counter', 'suit'].includes(n.status))
            const hiddenReview = rn ? undefined : mine.reviews.find((r) => r.song_id === s.id && r.verdict === 'hidden' && !r.appealed)
            return (
              <li key={s.id} className="rounded-xl border border-[#262626] p-3 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1"><p className="text-sm font-bold text-white truncate">{s.title}</p><p className={`text-[11px] font-bold ${s.is_published ? 'text-emerald-400' : st.tone}`}>{s.is_published ? '공개 중' : st.text}</p>
                  {s.review && s.review !== 'approved' && s.reasons?.length > 0 && <p className="text-[11px] text-zinc-500 mt-0.5">{s.reasons[0].message}</p>}</div>
                {s.review === 'approved' && !s.is_published && <button type="button" onClick={() => publish(s.id)} disabled={!!busy} className="px-3 py-1.5 rounded-lg bg-primary text-black text-xs font-black cursor-pointer disabled:opacity-40">공개하기</button>}
                {rn?.status === 'hidden' && <button type="button" onClick={() => counter(rn.id)} disabled={!!busy} className="px-3 py-1.5 rounded-lg border border-[#262626] text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-40">재개 요구</button>}
                {rn?.status === 'counter' && <p className="text-[11px] text-amber-400 font-bold">재개 요구 접수됨 · {rn.restore_on} 재개 예정</p>}
                {rn?.status === 'suit' && <p className="text-[11px] text-rose-400 font-bold">권리자가 소송 제기를 알려 와 비공개가 유지돼요</p>}
                {hiddenReview && <button type="button" onClick={() => appeal(hiddenReview.id)} disabled={!!busy} className="px-3 py-1.5 rounded-lg border border-[#262626] text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-40">이의 제기 (1회)</button>}
              </li>
            )
          })}
          {rejectedReviews.filter((r) => r.verdict === 'reject').map((r) => (
            <li key={`r${r.id}`} className="rounded-xl border border-[#262626] p-3 flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1"><p className="text-sm font-bold text-white truncate">{r.title}</p><p className="text-[11px] font-bold text-rose-400">반려됐어요</p>{r.reasons[0] && <p className="text-[11px] text-zinc-500 mt-0.5">{r.reasons.map((x) => x.message).join(' ')}</p>}</div>
              <button type="button" onClick={() => appeal(r.id)} disabled={!!busy} className="px-3 py-1.5 rounded-lg border border-[#262626] text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-40">이의 제기 (1회)</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
