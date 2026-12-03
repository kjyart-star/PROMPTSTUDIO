/** 테스트 전용 메모리 DB — supabase-js 질의 체인 중 커뮤니티 코드가 쓰는 것만 흉내 낸다(앱 코드에서 import 하지 않는다). */
type Row = Record<string, any>
let seq = 0
const uuid = () => { seq += 1; return `00000000-0000-4000-8000-${String(seq).padStart(12, '0')}` }

const UNIQUE: Record<string, string[]> = {
  community_reports: ['target_type', 'target_id', 'reporter_id'],
  community_post_likes: ['post_id', 'user_id'],
}
const DEFAULTS: Record<string, () => Row> = {
  community_posts: () => ({ id: uuid(), status: 'visible', like_count: 0, comment_count: 0, view_count: 0, report_count: 0, wants_feedback: false, song_id: null, hidden_reason: null, created_at: new Date().toISOString() }),
  community_comments: () => ({ id: uuid(), status: 'visible', report_count: 0, hidden_reason: null, created_at: new Date().toISOString() }),
  community_reports: () => ({ id: uuid(), created_at: new Date().toISOString() }),
  community_post_likes: () => ({ created_at: new Date().toISOString() }),
}

export class FakeDb {
  tables: Record<string, Row[]> = {}
  rpcCalls: { fn: string; args: any }[] = []
  constructor(seed: Record<string, Row[]> = {}) { for (const [k, v] of Object.entries(seed)) this.tables[k] = v.map((r) => ({ ...r })) }
  t(name: string) { return (this.tables[name] ??= []) }
  rpc(fn: string, args: any) { this.rpcCalls.push({ fn, args }); return Promise.resolve({ data: null, error: null }) }
  from(name: string) { return new Query(this, name) }
  /** DB 트리거 흉내 */
  private afterInsert(name: string, row: Row) {
    if (name === 'community_post_likes') { const p = this.t('community_posts').find((r) => r.id === row.post_id); if (p) p.like_count += 1 }
    if (name === 'community_comments' && row.status === 'visible') { const p = this.t('community_posts').find((r) => r.id === row.post_id); if (p) p.comment_count += 1 }
  }
  _afterInsert = this.afterInsert.bind(this)
  _afterDelete(name: string, row: Row) {
    if (name === 'community_post_likes') { const p = this.t('community_posts').find((r) => r.id === row.post_id); if (p) p.like_count = Math.max(0, p.like_count - 1) }
  }
}

class Query implements PromiseLike<any> {
  private filters: ((r: Row) => boolean)[] = []
  private mode: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private payload: any
  private orderBy: { col: string; asc: boolean }[] = []
  private lim: number | null = null
  private from_ = 0
  private single_ = false
  private maybe_ = false
  private inserted: Row[] = []
  constructor(private db: FakeDb, private name: string) {}
  select(_cols?: string) { return this }
  insert(v: Row | Row[]) { this.mode = 'insert'; this.payload = v; return this }
  update(v: Row) { this.mode = 'update'; this.payload = v; return this }
  delete() { this.mode = 'delete'; return this }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this }
  neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this }
  in(c: string, vs: any[]) { this.filters.push((r) => vs.includes(r[c])); return this }
  gte(c: string, v: any) { this.filters.push((r) => r[c] >= v); return this }
  is(c: string, v: any) { this.filters.push((r) => (v === null ? r[c] == null : r[c] === v)); return this }
  or(expr: string) {
    const parts = expr.split(',').map((p) => p.match(/^(\w+)\.ilike\.%(.*)%$/)).filter(Boolean) as RegExpMatchArray[]
    this.filters.push((r) => parts.some((m) => String(r[m[1]] ?? '').toLowerCase().includes(m[2].toLowerCase())))
    return this
  }
  order(c: string, o?: { ascending?: boolean }) { this.orderBy.push({ col: c, asc: o?.ascending !== false }); return this }
  limit(n: number) { this.lim = n; return this }
  range(a: number, b: number) { this.from_ = a; this.lim = b - a + 1; return this }
  single() { this.single_ = true; return this }
  maybeSingle() { this.maybe_ = true; return this }
  private run(): { data: any; error: any } {
    const tbl = this.db.t(this.name)
    if (this.mode === 'insert') {
      const rows = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((p: Row) => ({ ...(DEFAULTS[this.name]?.() ?? {}), ...p }))
      for (const r of rows) {
        const u = UNIQUE[this.name]
        if (u && tbl.some((x) => u.every((k) => x[k] === r[k]))) return { data: null, error: { code: '23505', message: 'duplicate' } }
      }
      for (const r of rows) { tbl.push(r); this.db._afterInsert(this.name, r) }
      this.inserted = rows
      return { data: this.single_ || this.maybe_ ? rows[0] : rows, error: null }
    }
    let rows = tbl.filter((r) => this.filters.every((f) => f(r)))
    if (this.mode === 'update') { rows.forEach((r) => Object.assign(r, this.payload)); return { data: null, error: null } }
    if (this.mode === 'delete') {
      rows.forEach((r) => { tbl.splice(tbl.indexOf(r), 1); this.db._afterDelete(this.name, r) })
      return { data: null, error: null }
    }
    for (const o of [...this.orderBy].reverse()) {
      rows = [...rows].sort((a, b) => (a[o.col] > b[o.col] ? 1 : a[o.col] < b[o.col] ? -1 : 0) * (o.asc ? 1 : -1))
    }
    rows = rows.slice(this.from_, this.lim == null ? undefined : this.from_ + this.lim).map((r) => ({ ...r }))
    if (this.single_ || this.maybe_) return { data: rows[0] ?? null, error: null }
    return { data: rows, error: null }
  }
  then<T1 = any, T2 = never>(res?: ((v: any) => T1 | PromiseLike<T1>) | null, rej?: ((e: any) => T2 | PromiseLike<T2>) | null) {
    return Promise.resolve(this.run()).then(res, rej)
  }
}
