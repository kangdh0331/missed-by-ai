// 빼놓은 답과 다음에 물어볼 AI를 고르는 규칙. 화면과 상관없으며 tests/pick.test.js에서 시험한다.
// scripts/check_benefit.py의 best_next와 같은 기준이어야 한다.
import { brandOf, norm } from './match.js'

/** 이 AI가 말한 이름들. 사용자가 받은 답의 시작값으로 쓴다. */
export const saidBy = (item, ai) => item.answers.filter((a) => a.by.includes(ai)).map((a) => a.name)

/**
 * me: 이미 물어본 AI 번호, seen: 사용자가 이미 받은 이름들
 * missed: 두 곳 이상이 말했는데 사용자가 못 들은 답. 많이 말한 순서다.
 * next: 그 답을 가장 많이 말한 다른 AI. 같으면 새 답이 많은 AI. 빼놓은 답이 없으면 null.
 */
export function findMissed(item, me, seen) {
  const shared = item.answers.filter((a) => a.by.length > 1)
  const fresh = item.answers.filter((a) => !seen.includes(a.name))
  const missed = fresh.filter((a) => a.by.length > 1)
  let next = null
  let best = [0, 0]
  for (const ai of item.asked) {
    if (ai === me) continue
    const got = [missed, fresh].map((list) => list.filter((a) => a.by.includes(ai)).length)
    if (got[0] > best[0] || (got[0] === best[0] && got[0] > 0 && got[1] > best[1])) {
      next = ai
      best = got
    }
  }
  return {
    next,
    nextCount: best[0],
    total: shared.length,
    missed,
  }
}

/** 같은 브랜드가 이어지지 않게 브랜드마다 하나씩 돌아가며 놓는다. old에 있는 브랜드는 나중에 놓는다. */
function mixBrands(answers, old = new Set()) {
  const turn = new Map()
  return answers
    .map((a) => {
      const brand = brandOf(a.name)
      const n = turn.get(brand) ?? (old.has(brand) ? 1 : 0)
      turn.set(brand, n + 1)
      return { a, n }
    })
    .sort((x, y) => x.n - y.n)
    .map(({ a }) => a)
}

/**
 * AI 한 곳만 말한 답. 틀린 답이 섞이기 쉬워 빼놓은 답과 따로 보여준다.
 * 다른 이름에 이미 들어 있는 이름('소니')은 빼고, 아직 나오지 않은 브랜드를 먼저 놓는다.
 */
export function findRare(item, seen) {
  const shown = item.answers.filter((a) => a.by.length > 1 || seen.includes(a.name))
  const rare = item.answers.filter((a) => !shown.includes(a))
  const names = item.answers.map((a) => norm(a.name))
  const plain = rare.filter((a) => {
    const s = norm(a.name)
    return !names.some((n) => n !== s && n.includes(s)) && !shown.some((b) => s.includes(norm(b.name)) && /\d/.test(b.name))
  })
  return mixBrands(plain, new Set(shown.map((a) => brandOf(a.name))))
}

// 물건을 찾을 때 많이 쓰는 다른 말. 찾는 말 → 물건 이름에 든 말
const CALLED = {
  핸드폰: ['스마트폰', '효도폰', '폴더블폰', '휴대폰'], 휴대폰: ['스마트폰', '효도폰', '폴더블폰', '휴대폰'],
  티비: ['TV'], 텔레비전: ['TV'], 컴퓨터: ['PC', '노트북'], 데스크탑: ['일체형 PC'], 데스크톱: ['일체형 PC'],
  드라이어: ['드라이기'], 헤드셋: ['헤드폰'], 이북: ['전자책'], 노캔: ['노이즈 캔슬링'], 보일러: ['온수매트'],
  썬크림: ['선크림'], 썬스틱: ['선스틱'], 썬글라스: ['선글라스'], 쇼파: ['소파'], 휴지: ['화장지'],
  운동화: ['러닝화', '운동화', '스니커즈'], 신발: ['러닝화', '운동화', '스니커즈', '등산화', '구두', '로퍼', '부츠', '워커'],
  가방: ['가방', '백팩', '명품백', '토트백'], 오토바이: ['바이크', '스쿠터'], 자동차: ['세단', 'SUV', '경차', '전기차', '미니밴'],
}
/** 물건 찾기. 물건 이름에 없으면 '에어팟'처럼 두 곳 이상이 말한 제품 이름으로 찾는다. */
export function searchItems(items, text) {
  const word = norm(text)
  if (!word) return []
  const words = (CALLED[text.trim()] ?? [text]).map(norm)
  // '차'를 찾으면 '유모차'보다 '마시는 차'를 먼저 놓는다.
  const far = (i) => (i.item.split(' ').some((w) => words.includes(norm(w))) ? 0 : 1)
  const named = items.filter((i) => words.some((w) => norm(i.item).includes(w))).sort((a, b) => far(a) - far(b))
  if (named.length || word.length < 2) return named
  return items
    .map((i) => ({ i, n: i.answers.filter((a) => a.by.length > 1 && [a.name, ...a.also].some((n) => norm(n).includes(word))).reduce((sum, a) => sum + a.by.length, 0) }))
    .filter(({ n }) => n)
    .sort((a, b) => b.n - a.n)
    .map(({ i }) => i)
}

/** 이미 물어본 AI에 이어서 붙여 넣을 말. alone: 받은 답에 있지만 AI 한 곳만 말한 제품 */
export const followUp = (item, missed, alone = []) =>
  [
    item.text,
    missed.length && `아래 후보도 함께 비교해 줘: ${missed.map((a) => a.name).join(', ')}`,
    alone.length && `아래 제품은 지금 파는 제품이 맞는지, 단점은 무엇인지 확인해 줘: ${alone.map((a) => a.name).join(', ')}`,
  ].filter(Boolean).join('\n')

/** 받은 답 속 제품을 많이 말한 순서로 놓는다. '소니 WF-1000XM6'이 있으면 '소니'는 뺀다. '갤럭시 S26'과 'S26 울트라'는 다른 제품이라 둘 다 둔다. */
export function checkSeen(item, seen) {
  // 짧은 이름은 첫머리에 있을 때만 같은 브랜드로 본다. '한스그로에'는 '그로에'가 아니다.
  const holds = (long, short) => long !== short && (short.length > 5 ? long.includes(short) : long.startsWith(short))
  const all = item.answers.filter((a) => seen.includes(a.name))
  const list = all.filter((a) => /\d/.test(a.name) || !all.some((b) => a !== b && holds(norm(b.name), norm(a.name))))
  return { list, alone: list.filter((a) => a.by.length === 1) }
}

/** 받은 답이 없는 사람이 눌러 볼 예시 글. AI의 답변 원문이 아니라 이름만으로 만든다. */
export function sampleText(item) {
  const names = [...mixBrands(item.answers.filter((a) => a.by.length > 1)).slice(0, 2), ...findRare(item, []).slice(0, 1)]
  return `${item.item} 추천 제품: ${names.map((a) => a.name).join(', ')}`
}

/** AI 한 곳에만 물었을 때 두 곳 이상이 말한 답을 놓치는 평균 비율(%) */
export function missRate(items) {
  let total = 0
  let missed = 0
  for (const item of items) {
    for (const ai of item.asked) {
      for (const { by } of item.answers) {
        if (by.length < 2) continue
        total += 1
        if (!by.includes(ai)) missed += 1
      }
    }
  }
  return total ? Math.round((missed / total) * 100) : 0
}

/** 질문을 채워서 여는 주소. Gemini는 질문을 미리 채울 수 없어 첫 화면을 연다. */
export function askUrl(aiId, text) {
  const q = encodeURIComponent(text)
  return {
    gpt: `https://chatgpt.com/?q=${q}`,
    claude: `https://claude.ai/new?q=${q}`,
    gemini: 'https://gemini.google.com/app',
    google: `https://www.google.com/search?q=${q}`,
    naver: `https://search.naver.com/search.naver?query=${q}`,
    navertab: `https://search.naver.com/search.naver?query=${q}`,
  }[aiId]
}

/** 받침에 맞는 조사. 영어 이름은 읽는 소리로 정한다. */
const LAST_SOUND = { GPT: '티', Claude: '드', Gemini: '이' }
export function josa(word, withEnd, without) {
  const last = (LAST_SOUND[word] ?? word).at(-1)
  const code = last.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return word + without
  return word + (code % 28 ? withEnd : without)
}

/** 공유 그림에 싣는 답. 두 곳 이상이 말했지만 빼놓은 AI도 있는 답을 많이 말한 순서로 고르되, 브랜드가 겹치지 않게 한다. */
export const cardAnswers = (item, max = 3) =>
  mixBrands(item.answers.filter((a) => a.by.length > 1 && a.by.length < item.asked.length)).slice(0, max)

/** 지난주에 1곳, 2곳, 3곳, 4곳 이상이 말한 답이 이번 주에도 나온 비율(%). 견줄 답이 없으면 뺀다. */
export const keptRates = (facts) =>
  (facts?.kept ?? [])
    .map(([total, again], n) => ({ ais: n + 1, total, again, rate: total ? Math.round((again / total) * 100) : 0 }))
    .filter((k) => k.total)

/** 다시 온 사람에게 보여줄 것. saved는 지난번에 본 물건의 { slug, week, names }. 새 주가 나오지 않았으면 null. */
export function sinceLast(saved, items) {
  const item = items.find((i) => i.slug === saved?.slug)
  if (!item || !Array.isArray(saved.names) || !(saved.week < item.week)) return null
  const old = new Set(saved.names.map(norm))
  return { item, fresh: item.answers.filter((a) => a.by.length > 1 && ![a.name, ...a.also].some((n) => old.has(norm(n)))) }
}

/** 측정한 지 몇 주가 지났는지. 매주 바뀌므로 두 주를 넘기면 갱신이 늦어진 것이다. */
export const weeksOld = (week, now = Date.now()) => Math.floor((now - Date.parse(week)) / (7 * 86400000))

/** '2026-12-27' → '12월 27일' */
export const day = (week) => `${Number(week.slice(5, 7))}월 ${Number(week.slice(8))}일`

/** 이 답이 나온 GenRank.com 원문 질문 */
export const sourceUrl = (item) => `https://www.genrank.com/ko-kr/q/${item.slug}`
