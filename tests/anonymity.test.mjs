import { test, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { seed, SHOPKEEPER } from '../src/seed.mjs'

let db, code, secrets
const run = (role, uid, sql, p = []) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [uid])
    await tx.exec(`set local role ${role}`)
    return (await tx.query(sql, p)).rows
  })
const one = async (...a) => Object.values((await run(...a))[0])[0]
const giver = (sql, p) => run('anon', '', sql, p),
  giver1 = (sql, p) => one('anon', '', sql, p)
const keeper = (sql, p) => one('authenticated', SHOPKEEPER, sql, p)
const refused = (p) => assert.rejects(p, (e) => e.code === '42501')

before(async () => {
  db = new PGlite()
  await db.exec(readFileSync('src/local-auth.sql', 'utf8'))
  for (const f of readdirSync('migrations').sort()) await db.exec(readFileSync('migrations/' + f, 'utf8'))
  ;({ code, secrets } = await seed(run))
})

test('a giver reads no table at all', async () => {
  for (const t of ['shops', 'customers', 'lines', 'promises']) await refused(giver(`select * from ${t}`))
})
test('what a giver sees holds no name and no customer id', async () => {
  const r = await giver1('select offered_pages($1)', [code]),
    book = await keeper('select notebook()'),
    text = JSON.stringify(r)
  assert.equal(r.pages.length, 6)
  for (const p of book.pages) {
    assert.ok(!text.includes(p.name))
    assert.ok(!text.includes(p.id))
  }
  assert.deepEqual(Object.keys(r.pages[0]).sort(), ['amount', 'kinds', 'offer'])
  assert.ok(
    r.pages.every((p) => p.amount % 100 === 0),
    'whole amounts only',
  )
})
test('a giver cannot call the shopkeeper functions', async () => {
  for (const f of ['notebook()', "take_gift('moon 100')", "add_customer('x')", "open_shop('x','y')"])
    await refused(giver('select ' + f))
  await refused(giver('select private.balance(gen_random_uuid(), true)'))
})
test('another shopkeeper sees nothing of this notebook', async () => {
  const other = (sql, p) => run('authenticated', 'other', sql, p)
  assert.equal((await other('select id from customers')).length, 0)
  assert.equal((await other('select * from lines')).length, 0)
  const id = (await keeper('select notebook()')).pages[0].id
  await refused(other("select add_line($1,'bread',100)", [id]))
})
test('the shopkeeper cannot read promises or secrets, offer a page, or agree for a customer', async () => {
  const k = (sql, p) => run('authenticated', SHOPKEEPER, sql, p)
  await refused(k('select * from promises'))
  await refused(k('select secret_hash from customers'))
  await refused(k('select offer_id from customers'))
  await refused(k('update customers set offered = true'))
  await refused(k("update lines set answer = 'agreed'"))
  const id = (await keeper('select notebook()')).pages[0].id
  await refused(
    k("insert into lines (customer_id, kind, amount, answer) values ($1,'rice',900,'agreed')", [id]),
  )
  await refused(k("select add_line($1,'gift',900)", [id]))
})
test('a line the customer has not agreed to never reaches a giver', async () => {
  const before = await giver1('select offered_pages($1)', [code]),
    sum = (r) => r.pages.reduce((a, p) => a + p.amount, 0)
  const id = (await keeper('select notebook()')).pages[0].id
  await keeper("select add_line($1,'rice',50000)", [id])
  assert.equal(sum(await giver1('select offered_pages($1)', [code])), sum(before))
  const l = (await giver1('select my_page($1)', [secrets[0]])).lines.at(-1)
  assert.equal(await giver1('select answer_line($1,$2,true)', [secrets[1], l.id]), false, 'not his line')
  assert.equal(await giver1('select answer_line($1,$2,false)', [secrets[0], l.id]), true)
  assert.equal(await giver1('select answer_line($1,$2,true)', [secrets[0], l.id]), false, 'answered once')
})
test('an invitation works once', async () => {
  const inv = await keeper("select add_customer('Test')")
  const s = await giver1('select claim_page($1)', [inv])
  assert.ok(s && s !== inv)
  assert.equal(await giver1('select claim_page($1)', [inv]), null)
  assert.equal(await giver1('select my_page($1)', [inv]), null)
})
test('a promise changes nothing until the shopkeeper has the cash', async () => {
  const { pages } = await giver1('select offered_pages($1)', [code]),
    pick = pages[2]
  const a = await giver1('select promise($1)', [pick.offer]),
    b = await giver1('select promise($1)', [pick.offer])
  assert.equal((await giver1('select offered_pages($1)', [code])).pages.length, 6)
  assert.equal(
    (await one('authenticated', 'other', 'select take_gift($1)', [a.word])).ok,
    false,
    'another shop',
  )
  assert.deepEqual(await keeper('select take_gift($1)', [a.word]), { ok: true, amount: pick.amount })
  assert.equal(await giver1('select receipt($1)', [a.receipt]), 'paid')
  assert.equal((await keeper('select take_gift($1)', [a.word])).ok, false, 'a word pays once')
  assert.equal((await keeper('select take_gift($1)', [b.word])).why, 'already_gone')
})
test('the customer sees a gift with no giver, no word and no date', async () => {
  const mine = (await Promise.all(secrets.map((s) => giver1('select my_page($1)', [s])))).find((p) =>
    p.lines.some((l) => l.kind === 'gift'),
  )
  const gift = mine.lines.find((l) => l.kind === 'gift')
  assert.deepEqual(Object.keys(gift).sort(), ['amount', 'answer', 'day', 'id', 'kind'])
  assert.equal(gift.day, null)
  assert.ok(mine.balance <= 0 && mine.balance > -100)
  assert.equal(mine.offered, false)
})
test('with fewer than five pages nothing is shown', async () => {
  assert.equal((await giver1('select offered_pages($1)', [code])).pages.length, 5)
  const id = (await giver1('select offered_pages($1)', [code])).pages[0].offer
  let i = 0
  for (const s of secrets)
    if ((await giver1('select my_page($1)', [s])).offered && i++ < 1)
      await giver1('select offer_page($1,false)', [s])
  const r = await giver1('select offered_pages($1)', [code])
  assert.equal(r.enough, false)
  assert.deepEqual(r.pages, [])
  assert.equal(await giver1('select promise($1)', [id]), null, 'not even with an old page number')
})
test('a page gets a new number every time it changes', async () => {
  // Which page the giver paid above is random, so take the ones that still owe something.
  const owing = []
  for (const s of secrets) if ((await giver1('select my_page($1)', [s])).agreed > 0) owing.push(s)
  for (const s of owing) await giver1('select offer_page($1,true)', [s])
  const offers = async () => (await giver1('select offered_pages($1)', [code])).pages.map((p) => p.offer)
  const before = await offers()
  await giver1('select offer_page($1,true)', [owing[0]])
  const after = await offers()
  assert.equal(before.length, owing.length)
  assert.equal(after.filter((o) => !before.includes(o)).length, 1)
})
