import { Component, StrictMode, useCallback, type ReactNode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/alexandria'
import '@fontsource/aref-ruqaa/400.css'
import '@fontsource/aref-ruqaa/700.css'
import './style.css'
import { Icon, Sheet } from './Sheet'
import {
  demo,
  isLive,
  keep,
  liveDb,
  type Book,
  type Db,
  type MyPage,
  type Promised,
  type Role,
  type Shelf,
} from './db'
import { Shop, Me } from './Live'
import { money, text, unword, word, type Lang } from './text'

type View = 'giver' | 'keeper' | 'customer' | 'nosy'
const views: View[] = ['giver', 'keeper', 'customer', 'nosy']
const route = () => {
  const h = location.hash.replace(/^#\/?/, '')
  return h.startsWith('demo') ? (views.find((v) => h.endsWith(v)) ?? 'giver') : null
}
const liveRoute = () => {
  const m = location.hash.match(/^#\/(shop|s|p|me)(?:\/([a-z0-9-]+))?$/)
  return isLive && m ? { to: m[1], arg: m[2] ?? '' } : null
}
export const go = (v: View | null) => {
  location.hash = v ? `/demo/${v}` : '/'
  scrollTo(0, 0)
}

function App() {
  const [lang, setLang] = useState<Lang>(() => (/^ar/i.test(navigator.language) ? 'ar' : 'en'))
  const [view, setView] = useState(route),
    [at, setAt] = useState(liveRoute),
    t = text[lang]
  useEffect(() => {
    const f = () => {
      setView(route())
      setAt(liveRoute())
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])
  return (
    <>
      <header className="bar">
        <a className="brand" href="#/">
          {t.home}
        </a>
        <button
          className="plain"
          lang={lang === 'ar' ? 'en' : 'ar'}
          onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
        >
          {t.switch}
        </button>
      </header>
      {at?.to === 'shop' ? (
        <Shop lang={lang} />
      ) : at?.to === 's' ? (
        <Give key={at.arg} lang={lang} code={at.arg} />
      ) : at ? (
        <Me key={at.arg} lang={lang} invite={at.to === 'p' ? at.arg : ''} />
      ) : view ? (
        <Demo key={lang} lang={lang} view={view} />
      ) : (
        <Home lang={lang} />
      )}
      <footer>{t.foot}</footer>
    </>
  )
}

const SAMPLE = [
  ['bread', 150],
  ['milk', 235],
  ['rice', 560],
  ['tea', 180],
] as const
function Rows({ lang, lines }: { lang: Lang; lines: readonly (readonly [string, number])[] }) {
  return (
    <ul className="rows">
      {lines.map(([k, a], i) => (
        <li key={i}>
          <Icon kind={k} />
          <span>{text[lang].kinds[k]}</span>
          <b>{money(lang, a)}</b>
        </li>
      ))}
    </ul>
  )
}

function Home({ lang }: { lang: Lang }) {
  const t = text[lang],
    [torn, setTorn] = useState(false),
    [n, setN] = useState(3)
  const sum = SAMPLE.reduce((a, l) => a + l[1], 0)
  return (
    <main>
      <section className="hero wrap">
        <div>
          <h1>{t.title}</h1>
          <p className="lead">{t.lead}</p>
          <button className="btn big" onClick={() => go('giver')}>
            {t.tryDemo}
          </button>
          {isLive && (
            <a className="plain" href="#/shop">
              {t.openShop}
            </a>
          )}
        </div>
        <div className="pad">
          <Sheet
            key={n}
            seed={n}
            tear
            label={t.tearBtn}
            onTorn={() => setTorn(true)}
            under={
              <div className="after">
                <p className="ink">{t.tornNote}</p>
                {torn && (
                  <button
                    className="plain"
                    onClick={() => {
                      setTorn(false)
                      setN(n + 1)
                    }}
                  >
                    {t.again}
                  </button>
                )}
              </div>
            }
          >
            <p className="ink name">
              <span className="blot" />
            </p>
            <Rows lang={lang} lines={SAMPLE} />
            <p className="sum">
              <span>{t.total}</span>
              <b>{money(lang, sum)}</b>
            </p>
          </Sheet>
          <p className="hint">{torn ? '' : t.tearHint}</p>
        </div>
      </section>
      <section className="white">
        <div className="wrap">
          <h2>{t.sameTitle}</h2>
          <p className="lead">{t.sameLead}</p>
          <div className="three">
            <figure>
              <figcaption>
                <b>{t.seesGiver}</b>
                {t.gNote}
              </figcaption>
              <Sheet>
                <p className="ink name">
                  <span className="blot" />
                </p>
                <p className="ink huge">{money(lang, 1200)}</p>
                <p className="icons">
                  {SAMPLE.map(([k]) => (
                    <Icon key={k} kind={k} />
                  ))}
                </p>
              </Sheet>
            </figure>
            <figure>
              <figcaption>
                <b>{t.seesKeeper}</b>
                {t.kNote}
              </figcaption>
              <Sheet>
                <p className="ink name">{lang === 'ar' ? 'أم كريم' : 'Umm Karim'}</p>
                <Rows lang={lang} lines={SAMPLE.slice(0, 3)} />
              </Sheet>
            </figure>
            <figure>
              <figcaption>
                <b>{t.seesCustomer}</b>
                {t.cNote}
              </figcaption>
              <Sheet>
                <p className="ink huge ok">{t.clean}</p>
                <p className="soft">{t.cleanNote}</p>
              </Sheet>
            </figure>
          </div>
          <p className="cash">{t.cash}</p>
        </div>
      </section>
      <section className="wrap refuse">
        <div>
          <h2>{t.refuseTitle}</h2>
          <p className="lead">{t.refuse}</p>
          <button className="btn big" onClick={() => go('nosy')}>
            {t.tryNosy}
          </button>
        </div>
        <pre dir="ltr" className="term">
          <i>giver &gt;</i> select name from customers{'\n'}
          <b>permission denied for table customers</b>
          {'\n\n'}
          <i>shopkeeper &gt;</i> select * from promises{'\n'}
          <b>permission denied for table promises</b>
        </pre>
      </section>
    </main>
  )
}

function Demo({ lang, view }: { lang: Lang; view: View }) {
  const t = text[lang],
    [db, setDb] = useState<Db>(),
    [bad, setBad] = useState(false)
  const [mine, setMine] = useState<Promised>(),
    [picked, setPicked] = useState<Shelf['pages'][number]>(),
    [who, setWho] = useState(0)
  useEffect(() => {
    let on = true
    demo(lang).then(
      (d) => on && setDb(d),
      (e) => {
        console.error(e)
        on && setBad(true)
      },
    )
    return () => {
      on = false
    }
  }, [lang])
  return (
    <main className="wrap demo">
      <nav className="tabs">
        {views.map((v) => (
          <button key={v} aria-current={v === view ? 'page' : undefined} onClick={() => go(v)}>
            {t.roles[v]}
          </button>
        ))}
      </nav>
      <p className="note">{t.demoNote}</p>
      {bad ? (
        <p className="msg">{t.broken}</p>
      ) : !db ? (
        <p className="msg">{t.loading}</p>
      ) : view === 'giver' ? (
        <Giver {...{ lang, db, mine, setMine, picked, setPicked }} />
      ) : view === 'keeper' ? (
        <Keeper {...{ lang, db, mine }} />
      ) : view === 'customer' ? (
        <Customer {...{ lang, db, who, setWho }} />
      ) : (
        <Nosy {...{ lang, db }} />
      )}
    </main>
  )
}

function useData<R>(load: () => Promise<R>) {
  const [d, set] = useState<R>(),
    [, fail] = useState(),
    again = useCallback(
      () =>
        load().then(set, (e) =>
          fail(() => {
            throw e
          }),
        ),
      [load],
    )
  useEffect(() => {
    again()
  }, [again])
  return [d, again] as const
}

function Give({ lang, code }: { lang: Lang; code: string }) {
  // the giver's link of a real shop
  const [db] = useState(() => liveDb(code)),
    old = keep.get('gift.' + code)
  const [s, setS] = useState<{ mine?: Promised; picked?: Shelf['pages'][number] }>(() => {
    try {
      return old ? JSON.parse(old) : {}
    } catch {
      return {}
    }
  })
  useEffect(() => keep.set('gift.' + code, s.mine ? JSON.stringify(s) : null), [s, code])
  return (
    <main className="wrap demo">
      <Giver
        lang={lang}
        db={db}
        mine={s.mine}
        setMine={(mine) => setS((x) => ({ ...x, mine }))}
        picked={s.picked}
        setPicked={(picked) => setS((x) => ({ ...x, picked }))}
      />
    </main>
  )
}

function Giver({
  lang,
  db,
  mine,
  setMine,
  picked,
  setPicked,
}: {
  lang: Lang
  db: Db
  mine?: Promised
  setMine: (p?: Promised) => void
  picked?: Shelf['pages'][number]
  setPicked: (p?: Shelf['pages'][number]) => void
}) {
  const t = text[lang],
    [done, setDone] = useState(false)
  const [shelf, again] = useData(
    useCallback(() => db.call<Shelf>('giver', 'offered_pages', { shop_code: db.code }), [db]),
  )
  const [state, look] = useData(
    useCallback(
      async () => (mine ? db.call<string>('giver', 'receipt', { secret: mine.receipt }) : null),
      [db, mine],
    ),
  )
  useEffect(() => {
    if (!db.live || !mine || state !== 'promised') return
    const i = setInterval(look, 6000)
    return () => clearInterval(i)
  }, [db, mine, state, look])
  if (!shelf) return <p className="msg">{shelf === null ? t.noShop : t.wait}</p>
  const reset = () => {
    setMine()
    setPicked()
    setDone(false)
    again()
  }
  if (mine && picked)
    return (
      <div className="split">
        <div className="pad small">
          <Sheet
            key={state}
            tear={state === 'paid'}
            label={t.tearBtn}
            onTorn={() => setDone(true)}
            seed={11}
            under={
              <div className="after">
                <p className="ink">{t.tornNote}</p>
              </div>
            }
          >
            <OfferFace lang={lang} o={picked} />
          </Sheet>
        </div>
        <div>
          {done ? (
            <>
              <h2>{t.doneGiver}</h2>
              {!db.live && (
                <button className="btn big" onClick={() => go('customer')}>
                  {t.nextCustomer}
                </button>
              )}
              <button className="plain" onClick={reset}>
                {t.back}
              </button>
            </>
          ) : state === 'paid' ? (
            <>
              <h2>{t.yours}</h2>
              <p className="lead">{t.tearHint}</p>
            </>
          ) : state === 'late' ? (
            <>
              <h2>{t.late}</h2>
              <button className="btn" onClick={reset}>
                {t.back}
              </button>
            </>
          ) : (
            <>
              <p className="lead">{t.wordTitle}</p>
              <p className="word">{word(lang, mine.word)}</p>
              <p>{t.wordNote.replace('{a}', money(lang, mine.amount))}</p>
              <p className="soft">{t.waitKeeper}</p>
              {!db.live && (
                <button className="btn big" onClick={() => go('keeper')}>
                  {t.nextKeeper}
                </button>
              )}
              <button className="plain" onClick={reset}>
                {t.other}
              </button>
            </>
          )}
        </div>
      </div>
    )
  return (
    <>
      <h2>
        {shelf.shop}
        {lang === 'ar' ? '، ' : ', '}
        {shelf.area}
      </h2>
      <p className="lead">
        {shelf.enough ? t.pages : t.few}
        {shelf.torn > 0 && (
          <>
            <br />
            {t.torn}: {shelf.torn.toLocaleString(lang === 'ar' ? 'ar-JO-u-nu-arab' : 'en')}
          </>
        )}
      </p>
      <div className="shelf">
        {shelf.pages.map((o) => (
          <Sheet key={o.offer}>
            <OfferFace lang={lang} o={o} />
            <button
              className="btn"
              onClick={async () => {
                const p = await db.call<Promised | null>('giver', 'promise', { offer: o.offer })
                if (p) {
                  setPicked(o)
                  setMine(p)
                } else again()
              }}
            >
              {t.pick}
            </button>
          </Sheet>
        ))}
      </div>
    </>
  )
}
const OfferFace = ({ lang, o }: { lang: Lang; o: Shelf['pages'][number] }) => (
  <>
    <p className="ink name">
      <span className="blot" />
    </p>
    <p className="ink huge">{money(lang, o.amount)}</p>
    <p className="icons">
      {o.kinds.map((k) => (
        <span key={k}>
          <Icon kind={k} />
          {text[lang].kinds[k]}
        </span>
      ))}
    </p>
  </>
)

const Copy = ({ lang, s }: { lang: Lang; s: string }) => {
  const [d, set] = useState(false)
  return (
    <button
      type="button"
      className="plain"
      onClick={() => navigator.clipboard.writeText(s).then(() => set(true))}
    >
      {d ? text[lang].copied : text[lang].copy}
    </button>
  )
}

export function Keeper({ lang, db, mine }: { lang: Lang; db: Db; mine?: Promised }) {
  const t = text[lang],
    [say, setSay] = useState(''),
    [msg, setMsg] = useState(''),
    [open, setOpen] = useState(0),
    [ok, setOk] = useState(false)
  const [kind, setKind] = useState('bread'),
    [amt, setAmt] = useState(''),
    [link, setLink] = useState(''),
    [nm, setNm] = useState('')
  const [book, again] = useData(useCallback(() => db.call<Book>('keeper', 'notebook'), [db]))
  useEffect(() => {
    if (!db.live) return
    const i = setInterval(again, 8000)
    return () => clearInterval(i)
  }, [db, again])
  if (!book) return null
  const c = book.pages[open],
    waiting = mine && !ok
  const take = async () => {
    const r = await db.call<{ ok: boolean; amount?: number; why?: 'unknown_word' | 'already_gone' }>(
      'keeper',
      'take_gift',
      { spoken: unword(say) },
    )
    setOk(r.ok)
    setMsg(r.ok ? t.gotOk.replace('{a}', money(lang, r.amount!)) : t[r.why!])
    if (r.ok) setSay('')
    again()
  }
  return (
    <>
      <h2>
        {book.name}
        {lang === 'ar' ? '، ' : ', '}
        {book.area}
      </h2>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault()
          take()
        }}
      >
        <label htmlFor="w">{t.wordAsk}</label>
        <div className="row">
          <input
            id="w"
            value={say}
            onChange={(e) => setSay(e.target.value)}
            placeholder={waiting ? word(lang, mine.word) : ''}
            autoComplete="off"
          />
          <button className="btn" disabled={!say.trim()}>
            {t.got}
          </button>
        </div>
        {msg && (
          <p role="status" className={ok ? 'good' : 'badmsg'}>
            {msg}{' '}
            {ok && !db.live && (
              <button type="button" className="plain" onClick={() => go('giver')}>
                {t.roles.giver}
              </button>
            )}
          </p>
        )}
      </form>
      {db.live && (
        <p className="linkbox">
          <b>{t.share}</b> <code dir="ltr">{`${location.origin}/#/s/${book.code}`}</code>{' '}
          <Copy lang={lang} s={`${location.origin}/#/s/${book.code}`} />
          <br />
          {book.pages.length ? t.shareNote : t.empty}
        </p>
      )}
      <div className="split book">
        <ul className="names">
          {book.pages.map((p, i) => (
            <li key={p.id}>
              <button
                aria-current={i === open ? 'true' : undefined}
                onClick={() => {
                  setOpen(i)
                  setLink('')
                }}
              >
                <span>
                  {p.name}
                  {p.offered && <small>{t.openTo}</small>}
                </span>
                <b className={p.balance < 0 ? 'plus' : ''}>
                  {p.balance < 0 ? `${t.credit.split(' ').at(-1)} ` : ''}
                  {money(lang, Math.abs(p.balance))}
                </b>
              </button>
            </li>
          ))}
          <li>
            <form
              className="row"
              onSubmit={async (e) => {
                e.preventDefault()
                const s = await db.call<string>('keeper', 'add_customer', { customer_name: nm.trim() })
                setNm('')
                await again()
                setOpen(book.pages.length)
                setLink(db.live ? `${location.origin}/#/p/${s}` : `…/#/p/${s.slice(0, 10)}…`)
              }}
            >
              <input
                aria-label={t.addCustomer}
                placeholder={t.addCustomer}
                value={nm}
                onChange={(e) => setNm(e.target.value)}
                maxLength={80}
              />
              <button className="btn" disabled={!nm.trim()}>
                +
              </button>
            </form>
          </li>
        </ul>
        {c && (
          <Sheet>
            <p className="ink name">{c.name}</p>
            {link && (
              <p className="linkbox">
                <b>{t.link}</b> <code dir="ltr">{link}</code>
                {db.live && <Copy lang={lang} s={link} />}
                <br />
                {t.linkNote}
              </p>
            )}
            <ul className="rows">
              {c.lines.map((l) => (
                <li
                  key={l.id}
                  className={
                    l.answer === 'wrong' ? 'struck' : l.kind === 'cash' || l.kind === 'gift' ? 'minus' : ''
                  }
                >
                  <Icon kind={l.kind} />
                  <span>
                    {t.kinds[l.kind]}
                    {l.answer === 'waiting' && l.kind !== 'cash' && <small>{t.waitingN}</small>}
                    {l.answer === 'wrong' && <small>{t.wrongMark}</small>}
                  </span>
                  <b>
                    {l.kind === 'cash' || l.kind === 'gift' ? '−' : ''}
                    {money(lang, l.amount)}
                  </b>
                </li>
              ))}
            </ul>
            <p className="sum">
              <span>{t.total}</span>
              <b>{money(lang, c.balance)}</b>
            </p>
            <form
              className="row addline"
              onSubmit={async (e) => {
                e.preventDefault()
                await db.call('keeper', 'add_line', {
                  customer: c.id,
                  line_kind: kind,
                  line_amount: Math.round(+amt * 100),
                })
                setAmt('')
                again()
              }}
            >
              <select aria-label={t.add} value={kind} onChange={(e) => setKind(e.target.value)}>
                {Object.keys(t.kinds)
                  .filter((k) => k !== 'gift')
                  .map((k) => (
                    <option key={k} value={k}>
                      {t.kinds[k]}
                    </option>
                  ))}
              </select>
              <input
                aria-label={t.cur}
                inputMode="decimal"
                type="number"
                min=".01"
                max="1000"
                step=".01"
                placeholder={t.cur}
                value={amt}
                onChange={(e) => setAmt(e.target.value)}
              />
              <button className="btn" disabled={!(+amt > 0)}>
                {t.add}
              </button>
            </form>
          </Sheet>
        )}
      </div>
    </>
  )
}

export function Customer({
  lang,
  db,
  who,
  setWho,
}: {
  lang: Lang
  db: Db
  who: number
  setWho: (n: number) => void
}) {
  const t = text[lang],
    secret = db.secrets[who],
    [names] = useData(
      useCallback(
        async () =>
          db.live ? [] : db.call<Book>('keeper', 'notebook').then((b) => b.pages.map((p) => p.name)),
        [db],
      ),
    )
  const [all] = useData(
    useCallback(
      () => Promise.all(db.secrets.map((s) => db.call<MyPage>('customer', 'my_page', { secret: s }))),
      [db],
    ),
  )
  const [page, again] = useData(
    useCallback(() => db.call<MyPage>('customer', 'my_page', { secret }), [db, secret]),
  )
  const [first, setFirst] = useState(true)
  useEffect(() => {
    if (!db.live) return
    const i = setInterval(again, 8000)
    return () => clearInterval(i)
  }, [db, again]) // the page clears while she looks at it
  useEffect(() => {
    if (first && all) {
      const g = all.findIndex((p) => p.lines.some((l) => l.kind === 'gift'))
      if (g >= 0) setWho(g)
      setFirst(false)
    }
  }, [all, first, setWho])
  if (!page || !names) return null
  const ask = page.lines.filter((l) => l.answer === 'waiting' && l.kind !== 'cash'),
    gift = page.lines.some((l) => l.kind === 'gift') && page.balance <= 0
  return (
    <>
      {db.live ? (
        <p className="note">{t.saved}</p>
      ) : (
        <p className="row which">
          <label htmlFor="who">{t.which}</label>
          <select id="who" value={who} onChange={(e) => setWho(+e.target.value)}>
            {db.secrets.map((_, i) => (
              <option key={i} value={i}>
                {names[i]}
              </option>
            ))}
          </select>
        </p>
      )}
      <div className="phone">
        <Sheet>
          <p className="soft">
            {t.mine} {page.shop}
          </p>
          {gift ? (
            <>
              <p className="ink huge ok">{t.clean}</p>
              <p>{t.cleanNote}</p>
            </>
          ) : (
            <p className="ink huge">
              {page.balance > 0 ? `${t.owe} ${money(lang, page.balance)}` : t.nothing}
            </p>
          )}
          {page.balance < 0 && (
            <p className="soft">
              {t.credit}: {money(lang, -page.balance)}
            </p>
          )}
          <ul className="rows">
            {page.lines.map((l) => (
              <li
                key={l.id}
                className={
                  l.answer === 'wrong' ? 'struck' : l.kind === 'cash' || l.kind === 'gift' ? 'minus' : ''
                }
              >
                <Icon kind={l.kind} />
                <span>{t.kinds[l.kind]}</span>
                {ask.includes(l) ? (
                  <span className="yn">
                    <b>{money(lang, l.amount)}</b>
                    {[true, false].map((y) => (
                      <button
                        key={String(y)}
                        className={y ? 'btn' : 'plain'}
                        onClick={async () => {
                          await db.call('customer', 'answer_line', { secret, line: l.id, agree: y })
                          again()
                        }}
                      >
                        {y ? t.agree : t.wrong}
                      </button>
                    ))}
                  </span>
                ) : (
                  <b>
                    {l.kind === 'cash' || l.kind === 'gift' ? '−' : ''}
                    {money(lang, l.amount)}
                  </b>
                )}
              </li>
            ))}
          </ul>
          {page.agreed > 0 && (
            <label className="let">
              <input
                type="checkbox"
                checked={page.offered}
                onChange={async (e) => {
                  await db.call('customer', 'offer_page', { secret, yes: e.target.checked })
                  again()
                }}
              />
              <span>
                <b>{t.let}</b>
                {t.letNote}
              </span>
            </label>
          )}
        </Sheet>
      </div>
    </>
  )
}

function Nosy({ lang, db }: { lang: Lang; db: Db }) {
  const t = text[lang],
    [role, setRole] = useState<Role>('giver'),
    [q, setQ] = useState(t.qs[0][2]),
    [a, setA] = useState<Awaited<ReturnType<NonNullable<Db['ask']>>>>()
  const ask = async (r: Role, s: string) => {
    const f = s.replace('{code}', db.code)
    setRole(r)
    setQ(f)
    setA(undefined)
    setA(await db.ask!(r, f))
  }
  return (
    <>
      <h2>{t.nosyTitle}</h2>
      <p className="lead">{t.nosyLead}</p>
      <div className="split nosy">
        <ul className="qs">
          {t.qs.map(([r, label, s]) => (
            <li key={label}>
              <button onClick={() => ask(r as Role, s)}>
                <small>{t.roles[r as Role]}</small>
                {label}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="term"
          onSubmit={(e) => {
            e.preventDefault()
            ask(role, q)
          }}
        >
          <div className="row">
            <label htmlFor="r">{t.as}</label>
            <select id="r" value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {(['giver', 'customer', 'keeper'] as Role[]).map((r) => (
                <option key={r} value={r}>
                  {t.roles[r]}
                </option>
              ))}
            </select>
          </div>
          <textarea
            dir="ltr"
            aria-label="SQL"
            spellCheck={false}
            rows={3}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className="btn">{t.askBtn}</button>
          <div role="status" className="answer">
            {a &&
              (a.error ? (
                <>
                  <b className="deny">{t.no}</b>
                  <code dir="ltr">{a.error}</code>
                </>
              ) : a.rows!.length ? (
                <>
                  <b>{t.yes}</b>
                  <pre dir="ltr">{JSON.stringify(a.rows, null, 1).slice(0, 1400)}</pre>
                </>
              ) : (
                <b>{t.zero}</b>
              ))}
          </div>
        </form>
      </div>
    </>
  )
}

class Guard extends Component<{ children: ReactNode; lang?: string }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() {
    return { bad: true }
  }
  render() {
    const t = text[document.documentElement.lang === 'ar' ? 'ar' : 'en']
    return this.state.bad ? (
      <p className="msg">
        {t.err}{' '}
        <button className="btn" onClick={() => location.reload()}>
          ↻
        </button>
      </p>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Guard>
      <App />
    </Guard>
  </StrictMode>,
)
