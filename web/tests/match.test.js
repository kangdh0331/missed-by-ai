// 모두 테스트용 가짜 이름이다. 실제 답변으로 채점하는 것은 scripts/check_match.mjs.
import assert from 'node:assert/strict'
import test from 'node:test'
import { findNames, guessItem } from '../src/match.js'

const list = (...names) => names.map((name) => ({ name, by: [0, 1] }))
const found = (text, answers, item) => findNames(text, answers, item).map((n) => answers[n].name)

test('한글과 영어, 띄어쓰기가 달라도 찾는다', () => {
  const a = list('Apple AirPods Pro 3', '삼성 갤럭시 버즈4 프로', 'Sony WF-1000XM6')
  assert.deepEqual(found('**에어팟 프로 3**, Galaxy Buds 4 Pro, 소니 WF1000XM6', a), a.map((x) => x.name))
})

test('제품군 이름을 영어로 써도 찾는다', () => {
  const a = list('JBL 플립 7', 'JBL 차지6', '보스 사운드링크 플렉스')
  assert.deepEqual(found('JBL Flip 7, JBL Charge 6, Bose SoundLink Flex', a), a.map((x) => x.name))
  assert.deepEqual(found('JBL Flip 6', a), [])
})

test('비슷한 다른 모델은 찾지 않는다', () => {
  const a = list('갤럭시 버즈3', '갤럭시 버즈3 프로', '테스트폰 A3')
  assert.deepEqual(found('갤럭시 버즈3 프로와 테스트폰 A37', a), ['갤럭시 버즈3 프로'])
})

test('모델명 뒤에 5G 같은 숫자가 와도 찾는다', () => {
  assert.deepEqual(found('갤럭시 A37 5G를 추천해요', list('삼성 갤럭시 A37')), ['삼성 갤럭시 A37'])
})

test('주소 속 글자는 이름으로 세지 않는다', () => {
  assert.deepEqual(found('[보기](https://example.com/testbrand)', list('testbrand')), [])
})

test('물건을 알아내고, 모르면 null', () => {
  const items = [
    { item: '정수기', answers: list('가짜정수', '나라워터') },
    { item: '얼음정수기', answers: list('가짜얼음', '나라워터') },
  ]
  assert.equal(guessItem('얼음정수기는 가짜얼음이 좋아요', items), items[1])
  assert.equal(guessItem('정수기는 나라워터', items), items[0])
  assert.equal(guessItem('오늘 날씨가 좋아요', items), null)
})
