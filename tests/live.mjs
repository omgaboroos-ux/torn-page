// Plays the whole story against a deployed preview, then tries to find out who. Never run it on production.
// AMPLIFY_BACKEND_URL=... AMPLIFY_BACKEND_PUBLISHABLE_KEY=... node tests/live.mjs
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { randomBytes } from 'node:crypto'
const { AMPLIFY_BACKEND_URL: url, AMPLIFY_BACKEND_PUBLISHABLE_KEY: key } = process.env
const client = () => createClient(url, key),
  anon = client(),
  keeper = client(),
  other = client()
let bad = 0
const ok = (name, yes, more = '') => {
  if (!yes) bad++
  console.log(yes ? 'ok  ' : 'FAIL', name, more)
}
const rpc = async (c, f, a) => {
  const { data, error } = await c.rpc(f, a)
  if (error) throw Object.assign(new Error(f + ': ' + error.message), error)
  return data
}
const denied = async (name, p) => {
  const { data, error } = await p
  ok(name, !!error || (Array.isArray(data) && !data.length), error ? error.code : JSON.stringify(data))
}
const tag = randomBytes(4).toString('hex'),
  mails = ['a', 'b'].map((x) => `test-${tag}-${x}@example.com`)
for (const [c, email] of [
  [keeper, mails[0]],
  [other, mails[1]],
]) {
  const { error } = await c.auth.signUp.email({
    email,
    password: randomBytes(12).toString('base64url'),
    name: 'test',
  })
  ok('sign up', !error, error?.code)
}
ok('no shop yet', (await rpc(keeper, 'notebook')) === null)
const code = await rpc(keeper, 'open_shop', { shop_name: 'Test shop', shop_area: 'Test' }),
  secrets = []
for (let i = 0; i < 6; i++) {
  const secret = await rpc(anon, 'claim_page', {
    invite: await rpc(keeper, 'add_customer', { customer_name: 'SecretName' + i }),
  })
  secrets.push(secret)
  const id = (await rpc(keeper, 'notebook')).pages.find((p) => p.name === 'SecretName' + i).id
  await rpc(keeper, 'add_line', { customer: id, line_kind: 'bread', line_amount: 135 + i * 100 })
  await rpc(anon, 'answer_line', {
    secret,
    line: (await rpc(anon, 'my_page', { secret })).lines[0].id,
    agree: true,
  })
  await rpc(anon, 'offer_page', { secret, yes: true })
}
const shelf = await rpc(anon, 'offered_pages', { shop_code: code })
ok('giver sees 6 pages', shelf.pages.length === 6)
ok('and no name', !JSON.stringify(shelf).includes('SecretName'))
for (const t of ['shops', 'customers', 'lines', 'promises'])
  await denied('giver reads ' + t, anon.from(t).select('*'))
await denied('giver calls notebook', anon.rpc('notebook'))
await denied('other shopkeeper reads customers', other.from('customers').select('id,name'))
await denied('shopkeeper reads promises', keeper.from('promises').select('*'))
await denied('shopkeeper reads secrets', keeper.from('customers').select('secret_hash,offer_id'))
const p = await rpc(anon, 'promise', { offer: shelf.pages[0].offer })
ok('other shop cannot take it', !(await rpc(other, 'take_gift', { spoken: p.word })).ok)
ok('shopkeeper takes the cash', (await rpc(keeper, 'take_gift', { spoken: p.word })).ok)
ok('giver may tear', (await rpc(anon, 'receipt', { secret: p.receipt })) === 'paid')
const mine = await Promise.all(secrets.map((secret) => rpc(anon, 'my_page', { secret })))
ok('one page is clear', mine.filter((m) => m.lines.some((l) => l.kind === 'gift' && !l.day)).length === 1)
console.log(bad ? `${bad} FAILED` : 'ALL OK', '| test users:', mails.join(' '))
