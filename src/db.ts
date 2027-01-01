// One interface, two databases. `live` is the Amplify backend. `demo` is a real Postgres
// inside this browser tab, running the same migration file and the same access rules.
export type Role = 'giver' | 'customer' | 'keeper'
export type Call = <T>(role: Role, fn: string, args?: Record<string, unknown>) => Promise<T>
export type Line = {
  id: number
  kind: string
  amount: number
  answer: 'waiting' | 'agreed' | 'wrong'
  day: string | null
}
export type Offer = { offer: string; amount: number; kinds: string[] }
export type Shelf = { shop: string; area: string; enough: boolean; torn: number; pages: Offer[] }
export type MyPage = { shop: string; offered: boolean; balance: number; agreed: number; lines: Line[] }
export type Book = {
  code: string
  name: string
  area: string
  torn: number
  pages: { id: string; name: string; offered: boolean; joined: boolean; balance: number; lines: Line[] }[]
}
export type Promised = { receipt: string; word: string; amount: number }
export type Db = {
  live?: boolean
  call: Call
  code: string
  secrets: string[]
  ask?: (role: Role, sql: string) => Promise<{ rows?: Record<string, unknown>[]; error?: string }>
}

export async function demo(lang: string): Promise<Db> {
  const [{ PGlite }, { seed, SHOPKEEPER }, stub] = await Promise.all([
    import('@electric-sql/pglite'),
    import('./seed.mjs'),
    import('./local-auth.sql?raw'),
  ])
  const files = import.meta.glob('../migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  const db = new PGlite()
  await db.exec(stub.default)
  for (const f of Object.keys(files).sort()) await db.exec(files[f])
  const as = (role: string, uid: string, sql: string, p: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.uid', $1, true)", [uid])
      await tx.exec(`set local role ${role}`)
      return (await tx.query(sql, p)).rows as Record<string, unknown>[]
    })
  const who = (r: Role): [string, string] => (r === 'keeper' ? ['authenticated', SHOPKEEPER] : ['anon', ''])
  const { code, secrets } = await seed(as, lang)
  return {
    code,
    secrets,
    async call<T>(role: Role, fn: string, args: Record<string, unknown> = {}) {
      const k = Object.keys(args)
      const rows = await as(
        ...who(role),
        `select ${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`,
        Object.values(args),
      )
      return rows[0]?.r as T
    },
    async ask(role, sql) {
      if (!/^\s*(select|with|table)\b/i.test(sql)) return { error: 'Only questions here: start with select.' }
      try {
        return { rows: (await as(...who(role), sql)).slice(0, 8) }
      } catch (e) {
        return { error: (e as Error).message }
      }
    },
  }
}

type Backend = Awaited<ReturnType<typeof connect>>
async function connect() {
  const { createClient } = await import('@aws-amplifygen3/backend-client-js')
  return createClient<any>(
    import.meta.env.AMPLIFY_BACKEND_URL,
    import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  )
}
let backend: Promise<Backend> | undefined
export const isLive = !!import.meta.env.AMPLIFY_BACKEND_URL
export const live = () => (backend ??= connect())
export const liveDb = (code: string, secrets: string[] = []): Db => ({
  code,
  secrets,
  live: true,
  call: liveCall,
})
// Small things this phone remembers. Storage can be blocked, so every use is guarded.
export const keep = {
  get: (k: string) => {
    try {
      return localStorage.getItem('tornpage.' + k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string | null) => {
    try {
      v === null ? localStorage.removeItem('tornpage.' + k) : localStorage.setItem('tornpage.' + k, v)
    } catch {
      /* private mode */
    }
  },
}
export const liveCall: Call = async <T>(_: Role, fn: string, args = {}) => {
  const { data, error } = await (await live()).rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}
