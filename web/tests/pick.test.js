// 모두 테스트용 가짜 데이터다.
import test from 'node:test'
import assert from 'node:assert/strict'
import { askUrl, cardAnswers, checkSeen, findMissed, findRare, followUp, josa, keptRates, missRate, saidBy, sampleText, searchItems, sinceLast, weeksOld } from '../src/pick.js'

const item = {
  asked: [0, 1, 2, 3],
  answers: [
    { name: 'A', by: [0, 1, 2] },
    { name: 'B', by: [1, 2] },
    { name: 'C', by: [2, 3] },
    { name: 'D', by: [1, 3] },
    { name: 'E', by: [2] },
    { name: 'F', by: [3] },
    { name: 'G', by: [3] },
  ],
}

test('두 곳 이상이 말했는데 못 들은 답을 찾는다', () => {
  // 1·2·3 모두 2개씩 채우지만 새 답은 3이 가장 많다.
  const r = findMissed(item, 0, saidBy(item, 0))
  assert.deepEqual(r.missed.map((a) => a.name), ['B', 'C', 'D'])
  assert.deepEqual([r.next, r.nextCount, r.total], [3, 2, 4])
})

test('사용자가 받은 답을 고치면 결과도 바뀐다', () => {
  const r = findMissed(item, 0, ['A', 'C', 'D'])
  assert.deepEqual(r.missed.map((a) => a.name), ['B'])
  assert.equal(r.next, 2)
})

test('빼놓은 답이 없으면 더 묻지 않게 한다', () => {
  const r = findMissed(item, 0, ['A', 'B', 'C', 'D'])
  assert.deepEqual([r.next, r.missed.length], [null, 0])
})

test('답하지 않은 AI는 추천하지 않는다', () => {
  assert.notEqual(findMissed({ ...item, asked: [0, 1, 2] }, 0, ['A']).next, 3)
})

test('이어서 물을 말과 평균 비율', () => {
  assert.equal(followUp({ text: '테스트?' }, [{ name: 'B' }, { name: 'C' }]), '테스트?\n아래 후보도 함께 비교해 줘: B, C')
  assert.equal(missRate([item]), 44) // 두 곳 이상이 말한 답 4개 × AI 4곳 = 16칸 중 7칸
  assert.equal(missRate([]), 0)
})

test('질문은 주소에 안전하게 넣고 조사를 맞춘다', () => {
  assert.equal(askUrl('gpt', 'a&b 물건?'), 'https://chatgpt.com/?q=a%26b%20%EB%AC%BC%EA%B1%B4%3F')
  assert.equal(josa('네이버 AI 탭', '이', '가'), '네이버 AI 탭이')
  assert.equal(josa('GPT', '이', '가'), 'GPT가')
  assert.equal(josa('네이버 AI 브리핑', '은', '는'), '네이버 AI 브리핑은')
})

test('공유 그림에는 두 곳 이상이 말했지만 빼놓은 AI도 있는 답만 싣는다', () => {
  const one = { asked: [0, 1, 2], answers: [{ name: '모두', by: [0, 1, 2] }, { name: '둘', by: [0, 2] }, { name: '하나', by: [1] }] }
  assert.deepEqual(cardAnswers(one).map((a) => a.name), ['둘'])
  assert.equal(cardAnswers(item).length, 3)
})

test('한 곳만 말한 답은 새 브랜드부터 섞어서 보여주고 겹치는 이름은 뺀다', () => {
  const one = {
    asked: [0, 1, 2],
    answers: [
      { name: '삼성전자 가1', by: [0, 1] },
      { name: '삼성 가1 화이트', by: [2] }, // 이미 보여준 제품
      { name: 'Samsung 나2', by: [2] },
      { name: '다라 3', by: [2] },
      { name: '다라 4', by: [1] },
      { name: '다라', by: [0] }, // 브랜드만 있는 이름
      { name: '마바 5', by: [0] },
    ],
  }
  assert.deepEqual(findRare(one, []).map((a) => a.name), ['다라 3', '마바 5', 'Samsung 나2', '다라 4'])
  assert.ok(!findRare(one, ['마바 5']).some((a) => a.name === '마바 5'))
})

test('공유 그림은 다른 브랜드를 먼저 싣는다', () => {
  const by = [0, 1]
  const one = { asked: [0, 1, 2], answers: ['가 1', '가 2', '가 3', '나 1'].map((name) => ({ name, by })) }
  assert.deepEqual(cardAnswers(one).map((a) => a.name), ['가 1', '나 1', '가 2'])
})

test('다음 주에도 나온 비율을 센다', () => {
  assert.deepEqual(keptRates({ kept: [[4, 1], [0, 0], [2, 2]] }).map((k) => [k.ais, k.rate]), [[1, 25], [3, 100]])
  assert.deepEqual(keptRates(null), [])
})

test('다시 온 사람에게 새 주에 들어온 답만 알린다', () => {
  const now = { slug: 'q', week: '2026-12-27', answers: [
    { name: '삼성 가1', by: [0, 1], also: [] }, { name: '나 2', by: [0, 1], also: [] }, { name: '다 3', by: [0], also: [] }] }
  const saved = { slug: 'q', week: '2026-12-20', names: ['Samsung 가1'] }
  assert.deepEqual(sinceLast(saved, [now]).fresh.map((a) => a.name), ['나 2'])
  assert.equal(sinceLast({ ...saved, week: now.week }, [now]), null) // 새 주가 아직 없다
  assert.equal(sinceLast({ ...saved, slug: '없음' }, [now]), null)
  assert.equal(sinceLast({ slug: 'q', week: '2026-12-20' }, [now]), null) // 망가진 기록
  assert.equal(sinceLast(null, [now]), null)
})

test('측정한 지 지난 주를 센다', () => {
  assert.equal(weeksOld('2026-12-27', Date.parse('2027-01-05')), 1)
  assert.equal(weeksOld('2026-12-27', Date.parse('2027-01-11')), 2)
})

test('받은 답 속 제품을 점검하고 한 곳만 말한 것은 다시 묻는다', () => {
  const one = { text: '테스트?', item: '물건', answers: [
    { name: '가나 1', by: [0, 1], also: [] }, { name: '다라', by: [0, 1], also: [] }, { name: '다라 2', by: [2], also: [] }] }
  const r = checkSeen(one, ['가나 1', '다라', '다라 2'])
  assert.deepEqual([r.list, r.alone].map((l) => l.map((a) => a.name)), [['가나 1', '다라 2'], ['다라 2']])
  assert.equal(followUp(one, [], r.alone), '테스트?\n아래 제품은 지금 파는 제품이 맞는지, 단점은 무엇인지 확인해 줘: 다라 2')
  assert.equal(followUp(one, [], []), '테스트?')
})

test('예시 글은 그 물건의 답으로 읽힌다', async () => {
  const { readFileSync } = await import('node:fs')
  const { guessItem } = await import('../src/match.js')
  const { items } = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'))
  const first = items.find((i) => i.slug === 'electronics-audio-best-general') ?? items[0]
  assert.equal(guessItem(sampleText(first), items), first)
})

test('물건을 다른 말이나 제품 이름으로도 찾는다', () => {
  const items = ['유모차', '마시는 차', '스마트폰', '선크림', '무선 이어폰'].map((item) => ({ item, answers: [] }))
  items[4].answers = [{ name: '애플 에어팟 프로 3', also: ['AirPods Pro 3'], by: [0, 1] }, { name: '한곳제품', also: [], by: [0] }]
  const names = (t) => searchItems(items, t).map((i) => i.item)
  assert.deepEqual(names('차'), ['마시는 차', '유모차'])
  assert.deepEqual(names('핸드폰'), ['스마트폰'])
  assert.deepEqual(names('썬크림 '), ['선크림'])
  assert.deepEqual(names('에어팟'), ['무선 이어폰'])
  assert.deepEqual([names('한곳제품'), names('!!')], [[], []])
})

test('모델이 다르면 받은 답 속 제품에 둘 다 보여준다', () => {
  const item = { answers: ['갤럭시 S26', '삼성 갤럭시 S26 울트라', '소니', '소니 WF-1', '그로에', '한스그로에'].map((name) => ({ name, by: [0, 1] })) }
  const names = checkSeen(item, item.answers.map((a) => a.name)).list.map((a) => a.name)
  assert.deepEqual(names, ['갤럭시 S26', '삼성 갤럭시 S26 울트라', '소니 WF-1', '그로에', '한스그로에'])
})
