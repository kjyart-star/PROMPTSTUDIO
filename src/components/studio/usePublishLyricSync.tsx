'use client'

import { useState, type ReactNode } from 'react'
import LyricTimingEditor from './LyricTimingEditor'
import { prepareSyncForPublish, type PublishSyncPrep } from '@/lib/lyricsSync/publishFlow'
import { hasSyncedLrc, needsSync } from '@/lib/lyricsSync/publishGate'

type Lang = 'KO' | 'EN' | 'JA'

/** 이 곡을 공개하려면 가사 싱크를 먼저 맞춰야 하는지(가사 2줄 이상이고 시간표가 아직 없음) */
export function publishNeedsSyncStep(item: any, _all: any[]): boolean {
  return needsSync(item, _all) && !hasSyncedLrc(item?.form ?? {})
}

/**
 * 모든 공개 진입점이 함께 쓰는 공개 흐름(2026-12-05 의무화) — 가사가 있는 곡은 시간표 없이는 공개되지 않는다.
 * run(item, all, publish, onDone): 싱크가 필요 없으면 곧바로 publish(). 필요하면 publish() 로 공개 요청을 서버에 남기고(서버가 「공개 대기」로 둔다)
 * 이 브라우저가 가사 싱크를 맞춘다. 검증을 통과해 저장되면 서버가 공개하고 onDone() 을 부른다.
 * 실패하면 공개되지 않고 「다시 시도」 안내가 뜬다. 탭을 닫으면 대기가 유지되고, 다시 열면 보관함이 이어서 맞춘다.
 */
export function usePublishLyricSync(lang: Lang): {
  syncPct: number | null
  run: (item: any, all: any[], publish: () => Promise<void>, onDone?: () => void) => Promise<void>
  element: ReactNode
} {
  const [syncPct, setSyncPct] = useState<number | null>(null)
  const [fail, setFail] = useState<{ song: any; all: any[]; onDone?: () => void; manual: boolean } | null>(null)
  const [err, setErr] = useState('')

  const attempt = async (item: any, all: any[], onDone?: () => void) => {
    setErr('')
    setFail(null)
    setSyncPct(0)
    let prep: PublishSyncPrep = { status: 'failed' }
    try { prep = await prepareSyncForPublish(item, all, setSyncPct) } catch { /* 실패로 */ }
    setSyncPct(null)
    if (prep.status === 'failed') setFail({ song: item, all, onDone, manual: false })
    else onDone?.()
  }

  const run = async (item: any, all: any[], publish: () => Promise<void>, onDone?: () => void) => {
    const needs = publishNeedsSyncStep(item, all)
    await publish()
    if (!needs) { onDone?.(); return }
    await attempt(item, all, onDone)
  }

  const T = (ko: string, en: string) => (lang === 'KO' ? ko : en)
  const element = (
    <>
      {fail && !fail.manual && (
        <div role="alert" className="fixed bottom-24 left-1/2 z-[130] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2 rounded-lg border border-white/10 bg-black/90 p-3 text-xs text-zinc-200">
          <p className="leading-relaxed">
            {T('가사 시간을 맞추지 못해 아직 공개되지 않았어요. 가사 시간이 맞춰져야 공개됩니다. 곡은 그대로 들을 수 있고, 다시 시도하면 이어서 맞춥니다.', 'Lyric timing could not be matched, so the track is not public yet. It goes public once timing is set. You can still play it; try again to continue.')}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="rounded-md px-2.5 py-1 text-zinc-400 hover:text-zinc-200" onClick={() => setFail(null)}>{T('닫기', 'Close')}</button>
            <button type="button" className="rounded-md bg-white/10 px-2.5 py-1 font-bold hover:bg-white/20" onClick={() => setFail({ ...fail, manual: true })}>{T('직접 맞추기', 'Set by hand')}</button>
            <button type="button" className="rounded-md bg-primary px-2.5 py-1 font-bold text-black" onClick={() => void attempt(fail.song, fail.all, fail.onDone)}>{T('다시 시도', 'Try again')}</button>
          </div>
        </div>
      )}
      {fail?.manual && (
        <LyricTimingEditor
          song={fail.song}
          title={T('가사 시간 직접 맞추기', 'Set lyric timing')}
          hint={T('재생하면서 줄이 시작할 때마다 「지금 찍기」를 눌러 주세요. 저장하면 바로 공개됩니다.', 'Play and press "Stamp now" as each line starts. It goes public once saved.')}
          saveLabel={T('저장하고 공개', 'Save and publish')}
          onSave={async (lines) => {
            // 사람이 맞춘 시간표 — 가장 우선이다. 저장하면 서버가 공개 대기 곡을 공개한다
            const res = await fetch(`/api/song-history/${fail.song.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lrc: lines }) })
            if (res.ok) { const done = fail.onDone; setFail(null); done?.() }
            else setErr(T('가사 시간을 저장하지 못했습니다.', 'Could not save lyric timing.'))
          }}
          onClose={() => setFail({ ...fail, manual: false })}
        />
      )}
      {err && <p role="alert" className="fixed bottom-24 left-1/2 z-[130] -translate-x-1/2 rounded-lg border border-red-900/40 bg-red-950/80 px-3 py-2 text-xs text-red-300">{err}</p>}
    </>
  )
  return { syncPct, run, element }
}
