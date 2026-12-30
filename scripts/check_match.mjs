// 붙여넣기가 이름과 물건을 잘 찾는지 실제 AI 답변 글로 채점한다. API를 부르지 않는다.
// node scripts/check_match.mjs 2026-12-20 [--preview] [--show] [--skip=slug,slug]
// 정답은 GenRank가 그 글에서 찾은 이름이다. 두 곳 이상이 말한 답만 센다.
import { existsSync, readFileSync } from 'node:fs'
import { guess as guessWith, norm, readNames } from '../web/src/match.js'

const week = process.argv[2]
const show = process.argv.includes('--show')
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
const { items } = read(`../web/data/items${process.argv.includes('--preview') ? '.preview' : ''}.json`)
let hit = 0, miss = 0, extra = 0, right = 0, wrong = 0, none = 0, silent = 0, offered = 0
const lost = {}, over = {}, bad = {}
const skip = process.argv.find((a) => a.startsWith('--skip='))?.slice(7).split(',') ?? []
for (const item of items) {
  if (skip.includes(item.slug)) continue
  const file = `../data/raw/${week}/answers/${item.slug}.json`
  if (!existsSync(new URL(file, import.meta.url))) continue
  const main = item.answers.filter((a) => a.by.length > 1)
  for (const r of read(file).responses) {
    if (r.status !== 'ok' || !r.response_text) continue
    const names = new Set(r.entities.map((e) => norm(e.name)))
    const truth = main.map((a) => [a.name, ...(a.also ?? [])].some((n) => names.has(norm(n))))
    const got = new Set(readNames(r.response_text, item.answers, item.item).map((n) => item.answers[n].name))
    main.forEach((a, i) => {
      const g = got.has(a.name), key = `${item.item}: ${a.name}`
      if (truth[i] && g) hit++
      else if (truth[i]) { miss++; lost[key] = (lost[key] ?? 0) + 1 }
      else if (g) { extra++; over[key] = (over[key] ?? 0) + 1 }
    })
    const { item: guess, maybe } = guessWith(r.response_text, items)
    if (guess !== item && maybe.includes(item)) offered++
    if (guess && guess !== item && !maybe.length) silent++
    if (!guess) none++
    else if (guess === item) right++
    else { wrong++; const k = `${item.item} → ${guess.item}`; bad[k] = (bad[k] ?? 0) + 1 }
  }
}
const pct = (a, b) => `${((a / b) * 100).toFixed(1)}%`
console.log(`${week} 답변 ${right + wrong + none}개, 물건 ${items.length}개`)
console.log(`이름: 있는 것을 찾음 ${pct(hit, hit + miss)} (${hit}/${hit + miss}), 찾은 것 중 맞음 ${pct(hit, hit + extra)} (다르게 센 것 ${extra}개)`)
console.log(`물건: 맞힘 ${pct(right, right + wrong + none)}, 틀림 ${wrong}, 모름 ${none}. 못 맞힌 것 중 후보에 정답을 보여준 것 ${offered}, 되묻지 않고 틀린 것 ${silent}`)
if (show) for (const [t, o] of [['못 찾음', lost], ['더 찾음', over], ['물건 틀림', bad]])
  console.log(`\n${t}\n` + Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n} ${k}`).join('\n'))
