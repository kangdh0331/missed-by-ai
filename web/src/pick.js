// 빼놓은 답과 다음에 물어볼 AI를 고르는 규칙. 화면과 상관없으며 tests/pick.test.js에서 시험한다.
// scripts/check_benefit.py의 best_next와 같은 기준이어야 한다.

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

/** 이미 물어본 AI에 이어서 붙여 넣을 말 */
export const followUp = (item, missed) =>
  `${item.text}\n아래 후보도 함께 비교해 줘: ${missed.map((a) => a.name).join(', ')}`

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
