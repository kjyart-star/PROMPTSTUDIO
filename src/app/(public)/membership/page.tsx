import type { Metadata } from 'next'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSettings, isEventOpen } from '@/lib/monetization/settings'
import { formatEventEnd } from '@/lib/monetization/config'
import { WaitlistButton } from '@/components/monetization/WaitlistButton'
import { Reveal } from '@/components/monetization/Reveal'
import s from './membership.module.css'

export const revalidate = 0
export const metadata: Metadata = { title: '멤버십·크리에이터 요금제 — 쿠키뮤직', description: '창작자 응원 멤버십과 크리에이터 요금제 안내. 지금은 오픈 기념 무료 이벤트 기간이에요.' }

const Check = () => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>
)

/** 파형 — 앞쪽(played)만 색이 들어오고 재생 헤드에서 「유효 재생」을 알려 준다 */
const BARS = 44
const heights = Array.from({ length: BARS }, (_, i) => Math.round(26 + 56 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21 + 1)) + 12 * Math.abs(Math.sin(i * 1.7))))
function Wave({ played = 0.5, tag }: { played?: number; tag: string }) {
  const on = Math.round(BARS * played)
  return (
    <div className={s.waveBox} aria-hidden="true">
      <div className={s.wave}>
        {heights.map((h, i) => (
          <span key={i} className={`${s.bar} ${i < on ? s.barOn : ''}`} style={{ ['--h' as string]: `${h}%`, ['--i' as string]: i, ['--t' as string]: on > 1 ? i / (on - 1) : 0 }} />
        ))}
      </div>
      <span className={s.playhead} style={{ ['--at' as string]: `${(on / BARS) * 100}%` }}><span className={s.playTag}>{tag}</span></span>
    </div>
  )
}

export default async function MembershipPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const st = await getSettings()
  const event = isEventOpen(st)
  const price = (v: number | null) => (v === null ? '오픈 때 공개' : `월 ${v.toLocaleString('ko-KR')}원`)
  const rate = st.settlement.revenueShareRate
  const carry = st.settlement.carryoverMinKrw
  const loggedIn = !!user
  const listenerPrice = price(st.prices.listenerSupport)
  const plusPrice = price(st.prices.creatorPlus)

  type Cell = { t: string; sub?: string; kind?: 'yes' | 'dash' }
  const rows: { label: string; note?: string; cells: [Cell, Cell, Cell] }[] = [
    { label: '듣기 · 차트 · 플레이리스트', cells: [{ t: '계속 무료', kind: 'yes' }, { t: '계속 무료', kind: 'yes' }, { t: '계속 무료', kind: 'yes' }] },
    { label: '곡 올리기 · 자동 심사', cells: [{ t: '–', kind: 'dash' }, { t: '하루 5곡' }, { t: '오픈 때 공개' }] },
    { label: '유효 재생 · 청취자 · 비율 통계', cells: [{ t: '–', kind: 'dash' }, { t: '기본' }, { t: '곡별 추이 포함', sub: '준비 중' }] },
    { label: '신곡 홍보 자리', note: '「홍보」 표시, 순위엔 영향 없음', cells: [{ t: '–', kind: 'dash' }, { t: '–', kind: 'dash' }, { t: '준비 중' }] },
    { label: '요금 일부가 창작자에게', cells: [{ t: '돌아가요', kind: 'yes' }, { t: '–', kind: 'dash' }, { t: '–', kind: 'dash' }] },
    {
      label: '요금',
      cells: [
        event ? { t: '이벤트 중 무료', sub: `정식 ${listenerPrice}` } : { t: listenerPrice },
        { t: '무료' },
        event ? { t: '이벤트 중 무료', sub: `정식 ${plusPrice}` } : { t: plusPrice },
      ],
    },
  ]
  const plans = ['듣는 사람 멤버십', '크리에이터 무료', '크리에이터 상위']

  const renderCell = (c: Cell) => (
    <>
      {c.kind === 'yes' ? <span className={`${s.cell} ${s.yes}`}><Check />{c.t}</span> : <span className={`${s.cell} ${c.kind === 'dash' ? s.dash : ''}`}>{c.t}</span>}
      {c.sub && <span className={s.cellSub}>{c.sub}</span>}
    </>
  )

  const faq: { q: string; a: React.ReactNode }[] = [
    { q: '듣기는 정말 계속 무료인가요?', a: <>네. 듣기, 차트, 플레이리스트는 멤버십이 없어도 <b>계속 무료</b>예요.</> },
    { q: '이벤트가 끝나면 어떻게 되나요?', a: <>이벤트가 끝나기 전에 미리 알려 드려요. 이벤트 기간에는 현금 정산이 없고, 정산 시작일과 세부 기준은 오픈할 때 먼저 공개해요.</> },
    { q: '요금은 얼마인가요?', a: <>멤버십과 상위 요금제의 정식 가격은 {st.prices.listenerSupport === null && st.prices.creatorPlus === null ? '정해지는 대로 오픈 때 공개해요.' : `멤버십 ${listenerPrice}, 상위 ${plusPrice}이에요.`} 「열리면 알려 주세요」를 눌러 두면 먼저 알려 드려요.</> },
    { q: '유효 재생은 무엇인가요?', a: <>곡 길이의 <b>절반 이상(최소 30초)</b>을 실제로 들은 재생이에요. 내 곡 재생, 같은 곡 1시간 안 반복, 같은 기기의 여러 계정, 같은 사람·같은 곡 하루 10회 초과는 세지 않아요.</> },
    { q: '받을 금액이 적으면 어떻게 되나요?', a: <>받을 금액이 이월 기준에 못 미치면 다음 달로 넘어가요. 기준 금액은 {carry === null ? '오픈 때 공개해요.' : `${carry.toLocaleString('ko-KR')}원이에요.`}</> },
    { q: '만든 곡을 상업적으로 써도 되나요?', a: <>곡을 만드는 원천 서비스(Suno)의 이용약관이 허락하는 범위에서 쓸 수 있어요. 회사가 따로 보증하지 않아요. 자세한 내용은 <Link href="/output-rights" className={s.link}>만든 곡의 권리와 이용</Link>에서 볼 수 있어요.</>},
    { q: '세금은 어떻게 되나요?', a: <>개인 창작자는 지급할 때 <b>원천징수 3.3%</b>가 빠져요.</> },
  ]

  return (
    <>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&display=swap" precedence="default" />
      <div className={s.shell}>
        <div className={s.page}>
          <div>
            {event && (
              <div className={`${s.event} ${s.rise}`} role="note" style={{ ['--i' as string]: 0 }}>
                <span className={s.eventTitle}><span className={s.dot} aria-hidden="true" />오픈 기념 무료 이벤트 · {formatEventEnd(st.eventEndsOn)}</span>
                <p className={s.eventText}>지금은 모든 기능이 무료예요. 곡 올리기, 크리에이터 수익 화면, 아래 상위 요금제 혜택까지 모두 열려 있어요. 이벤트가 끝나기 전에 미리 알려 드릴게요.</p>
              </div>
            )}

            <header className={s.hero} style={{ marginTop: event ? 'clamp(40px, 6cqw, 72px)' : 0 }}>
              <div>
                <p className={`${s.eyebrow} ${s.rise}`} style={{ ['--i' as string]: 1 }}>멤버십 · 크리에이터 요금제</p>
                <h1 className={`${s.h1} ${s.rise}`} style={{ ['--i' as string]: 2 }}>
                  <span className={s.ph}>듣기는 계속 무료,</span>{' '}<br className={s.wideBr} />
                  <span className={s.ph}>만든 사람에겐</span>{' '}
                  <span className={`${s.ph} ${s.gradText}`}>수익이 돌아가요</span>
                </h1>
                <p className={`${s.lead} ${s.rise}`} style={{ ['--i' as string]: 3 }}>듣기는 계속 무료예요. 곡을 만든 사람에게 수익이 돌아가는 길을 준비하고 있어요.</p>
                <div className={`${s.heroLinks} ${s.rise}`} style={{ ['--i' as string]: 4 }}>
                  <a href="#plans" className={s.btn}>요금제 보기</a>
                  <a href="#share" className={s.btn}>수익 나누는 방법</a>
                </div>
              </div>
              <div className={s.rise} style={{ ['--i' as string]: 3 }}><Wave played={0.56} tag="절반 이상 들으면 유효 재생" /></div>
            </header>
          </div>

          <section id="plans" aria-labelledby="m-plans">
            <Reveal>
              <div className={s.secHead}>
                <h2 id="m-plans" className={s.h2}>나에게 맞는 요금제</h2>
                <p className={s.secSub}>듣는 사람은 응원 멤버십으로, 만드는 사람은 크리에이터 요금제로 시작해요.</p>
              </div>
            </Reveal>
            <div className={s.plans}>
              <Reveal>
                <article className={s.plan} aria-labelledby="m-listener" style={{ height: '100%' }}>
                  <h3 id="m-listener" className={s.planName}>듣는 사람 · 창작자 응원 멤버십</h3>
                  <p className={s.planPrice}>{event ? '이벤트 중 무료' : listenerPrice}</p>
                  <p className={s.planSub}>{event ? `정식 가격 ${listenerPrice}` : ''}</p>
                  <ul className={s.feat}>
                    <li><Check /><span>듣기, 차트, 플레이리스트는 멤버십이 없어도 계속 무료예요.</span></li>
                    <li><Check /><span>멤버십 요금에서 결제 수수료와 부가세를 뺀 금액의 일부가 곡을 올린 창작자에게 돌아가요.</span></li>
                    <li><Check /><span>누구에게 얼마가 가는지는 <b>유효 재생 비율</b>로 정해요(<a href="#share" className={s.link}>아래 설명</a>).</span></li>
                  </ul>
                  <div className={s.cta}><WaitlistButton kind="listener" loggedIn={loggedIn} label="열리면 알려 주세요" /></div>
                </article>
              </Reveal>

              <Reveal delay={80}>
                <article className={s.plan} aria-labelledby="m-free" style={{ height: '100%' }}>
                  <h3 id="m-free" className={s.planName}>크리에이터 · 무료</h3>
                  <p className={s.planPrice}>무료</p>
                  <p className={s.planSub}>정식 요금도 무료예요</p>
                  <ul className={s.feat}>
                    <li><Check /><span>곡 올리기 · 자동 심사 <b>하루 5곡</b></span></li>
                    <li><Check /><span>유효 재생 · 청취자 · 비율 기본 통계</span></li>
                  </ul>
                  {event && <p className={s.planNote}>이벤트 기간에는 무료 요금제도 상위 혜택을 같이 써요.</p>}
                  <div className={s.cta}><Link href="/studio?tab=upload" className={`${s.btn} ${s.btnBlock}`}>내 곡 올리기</Link></div>
                </article>
              </Reveal>

              <Reveal delay={160} className={s.slot}>
                <article className={`${s.plan} ${s.featured}`} aria-labelledby="m-plus" style={{ height: '100%' }}>
                  <span className={s.badge}>추천</span>
                  <h3 id="m-plus" className={s.planName}>크리에이터 · 상위</h3>
                  <p className={s.planPrice}>{event ? '이벤트 중 무료' : plusPrice}</p>
                  <p className={s.planSub}>{event ? `정식 가격 ${plusPrice}` : ''}</p>
                  <ul className={s.feat}>
                    <li><Check /><span>곡 올리기 · 자동 심사 <b>한도는 오픈 때 공개</b></span></li>
                    <li className={s.soon}><Check /><span>곡별 추이까지 보는 유효 재생 통계<span className={s.tag}>준비 중</span></span></li>
                    <li className={s.soon}><Check /><span>신곡 홍보 자리(「홍보」 표시, 순위엔 영향 없음)<span className={s.tag}>준비 중</span></span></li>
                  </ul>
                  <div className={s.cta}><WaitlistButton kind="creator" loggedIn={loggedIn} label="열리면 알려 주세요" featured /></div>
                </article>
              </Reveal>
            </div>
          </section>

          <section aria-labelledby="m-compare">
            <Reveal>
              <div className={s.secHead}>
                <h2 id="m-compare" className={s.h2}>혜택 한눈에 비교</h2>
              </div>
              <div className={s.tableWrap}>
                <table className={s.table}>
                  <caption className="sr-only">요금제별 혜택 비교</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={s.c0}><span className="sr-only">혜택</span></th>
                      <th scope="col">{plans[0]}</th>
                      <th scope="col">{plans[1]}</th>
                      <th scope="col" className={s.hi}>{plans[2]}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.label}>
                        <th scope="row" className={s.c0}><span className={s.rowLabel}>{r.label}</span>{r.note && <span className={s.rowNote}>{r.note}</span>}</th>
                        <td>{renderCell(r.cells[0])}</td>
                        <td>{renderCell(r.cells[1])}</td>
                        <td className={s.hi}>{renderCell(r.cells[2])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className={s.cards}>
                  {rows.map((r) => (
                    <li key={r.label}>
                      <span className={s.rowLabel}>{r.label}</span>{r.note && <span className={s.rowNote}>{r.note}</span>}
                      <dl>
                        {plans.map((p, i) => (
                          <div key={p}><dt>{p}</dt><dd>{renderCell(r.cells[i])}</dd></div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              </div>
              {event && <p className={s.tableNote}>이벤트 기간에는 무료 요금제도 상위 혜택을 같이 써요.</p>}
            </Reveal>
          </section>

          <section id="share" aria-labelledby="m-share">
            <Reveal>
              <div className={s.secHead}>
                <h2 id="m-share" className={s.h2}>수익은 이렇게 나눠요</h2>
                <p className={s.secSub}>멤버십 매출이 내 곡이 실제로 들린 만큼 창작자에게 돌아가요.</p>
              </div>
            </Reveal>
            <Reveal delay={80}>
              <ol className={s.steps}>
                <li className={s.step}>
                  <span className={s.stepNum} aria-hidden="true">1</span>
                  <div className={s.stepBody}>
                    <h3 className={s.stepTitle}>창작자 몫을 정해요</h3>
                    <p className={s.stepText}>그달 멤버십 순매출(부가세·결제 수수료를 뺀 금액)에서 창작자 몫을 정해요.</p>
                    <span className={s.stat}>창작자 몫 비율 {rate === null ? '오픈 때 공개' : `${Math.round(rate * 100)}%`}</span>
                  </div>
                </li>
                <li className={s.step}>
                  <span className={s.stepNum} aria-hidden="true">2</span>
                  <div className={s.stepBody}>
                    <h3 className={s.stepTitle}>유효 재생 비율대로 나눠요</h3>
                    <p className={s.stepText}>창작자 몫을 그달 <b>전체 유효 재생</b> 중 내 곡의 비율대로 나눠요. 유효 재생은 곡 길이의 절반 이상(최소 30초)을 실제로 들은 재생이에요.</p>
                    <div className={s.stepWave}><Wave played={0.5} tag="절반 · 최소 30초" /></div>
                  </div>
                </li>
                <li className={s.step}>
                  <span className={s.stepNum} aria-hidden="true">3</span>
                  <div className={s.stepBody}>
                    <h3 className={s.stepTitle}>이런 재생은 세지 않아요</h3>
                    <ul className={s.stepList}>
                      <li>내 곡 재생</li>
                      <li>같은 곡 1시간 안 반복</li>
                      <li>같은 기기의 여러 계정</li>
                      <li>같은 사람·같은 곡 하루 10회 초과</li>
                    </ul>
                  </div>
                </li>
                <li className={s.step}>
                  <span className={s.stepNum} aria-hidden="true">4</span>
                  <div className={s.stepBody}>
                    <h3 className={s.stepTitle}>다음 달로 넘기거나 지급해요</h3>
                    <p className={s.stepText}>받을 금액이 이월 기준에 못 미치면 다음 달로 넘어가요. 개인 창작자는 지급할 때 <b>원천징수 3.3%</b>가 빠져요.</p>
                    <span className={s.stat}>기준 금액 {carry === null ? '오픈 때 공개' : `${carry.toLocaleString('ko-KR')}원`}</span>
                  </div>
                </li>
              </ol>
              <p className={s.warn}>이벤트 기간에는 현금 정산이 없어요. 정산 시작일과 세부 기준은 오픈할 때 먼저 공개해요.</p>
              <div className={s.linkRow}>
                <Link href="/guide" className={s.link}>업로드·정산 기준 전체 보기</Link>
                <Link href="/studio?tab=earnings" className={s.link}>내 유효 재생 보기</Link>
                <Link href="/studio?tab=upload" className={s.link}>내 곡 올리기</Link>
              </div>
            </Reveal>
          </section>

          <section aria-labelledby="m-faq">
            <Reveal>
              <div className={s.faqWrap}>
                <div className={s.secHead}>
                  <h2 id="m-faq" className={s.h2}>자주 묻는 질문</h2>
                  <p className={s.secSub}>더 궁금한 건 업로드·정산 기준에서 확인할 수 있어요.</p>
                </div>
                <div className={s.faq}>
                  {faq.map((f) => (
                    <details key={f.q}>
                      <summary>{f.q}</summary>
                      <p className={s.faqA}>{f.a}</p>
                    </details>
                  ))}
                </div>
              </div>
            </Reveal>
          </section>
        </div>
      </div>
    </>
  )
}
