// 붙여 넣은 답에서 제품 이름과 물건을 찾는 규칙. 글은 이 기기 안에서만 처리한다.
// tests/match.test.js와 scripts/check_match.mjs에서 시험한다.

// 같은 말의 한글·영어 표기를 하나로 맞춘다. 브랜드를 먼저, 제품군을 뒤에 적는다.
const SAME = [
  ['삼성전자', 'samsung'], ['삼성', 'samsung'], ['엘지전자', 'lg'], ['lg전자', 'lg'], ['엘지', 'lg'],
  ['애플', 'apple'], ['소니', 'sony'], ['보스', 'bose'], ['앤커', 'anker'], ['사운드코어', 'soundcore'],
  ['로보락', 'roborock'], ['드리미', 'dreame'], ['에코백스', 'ecovacs'], ['다이슨', 'dyson'], ['샤오미', 'xiaomi'],
  ['필립스', 'philips'], ['레노버', 'lenovo'], ['에이수스', 'asus'], ['아수스', 'asus'], ['로지텍', 'logitech'],
  ['가민', 'garmin'], ['젠하이저', 'sennheiser'], ['나이키', 'nike'], ['아디다스', 'adidas'], ['아식스', 'asics'],
  ['뉴발란스', 'newbalance'], ['호카', 'hoka'], ['브룩스', 'brooks'], ['살로몬', 'salomon'], ['샘소나이트', 'samsonite'],
  ['리모와', 'rimowa'], ['투미', 'tumi'], ['네스프레소', 'nespresso'], ['드롱기', 'delonghi'], ['브레빌', 'breville'],
  ['네스카페', 'nescafe'], ['캐논', 'canon'], ['니콘', 'nikon'], ['후지필름', 'fujifilm'], ['고프로', 'gopro'], ['닌텐도', 'nintendo'],
  ['마샬', 'marshall'], ['데논', 'denon'], ['벨킨', 'belkin'], ['유그린', 'ugreen'], ['시놀로지', 'synology'], ['샌디스크', 'sandisk'],
  ['파나소닉', 'panasonic'], ['오디오테크니카', 'audiotechnica'], ['뱅앤올룹슨', 'bangolufsen'], ['줄즈', 'joolz'], ['스토케', 'stokke'], ['부가부', 'bugaboo'],
  ['싸이벡스', 'cybex'], ['뉴나', 'nuna'], ['에르고베이비', 'ergobaby'], ['캘러웨이', 'callaway'], ['테일러메이드', 'taylormade'],
  ['에어팟', 'airpods'], ['아이폰', 'iphone'], ['아이패드', 'ipad'], ['맥북', 'macbook'], ['갤럭시', 'galaxy'],
  ['버즈', 'buds'], ['비스포크', 'bespoke'], ['리버티', 'liberty'], ['스페이스', 'space'], ['워치', 'watch'],
  ['사운드링크', 'soundlink'], ['콰이어트컴포트', 'quietcomfort'], ['큐어트컴포트', 'quietcomfort'], ['엠버튼', 'emberton'], ['엠버턴', 'emberton'], ['엠버톤', 'emberton'],
  ['플립', 'flip'], ['차지', 'charge'], ['플렉스', 'flex'], ['폴드', 'fold'], ['셀렉트', 'select'], ['캡슐', 'capsule'],
  ['지포스', 'geforce'], ['라데온', 'radeon'], ['라이젠', 'ryzen'], ['리전', 'legion'], ['포러너', 'forerunner'], ['베뉴', 'venu'],
  ['인스탁스', 'instax'], ['파워샷', 'powershot'], ['루믹스', 'lumix'], ['킨들', 'kindle'], ['페이퍼화이트', 'paperwhite'], ['익스트림', 'extreme'],
  ['메타스피드', 'metaspeed'], ['노바블라스트', 'novablast'], ['카야노', 'kayano'], ['페가수스', 'pegasus'], ['밤비노', 'bambino'], ['바리스타', 'barista'],
  ['익스프레스', 'express'], ['듀오', 'duo'], ['제트', 'jet'], ['매직', 'magic'], ['슬림', 'slim'], ['클래식', 'classic'],
  ['포켓', 'pocket'],
  ['울트라', 'ultra'], ['프로', 'pro'], ['맥스', 'max'], ['플러스', 'plus'], ['라이트', 'lite'], ['미니', 'mini'], ['에어', 'air'],
]
const BRANDS = new Set(SAME.slice(0, SAME.findIndex(([k]) => k === '에어팟')).map(([, v]) => v))
const TO = new Map(SAME)
const WORDS = new RegExp([...TO.keys()].sort((a, b) => b.length - a.length).join('|'), 'g')

// 물건마다 같은 글과 이름을 다시 고치지 않도록 이름은 외워 두고, 글은 마지막 것만 외운다.
const known = new Map()
let last = {}

export function norm(text) {
  if (text.length > 200) {
    if (last.text !== text) last = { text, out: change(text) }
    return last.out
  }
  if (!known.has(text)) known.set(text, change(text))
  return known.get(text)
}

function change(text) {
  let s = text.normalize('NFKC').toLowerCase().replace(/https?:\/\/[^\s)\]]+/g, ' ').replace(/é/g, 'e').replace(/\+/g, '플러스')
  s = s.replace(/(\d) ?세대|(\d)(?:st|nd|rd|th)(?: gen)?\b/g, '$1$2')
  // 'A37 5G'가 'A375G'로 붙지 않게 숫자 사이만 한 칸 남긴다.
  s = s.replace(/(\d)[^0-9a-z가-힣]+(?=\d)/g, '$1_').replace(/[^0-9a-z가-힣_]/g, '')
  s = s.replaceAll('쌤소', '샘소').replaceAll('투어리스터', '투어리스트')
  return s.replace(WORDS, (word) => TO.get(word))
}

const hasDigit = (s) => /\d/.test(s)

/** 이름 하나를 글에서 찾을 때 쓸 표기들. item은 '온수매트'처럼 이름에 덧붙은 물건 이름을 뗄 때 쓴다. */
const made = new Map()
export function forms(name, item = '') {
  const key = `${item}|${name}`
  if (!made.has(key)) made.set(key, makeForms(name, item))
  return made.get(key)
}

function makeForms(name, item) {
  const out = new Set()
  const noun = norm(item)
  const inside = name.match(/[(\[（]([^)\]）]{3,})[)\]）]/)?.[1] ?? ''
  const short = name.replace(/\s*[(\[（].*$/, '')
  for (const raw of [name, short, /브랜드|등|,|\//.test(inside) || !/^[a-z가-힣 ]+$/i.test(inside) ? '' : inside]) {
    let s = norm(raw).replace(/(시리즈|series|브랜드|제품군|라인)$/, '')
    if (noun && s.endsWith(noun)) s = s.slice(0, -noun.length)
    if (s.length < 2) continue
    out.add(s)
    const brand = [...BRANDS].find((b) => s.startsWith(b) && s.length > b.length)
    // 브랜드를 빼도 헷갈리지 않을 만큼 긴 이름만 줄여서 찾는다.
    if (brand) {
      const rest = s.slice(brand.length)
      if (rest.length >= 5 || (hasDigit(rest) && rest.length >= 4)) out.add(rest)
    }
  }
  // 'AT-210', 'DW80F71Y1UEWS' 같은 모델 번호는 그것만으로 찾는다.
  for (const code of name.toLowerCase().match(/[a-z0-9-]+/g) ?? []) {
    const c = code.replaceAll('-', '')
    if (c.length >= 5 && /[a-z]{2}/.test(c) && /\d{2}/.test(c)) out.add(c.length >= 9 ? c.slice(0, -1) : c)
  }
  return [...out]
}

function spots(text, form) {
  const found = []
  for (let i = text.indexOf(form); i >= 0; i = text.indexOf(form, i + 1)) {
    const before = text[i - 1] ?? ''
    const after = text[i + form.length] ?? ''
    if (/\d/.test(form[0]) && /\d/.test(before)) continue
    if (/\d/.test(form.at(-1)) && /\d/.test(after)) continue
    // 짧은 영어 이름이 다른 낱말 속에서 걸리지 않게 한다.
    if (/^[a-z]{2,3}$/.test(form) && (/[a-z]/.test(before) || /[a-z]/.test(after))) continue
    found.push([i, i + form.length])
  }
  return found
}

/** 글에 나온 답의 번호들. 숫자가 든 모델명은 긴 이름이 차지한 자리에서 다시 찾지 않는다. */
export function findNames(text, answers, item = '') {
  const t = norm(text)
  const list = answers
    .flatMap((a, n) => [...new Set([a.name, ...(a.also ?? [])].flatMap((name) => forms(name, item)))].map((form) => ({ n, form })))
    .sort((a, b) => b.form.length - a.form.length)
  const used = []
  const hit = new Set()
  for (const { n, form } of list) {
    for (const [from, to] of spots(t, form)) {
      const inside = used.some((u) => from >= u.from && to <= u.to && u.n !== n)
      if (inside && hasDigit(form)) continue
      hit.add(n)
      used.push({ from, to, n })
    }
  }
  return [...hit].sort((a, b) => a - b)
}

/** 어떤 물건을 물은 답인지 고른다. 자신 없으면 null. */
export function guessItem(text, items) {
  const hits = items.map((item) => findNames(text, item.answers, item.item).map((n) => item.answers[n].name))
  const count = new Map()
  for (const names of hits) for (const name of names) count.set(name, (count.get(name) ?? 0) + 1)
  // '얼음정수기'를 '정수기'로 세지 않도록 긴 물건 이름부터 지워 가며 센다.
  let left = norm(text)
  const said = new Map()
  const words = items.flatMap((item) => [item.item, ...(item.words ?? [])].map((w) => [norm(w), item]))
  for (const [word, item] of words.sort((a, b) => b[0].length - a[0].length)) {
    const parts = left.split(word)
    said.set(item, (said.get(item) ?? 0) + parts.length - 1)
    left = parts.join('|')
  }
  const scored = items
    .map((item, i) => ({ item, score: Math.min(4, said.get(item)) * 1.5 + hits[i].reduce((s, name) => s + 1 / count.get(name), 0) }))
    .sort((a, b) => b.score - a.score)
  return scored[0]?.score >= 1.5 ? scored[0].item : null
}
