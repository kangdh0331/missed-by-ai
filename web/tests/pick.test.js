// 모두 테스트용 가짜 데이터다.
import test from 'node:test'
import assert from 'node:assert/strict'
import { askUrl, findMissed, followUp, josa, missRate, saidBy } from '../src/pick.js'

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
