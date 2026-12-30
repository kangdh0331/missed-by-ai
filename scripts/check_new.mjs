// '새로 나온 답'과 '사라진 답' 가운데 다른 주에 표기만 다르게 나온 것을 뺀다. build_data.py가 끝에 부른다.
// node scripts/check_new.mjs web/data/items.json
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { brandOf, findNames, norm, sameModel } from '../web/src/match.js'

const file = process.argv[2]
const data = JSON.parse(readFileSync(file, 'utf8'))
let left = 0
let gone = 0
let merged = 0
for (const item of data.items) {
  // '올인원 프로'와 '올인원 Pro'처럼 표기만 다른 같은 제품을 한 줄로 합친다.
  const one = new Map()
  for (const a of item.answers) {
    const same = one.get(norm(a.name))
    if (!same) {
      one.set(norm(a.name), a)
      continue
    }
    same.by = [...new Set([...same.by, ...a.by])].sort((x, y) => x - y)
    same.also = [...new Set([...same.also, a.name, ...a.also])]
    if (a.was) same.was = Math.max(same.was ?? 0, a.was)
    if (same.was || a.was) delete same.new
    merged += 1
  }
  for (const a of one.values()) a.also = a.also.filter((n) => n !== a.name)
  item.answers = [...one.values()].sort((a, b) => b.by.length - a.by.length)
  // 다른 답의 이름과 같은 표기는 뺀다. '그랜드 세이코'의 표기에 든 '세이코'가 '세이코'와 헷갈린다.
  const main = new Map(item.answers.map((a) => [norm(a.name), a]))
  for (const a of item.answers) a.also = a.also.filter((n) => (main.get(norm(n)) ?? a) === a)
  // 사라졌다는 답이 이번 주 답과 표기만 다르면 뺀다.
  if (item.gone) {
    const now = item.answers.flatMap((a) => [a.name, ...a.also])
    // '삼성전자'처럼 다른 제품이 아직 있는 브랜드 이름이나 '캐리어' 같은 물건 이름은 사라진 제품이 아니다.
    const brands = new Set(item.answers.map((a) => brandOf(a.name)))
    const vague = (g) => norm(g.name) === norm(item.item) || (!/\d/.test(g.name) && brands.has(brandOf(g.name)))
    item.gone = item.gone.filter((g) => !vague(g) && !now.some((n) => sameModel(n, g.name) || findNames(n, [g], item.item).length) &&
      !g.also.some((n) => findNames(n, item.answers, item.item).length))
    for (const g of item.gone) delete g.also
    gone += item.gone.length
    if (!item.gone.length) delete item.gone
  }
  const news = item.answers.filter((a) => a.new)
  if (!news.length) continue
  const before = new Date(Date.parse(item.week) - 7 * 86400000).toISOString().slice(0, 10)
  const raw = new URL(`../data/raw/${before}/answers/${item.slug}.json`, import.meta.url)
  const names = !existsSync(raw) ? [] : JSON.parse(readFileSync(raw, 'utf8')).responses
    .filter((r) => r.status === 'ok')
    .flatMap((r) => r.entities.map((e) => e.name))
  for (const a of news) {
    if (!names.length || names.some((n) => sameModel(n, a.name) || findNames(n, [a], item.item).length)) delete a.new
    else left += 1
  }
}
// '고', '프로', '갤럭시'처럼 상관없는 물건의 답에서도 자주 잡히는 이름은 물건을 맞힐 때 덜 믿게 표시한다.
const texts = data.items.flatMap((i) => {
  const raw = new URL(`../data/raw/${i.week}/answers/${i.slug}.json`, import.meta.url)
  const r = existsSync(raw) && JSON.parse(readFileSync(raw, 'utf8')).responses.find((r) => r.response_text)
  return r ? [[i, r.response_text.slice(0, 3000)]] : []
})
if (texts.length > 50) {
  for (const item of data.items) {
    const other = texts.filter(([i]) => i.group !== item.group)
    const times = new Map()
    for (const [, text] of other) for (const n of findNames(text, item.answers, item.item)) times.set(n, (times.get(n) ?? 0) + 1)
    item.answers.forEach((a, n) => {
      if ((times.get(n) ?? 0) >= 3) a.vague = 1
      else delete a.vague
    })
  }
}
writeFileSync(file, `${JSON.stringify(data)}\n`)
console.log(`새로 나온 답 ${left}개, 사라진 답 ${gone}개, 합친 이름 ${merged}개`)
