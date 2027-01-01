import { useCallback, useEffect, useState } from 'react'
import { Customer, Keeper } from './main'
import { keep, live, liveCall, liveDb, type Book } from './db'
import { text, type Lang } from './text'

/** The shopkeeper of a real shop: account, then shop, then the notebook. */
export function Shop({ lang }: { lang: Lang }) {
  const t = text[lang],
    [user, setUser] = useState<string | null>(),
    [book, setBook] = useState<Book | null>(),
    [up, setUp] = useState(false),
    [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false)
  const [email, setEmail] = useState(''),
    [pass, setPass] = useState(''),
    [name, setName] = useState(''),
    [area, setArea] = useState('')
  const load = useCallback(async () => {
    const { data } = await (await live()).auth.getSession(),
      id = data?.session?.user?.id ?? null
    if (id) setBook(await liveCall<Book | null>('keeper', 'notebook'))
    setUser(id)
  }, [])
  useEffect(() => {
    load().catch(() => {
      setUser(null)
      setMsg(t.err)
    })
  }, [load, t.err])
  const busyWith = (f: () => Promise<void>) => async (e: { preventDefault(): void }) => {
    e.preventDefault()
    setBusy(true)
    setMsg('')
    try {
      await f()
    } catch {
      setMsg(t.err)
    }
    setBusy(false)
  }
  if (user === undefined)
    return (
      <main className="wrap demo">
        <p className="msg">{t.wait}</p>
      </main>
    )
  if (!user)
    return (
      <main className="wrap demo">
        <form
          className="card"
          onSubmit={busyWith(async () => {
            const { auth } = await live(),
              { error } = up
                ? await auth.signUp.email({ email, password: pass, name: email.split('@')[0] })
                : await auth.signIn.email({ email, password: pass })
            if (error) setMsg(t.authBad)
            else await load()
          })}
        >
          <h2>{t.shopTitle}</h2>
          <label>
            {t.email}
            <input
              type="email"
              required
              autoComplete="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            {t.pass}
            <input
              type="password"
              required
              minLength={10}
              dir="ltr"
              autoComplete={up ? 'new-password' : 'current-password'}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
            />
          </label>
          {msg && (
            <p role="alert" className="badmsg">
              {msg}
            </p>
          )}
          <button className="btn" disabled={busy}>
            {up ? t.signUp : t.signIn}
          </button>
          <button
            type="button"
            className="plain"
            onClick={() => {
              setUp(!up)
              setMsg('')
            }}
          >
            {up ? t.toIn : t.toUp}
          </button>
        </form>
      </main>
    )
  if (!book)
    return (
      <main className="wrap demo">
        <form
          className="card"
          onSubmit={busyWith(async () => {
            await liveCall('keeper', 'open_shop', { shop_name: name.trim(), shop_area: area.trim() })
            await load()
          })}
        >
          <h2>{t.shopTitle}</h2>
          <label>
            {t.shopName}
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            {t.shopArea}
            <input required maxLength={80} value={area} onChange={(e) => setArea(e.target.value)} />
          </label>
          {msg && (
            <p role="alert" className="badmsg">
              {msg}
            </p>
          )}
          <button className="btn" disabled={busy}>
            {t.start}
          </button>
        </form>
      </main>
    )
  return (
    <main className="wrap demo">
      <Keeper lang={lang} db={liveBook} />
      <button
        className="plain"
        onClick={async () => {
          await (await live()).auth.signOut()
          setBook(null)
          setUser(null)
        }}
      >
        {t.signOut}
      </button>
    </main>
  )
}

/** The customer's phone. The shopkeeper's link is used once and swapped for a secret kept here. */
const liveBook = liveDb('')
const claims = new Map<string, Promise<string | null>>()
export function Me({ lang, invite }: { lang: Lang; invite: string }) {
  const t = text[lang],
    [secret, setSecret] = useState<string | null | undefined>(invite ? undefined : keep.get('me')),
    [, setN] = useState(0)
  useEffect(() => {
    if (!invite) return
    if (!claims.has(invite)) claims.set(invite, liveCall<string | null>('customer', 'claim_page', { invite })) // once, even if React mounts twice
    claims.get(invite)!.then(
      (s) => {
        if (s) {
          keep.set('me', s)
          history.replaceState(null, '', '#/me')
        }
        setSecret(s)
      },
      () => setSecret(null),
    )
  }, [invite])
  const [db, setDb] = useState<ReturnType<typeof liveDb>>()
  useEffect(() => {
    if (secret) setDb(liveDb('', [secret]))
  }, [secret])
  return (
    <main className="wrap demo">
      {secret === undefined ? (
        <p className="msg">{t.wait}</p>
      ) : !secret ? (
        <p className="msg">{t.gone}</p>
      ) : (
        db && <Customer lang={lang} db={db} who={0} setWho={setN} />
      )}
    </main>
  )
}
