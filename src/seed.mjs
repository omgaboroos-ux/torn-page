// Invented people, for the demo and the tests only.
export const SHOPKEEPER = 'demo-shopkeeper'
export const PEOPLE = [
  [
    'Umm Karim',
    'أم كريم',
    [
      ['bread', 150],
      ['milk', 235],
      ['rice', 560],
      ['tea', 180],
      ['eggs', 325],
    ],
    true,
  ],
  [
    'Abu Sami',
    'أبو سامي',
    [
      ['bread', 90],
      ['vegetables', 410],
      ['cash', 200],
      ['rice', 560],
    ],
    true,
  ],
  [
    'Huda',
    'هدى',
    [
      ['milk', 470],
      ['eggs', 325],
      ['bread', 120],
    ],
    true,
  ],
  [
    'Ziad',
    'زياد',
    [
      ['cleaning', 640],
      ['tea', 180],
      ['rice', 1120],
    ],
    true,
  ],
  [
    'Umm Yazan',
    'أم يزن',
    [
      ['bread', 60],
      ['milk', 235],
    ],
    true,
  ],
  [
    'Teacher Rami',
    'الأستاذ رامي',
    [
      ['vegetables', 385],
      ['rice', 560],
      ['eggs', 650],
      ['bread', 150],
    ],
    true,
  ],
  [
    'Salma',
    'سلمى',
    [
      ['tea', 180],
      ['cleaning', 295],
    ],
    false,
  ],
]
// run(role, uid, sql, params) -> rows
export async function seed(run, lang = 'en') {
  const one = async (role, uid, sql, p) => Object.values((await run(role, uid, sql, p))[0])[0]
  const code = await one(
    'authenticated',
    SHOPKEEPER,
    'select open_shop($1,$2)',
    lang === 'ar' ? ['بقالة الياسمين', 'جبل الحسين'] : ['Jasmine Grocery', 'Jabal al-Hussein'],
  )
  const secrets = []
  for (const [en, ar, lines, offers] of PEOPLE) {
    const invite = await one('authenticated', SHOPKEEPER, 'select add_customer($1)', [
      lang === 'ar' ? ar : en,
    ])
    const secret = await one('anon', '', 'select claim_page($1)', [invite])
    secrets.push(secret)
    const book = await one('authenticated', SHOPKEEPER, 'select notebook()')
    const id = book.pages.find((p) => p.name === (lang === 'ar' ? ar : en)).id
    for (const [kind, amount] of lines)
      await run('authenticated', SHOPKEEPER, 'select add_line($1,$2,$3)', [id, kind, amount])
    const page = await one('anon', '', 'select my_page($1)', [secret])
    const ask = page.lines.filter((l) => l.answer === 'waiting' && l.kind !== 'cash')
    for (const l of ask) await run('anon', '', 'select answer_line($1,$2,true)', [secret, l.id])
    if (offers) await run('anon', '', 'select offer_page($1,true)', [secret])
  }
  return { code, secrets }
}
