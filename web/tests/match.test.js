// 모두 테스트용 가짜 이름이다. 실제 답변으로 채점하는 것은 scripts/check_match.mjs.
import assert from 'node:assert/strict'
import test from 'node:test'
import { findNames, guess, guessItem, norm, readNames, sameModel } from '../src/match.js'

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

test('물건 이름뿐인 표기를 제품으로 찾지 않는다', () => {
  const a = [{ name: '가짜상표', by: [0], also: ['고양이 화장실', '가짜상표 고양이 자동 화장실'] }]
  assert.deepEqual(found('고양이 자동 화장실 추천', a, '고양이 자동 화장실'), [])
  assert.deepEqual(found('가짜상표가 좋아요', a, '고양이 자동 화장실'), ['가짜상표'])
})

test('브랜드 표기가 달라도 모델 번호가 같으면 같은 제품으로 본다', () => {
  assert.ok(sameModel('Neakasa M1 Plus', '페테토 니카사 M1 Plus'))
  assert.ok(!sameModel('가짜 M1', '가짜 M2'))
  assert.ok(!sameModel('가짜', '나라')) // 번호가 없으면 판단하지 않는다
})

test('물건이 헷갈리면 후보를 함께 준다', () => {
  const items = [
    { item: '스마트폰', answers: list('가짜폰 1') },
    { item: '차량용 거치대', answers: list('나라거치 2') },
    { item: '캐리어', answers: list('다라가방 3') },
  ]
  // 스마트폰이 여러 번 나와도 글이 말하는 물건을 고른다.
  assert.equal(guess('차량용 휴대폰 거치대는 스마트폰 기종에 맞춰요. 스마트폰 크기를 보세요. 나라거치 2', items).item, items[1])
  // 물건 이름이 늦게 한 번 나왔을 뿐이면 단정하지 않는다.
  const far = guess(`${'가나다라마바사 '.repeat(20)} 캐리어도 좋아요`, items)
  assert.deepEqual([far.item, far.maybe], [null, [items[2]]])
  const both = guess('스마트폰과 캐리어. 가짜폰 1, 다라가방 3', items)
  assert.equal([both.item, ...both.maybe].length, 2)
  assert.deepEqual(guess('오늘 날씨가 좋아요', items), { item: null, maybe: [] })
})

test('모양만 같은 하이픈이 있어도 다른 모델과 섞지 않는다', () => {
  const a = list('가짜 WF\u20111000XM6')
  assert.deepEqual(found('가짜 WH-1000XM6', a), [])
  assert.deepEqual(found('가짜 WF-1000XM6', a), a.map((x) => x.name))
})

test('한 글자 이름과 브랜드로 끝나는 이름을 찾는다', () => {
  const a = list('맥', '노브랜드')
  assert.deepEqual(found('추천은 **맥**, 노브랜드예요', a), ['맥', '노브랜드'])
  assert.deepEqual(found('맥은 색이 많아요', a), ['맥'])
  assert.deepEqual(found('맥주와 치맥, 노트북', a), [])
})

test('짧은 이름을 다른 낱말 속에서 찾지 않는다', () => {
  const a = list('그로에', '한스그로에', '스타', '랩')
  assert.deepEqual(found('한스그로에 수전이 스타일에 맞아요. 스크랩하세요', a), ['한스그로에'])
  assert.deepEqual(found('그로에는 좋고 스타 제품도 좋아요. 랩도 좋아요', a), ['그로에', '스타', '랩'])
  assert.deepEqual(found('조 말론 향수와 스노우라인 텐트', list('조 말론', '스노우라인')), ['조 말론', '스노우라인'])
})

test('악센트가 있어도 없어도 같은 이름이다', () => {
  assert.equal(norm('Hermès Löwe'), norm('Hermes Lowe'))
  assert.equal(norm('각가힣'), '각가힣')
})

test('질문까지 함께 붙여 넣으면 그 질문의 물건으로 본다', () => {
  const items = [
    { item: '차', text: '맛있는 티 브랜드 추천해 줘', answers: list('트와이닝') },
    { item: '썬팅 필름', text: '차 유리 열차단 브랜드 추천해 줘', answers: list('루마') },
  ]
  assert.equal(guessItem('차 유리 열차단 브랜드 추천해 줘\n차 브랜드마다 달라요', items).item, '썬팅 필름')
})

test('낱말 순서가 바뀌거나 묶어 써도 찾는다', () => {
  const a = list('코웨이 아이콘 얼음정수기 스탠다드', '삼성 갤럭시 A35 5G', '삼성 갤럭시 A36', '리코 GR4')
  assert.deepEqual(findNames('아이콘 스탠다드는 코웨이 제품이고 갤럭시 A35/A36, 리코 GR IV도 좋아요', a, '얼음정수기').map((n) => a[n].name), a.map((x) => x.name))
})

test('규격이나 괄호 속 브랜드만 같으면 같은 제품이 아니다', () => {
  const a = list('UGREEN MagFlow 10,000mAh Qi2', '유그린(UGREEN) DXP4800 Plus', 'LG전자 189L (B182W13)')
  assert.deepEqual(found('앤커 10,000mAh Qi2, UGREEN DXP2800, 삼성 189L 냉장고', a), [])
  assert.deepEqual(found('유그린 DXP4800 Plus', a), ['유그린(UGREEN) DXP4800 Plus'])
})

test('출처 주소에 든 브랜드는 세지 않는다', () => {
  assert.deepEqual(found('아디다스가 좋아요 ([nike.com](https://www.nike.com/kr))', list('나이키', '아디다스')), ['아디다스'])
})

test('외래어 표기가 조금 달라도 찾는다', () => {
  const a = list('드롱기 데디카', '포칼 베띠스')
  assert.deepEqual(readNames('드롱기 디디카와 포칼 베티스를 추천해요', a).map((n) => a[n].name), ['드롱기 데디카', '포칼 베띠스'])
})

test('비슷한 물건은 꾸밈말로 가른다', () => {
  const both = [{ name: '로얄캐닌', by: [0, 1] }]
  const items = [{ item: '고양이 사료', answers: both }, { item: '강아지 사료', answers: both }]
  assert.equal(guessItem('강아지에게는 로얄캐닌이 좋아요. 강아지 나이에 맞추세요', items).item, '강아지 사료')
})
