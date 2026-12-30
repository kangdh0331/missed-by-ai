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
  ['티피링크', 'tplink'], ['아이피타임', 'iptime'], ['엡손', 'epson'], ['브라더', 'brother'], ['슈피겐', 'spigen'], ['링케', 'ringke'], ['케이스티파이', 'casetify'],
  ['인스타360', 'insta360'], ['포텐식', 'potensic'], ['롤랜드', 'roland'], ['야마하', 'yamaha'], ['카시오', 'casio'], ['알레시스', 'alesis'], ['고퍼우드', 'gopherwood'],
  ['콜트', 'cort'], ['레더맨', 'leatherman'], ['빅토리녹스', 'victorinox'], ['써모스', 'thermos'], ['스탠리', 'stanley'], ['락앤락', 'locknlock'], ['하이드로플라스크', 'hydroflask'],
  ['조지루시', 'zojirushi'], ['올클래드', 'allclad'], ['휘슬러', 'fissler'], ['한스그로에', 'hansgrohe'], ['그로에', 'grohe'], ['콜러', 'kohler'], ['웨버', 'weber'],
  ['나폴레옹', 'napoleon'], ['타이틀리스트', 'titleist'], ['스릭슨', 'srixon'], ['요넥스', 'yonex'], ['윌슨', 'wilson'], ['바볼랏', 'babolat'], ['오클리', 'oakley'],
  ['스미스', 'smith'], ['스피도', 'speedo'], ['아레나', 'arena'], ['미즈노', 'mizuno'], ['시마노', 'shimano'], ['다이와', 'daiwa'], ['스페셜라이즈드', 'specialized'],
  ['루이스폴센', 'louispoulsen'], ['아르테미데', 'artemide'], ['넥센타이어', '넥센'], ['브라운', 'braun'], ['마그네타일', 'magnatile'], ['마그나타일', 'magnatile'], ['맥포머스', 'magformers'],
  ['에어팟', 'airpods'], ['아이폰', 'iphone'], ['아이패드', 'ipad'], ['맥북', 'macbook'], ['갤럭시', 'galaxy'],
  ['버즈', 'buds'], ['비스포크', 'bespoke'], ['리버티', 'liberty'], ['스페이스', 'space'], ['워치', 'watch'],
  ['사운드링크', 'soundlink'], ['콰이어트컴포트', 'quietcomfort'], ['큐어트컴포트', 'quietcomfort'], ['엠버튼', 'emberton'], ['엠버턴', 'emberton'], ['엠버톤', 'emberton'],
  ['플립', 'flip'], ['차지', 'charge'], ['플렉스', 'flex'], ['폴드', 'fold'], ['셀렉트', 'select'], ['캡슐', 'capsule'],
  ['지포스', 'geforce'], ['라데온', 'radeon'], ['라이젠', 'ryzen'], ['리전', 'legion'], ['포러너', 'forerunner'], ['베뉴', 'venu'],
  ['인스탁스', 'instax'], ['파워샷', 'powershot'], ['루믹스', 'lumix'], ['킨들', 'kindle'], ['페이퍼화이트', 'paperwhite'], ['익스트림', 'extreme'],
  ['메타스피드', 'metaspeed'], ['노바블라스트', 'novablast'], ['카야노', 'kayano'], ['페가수스', 'pegasus'], ['밤비노', 'bambino'], ['바리스타', 'barista'],
  ['익스프레스', 'express'], ['듀오', 'duo'], ['제트', 'jet'], ['매직', 'magic'], ['슬림', 'slim'], ['클래식', 'classic'],
  ['포켓', 'pocket'], ['오즈모', 'osmo'], ['액션', 'action'], ['데코', 'deco'], ['스위치', 'switch'], ['플레이스테이션', 'playstation'], ['클래시', 'clash'], ['엔프리즈', 'npriz'],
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
  // 'Hermès'의 è를 e로 바꾼다. 한글은 나눴다가 다시 합쳐진다.
  let s = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFKC').toLowerCase().replace(/https?:\/\/[^\s)\]]+/g, ' ').replace(/\+/g, '플러스')
  // 'GR IV'와 'GR4', 'Emberton III'와 '엠버튼 3'
  s = s.replace(/(^|[^a-z])(iii|ii|iv)(?=x?(?![a-z]))/g, (_, a, n) => a + { ii: 2, iii: 3, iv: 4 }[n])
  s = s.replace(/[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|kr|org|io|shop)\b(\/\S*)?/g, ' ') // 출처로 적힌 nike.com은 제품이 아니다
  s = s.replace(/(\d) ?세대|(\d)(?:st|nd|rd|th)(?: gen)?\b/g, '$1$2')
  // 'A37 5G'가 'A375G'로 붙지 않게 숫자 사이만 한 칸 남긴다.
  s = s.replace(/(\d)[^0-9a-z가-힣]+(?=\d)/g, '$1_').replace(/[^0-9a-z가-힣_]/g, '')
  s = s.replaceAll('쌤소', '샘소').replaceAll('투어리스터', '투어리스트')
  return s.replace(WORDS, (word) => TO.get(word))
}

/** 이름의 브랜드. '삼성전자 …'와 'Samsung …'은 같게 본다. */
export function brandOf(name) {
  const s = norm(name)
  return [...BRANDS].find((b) => s.startsWith(b)) ?? norm(name.split(/\s+/)[0])
}

/** 브랜드 표기가 달라도('Neakasa M1'과 '니카사 M1') 모델 번호가 모두 같으면 같은 제품일 수 있다. */
// 'WF‑1000XM6'처럼 모양만 같은 하이픈이 섞여 있다. 그대로 두면 모델 번호가 '1000XM6'로 잘린다.
const plainDash = (name) => name.replace(/[\u2010-\u2015\u2212]/g, '-')

export function sameModel(a, b) {
  const codes = (name) => (plainDash(name).toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []).filter((c) => /\d/.test(c)).sort().join()
  return codes(a) !== '' && codes(a) === codes(b)
}

const hasDigit = (s) => /\d/.test(s)
// '10,000mAh', '189L'처럼 다른 제품에도 있는 규격
const SPEC = /^[\d_]+(l|ml|kg|g|w|wh|mah|gb|tb|mm|cm|hz|k|kw|v|p|도어|평형|평|인치|인용|형|구|매|롤|개|단)?$/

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
  // '유그린(UGREEN) DXP4800'처럼 이름 중간의 괄호는 브랜드 풀이일 뿐이므로 지우고 읽는다.
  const middle = /[)\]）]\s*[^\s)\]）]/.test(name)
  const inside = middle ? '' : name.match(/[(\[（]([^)\]）]{3,})[)\]）]/)?.[1] ?? ''
  const short = middle ? name.replace(/\s*[(\[（][^)\]）]*[)\]）]\s*/g, ' ').trim() : name.replace(/\s*[(\[（].*$/, '')
  for (const raw of [name, short, /브랜드|등|,|\//.test(inside) || !/^[a-z가-힣 ]+$/i.test(inside) ? '' : inside]) {
    // '노브랜드'가 '노'가 되지 않게 두 글자 넘게 남을 때만 뗀다.
    let s = norm(raw).replace(/(.{2,})(시리즈|series|브랜드|제품군|라인)$/, '$1')
    if (noun && s.endsWith(noun)) s = s.slice(0, -noun.length)
    // '고양이 자동 화장실'처럼 물건 이름뿐인 표기는 제품 이름이 아니다.
    if (s.length < 2 || SPEC.test(s) || (noun && noun.includes(s))) continue
    out.add(s)
    // 'LG 코드제로 오브제컬렉션 A9S'는 흔히 'LG 코드제로 A9S'라고 줄여 쓴다.
    if (hasDigit(s) && s.includes('오브제컬렉션')) out.add(s.replace('오브제컬렉션', ''))
    const brand = [...BRANDS].find((b) => s.startsWith(b) && s.length > b.length)
    // 브랜드를 빼도 헷갈리지 않을 만큼 긴 이름만 줄여서 찾는다.
    if (brand) {
      const rest = s.slice(brand.length)
      if (!SPEC.test(rest) && (rest.length >= 5 || (hasDigit(rest) && rest.length >= 4))) out.add(rest)
    }
  }
  // 'AT-210', 'DW80F71Y1UEWS' 같은 모델 번호는 그것만으로 찾는다.
  for (const code of plainDash(name).toLowerCase().match(/[a-z0-9-]+/g) ?? []) {
    const c = code.replaceAll('-', '')
    if (c.length >= 4 && !SPEC.test(c) && /[a-z]{2}/.test(c) && /\d{2}/.test(c)) out.add(c.length >= 9 ? c.slice(0, -1) : c)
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
    found.push([i, i + form.length])
  }
  return found
}

// 글을 낱말로 나눈 것. 같은 글로 물건마다 부르므로 마지막 것만 외운다.
let split = {}
function wordsOf(text) {
  if (split.text !== text) split = { text, words: [...new Set(text.split(/[^0-9a-zà-ÿ가-힣]+/i).filter(Boolean).map(norm))] }
  return split.words
}
const PARTICLE = /^(은|는|이|가|을|를|의|과|와|도|로|으로|에|에서|만|나|이나|랑|이랑|처럼|보다|까지|부터|이며|이고|입니다|이에요|예요|사|제품|브랜드|시리즈|라인|제품군)?($|[^가-힣])/
/** 숫자 없는 짧은 이름이 다른 낱말 속에서 걸린 것인지. '한스그로에'의 '그로에', '스타일'의 '스타' */
function inOtherWord(text, form) {
  if (hasDigit(form) || form.length > 5) return false
  return !wordsOf(text).some((w) => {
    if (w.length < form.length) return (w.length > 1 || form.length > 2) && form.startsWith(w) // '조 말론'처럼 띄어 쓴 이름
    if (!w.startsWith(form)) return false
    const rest = w.slice(form.length)
    return /^[a-z]+$/.test(form) ? form.length > 3 || !/^[a-z]/.test(rest) : form.length > 3 || PARTICLE.test(rest)
  })
}

const cutUp = new Map()
/** 이름을 이루는 낱말들. 물건 이름과 흔한 말은 뺀다. */
function partsOf(name, item) {
  const key = `${item}|${name}`
  if (!cutUp.has(key)) {
    const nouns = item.split(' ').map(norm)
    const parts = name.replace(/^([^(\[（]+)[(\[（][^)\]）]*[)\]）](?=\s*\S)/, '$1 ').replace(/[(\[（].*$/, '').replace(/ (?=\d{1,2}( |$))/g, '').split(/[\s,/·&]+/)
      .map((p) => norm(p.replace(/(\d)(형|인치|인용|세대|년형)$/, '$1')))
      .filter((p) => p && !nouns.some((w) => w.length > 1 && (p === w || p.endsWith(w))) && !COMMON.has(p))
    // 브랜드를 빼고도 알아볼 수 있으면 브랜드는 없어도 된다.
    const rest = parts.filter((p) => !BRANDS.has(p))
    const clear = rest.length > 1 && rest.some((p) => hasDigit(p) && /[a-z가-힣]/.test(p))
    cutUp.set(key, clear ? rest : parts)
  }
  return cutUp.get(key)
}
const COMMON = new Set(['시리즈', '제품', '일반형', '계열', '기본형', '모델', '무선', '유선', '스마트', '자동', '대용량', '가정용', '휴대용', '프리미엄', '세트', '정품', '신형', '일반', '5g', 'lte', '2025', '2026'])

function scattered(t, name, item) {
  const parts = partsOf(name, item)
  const size = parts.join('').length
  if (parts.length < 2 || size < 5 || parts.every((p) => SPEC.test(p) || BRANDS.has(p)) || !parts.some((p) => p.length > 2)) return null
  const places = parts.map((p) => (t.includes(p) ? spots(t, p).filter(([from, to]) => !/^[a-z]{1,3}$/.test(p) || !(/[a-z]/.test(t[from - 1] ?? '') && /[a-z]/.test(t[to] ?? ''))) : []))
  if (places.some((p) => !p.length)) return null
  // 가장 드문 낱말을 가운데 두고 나머지가 그 곁에 있는지 본다.
  const rare = places.reduce((a, b) => (b.length < a.length ? b : a))
  for (const [from, to] of rare) {
    let left = from
    let right = to
    const near = places.every((list) => {
      const best = list.map((s) => [Math.max(0, from - s[1], s[0] - to), s]).sort((x, y) => x[0] - y[0])[0][1]
      left = Math.min(left, best[0])
      right = Math.max(right, best[1])
      return true
    })
    if (near && right - left <= size + GAP) return { from, to }
  }
  return null
}
const GAP = 12

const alone = (text, name) =>
  new RegExp(`(^|[^0-9a-z가-힣])${name}(은|는|이|가|을|를|의|과|와|도)?(?![0-9a-z가-힣])`, 'i').test(text)

/** 글에 나온 답의 번호들. 숫자가 든 모델명은 긴 이름이 차지한 자리에서 다시 찾지 않는다. */
export function findNames(text, answers, item = '') {
  const t = norm(text)
  const list = answers
    .flatMap((a, n) => [...new Set([a.name, ...(a.also ?? [])].flatMap((name) => forms(name, item)))].map((form) => ({ n, form })))
    .sort((a, b) => b.form.length - a.form.length)
  const used = []
  const hit = new Set()
  // 여러 답의 이름 앞에 되풀이되는 낱말은 브랜드로 본다. '삼양 불닭볶음면'의 '불닭볶음면'은 같은 제품이다.
  const firsts = new Map()
  for (const a of answers) {
    const f = norm(a.name.split(' ')[0])
    firsts.set(f, (firsts.get(f) ?? 0) + 1)
  }
  const isBrand = (s) => BRANDS.has(s) || firsts.get(s) > 1
  for (const { n, form } of list) {
    if (t.includes(form) && inOtherWord(text, form)) continue
    for (const [from, to] of spots(t, form)) {
      const inside = used.some((u) => from >= u.from && to <= u.to && u.n !== n)
      if (inside && hasDigit(form)) continue
      // 'Xbox Ally X' 속의 'Ally X', '그랜드 세이코' 속의 '세이코'는 다른 제품이다.
      if (inside && form.length <= 6 && used.some((u) => u.n !== n && from > u.from && to <= u.to && !isBrand(t.slice(u.from, from)))) continue
      hit.add(n)
      used.push({ from, to, n })
    }
  }
  // 이름의 낱말이 순서가 바뀌거나 다른 말이 끼어 흩어져 있어도 가까이 모여 있으면 찾는다.
  answers.forEach((a, n) => {
    if (hit.has(n)) return
    for (const name of [a.name, ...(a.also ?? [])]) {
      const at = scattered(t, name, item)
      if (!at || used.some((u) => u.n !== n && at.from >= u.from && at.to <= u.to)) continue
      hit.add(n)
      break
    }
  })
  // '맥', '턴'처럼 한 글자인 이름은 낱말로 따로 쓰였을 때만 찾는다.
  answers.forEach((a, n) => {
    if ([a.name, ...(a.also ?? [])].some((name) => /^[가-힣]$/.test(name.trim()) && alone(text, name.trim()))) hit.add(n)
  })
  return [...hit].sort((a, b) => a - b)
}

// 글자를 자모로 푼다. '데디카'와 '디디카'는 자모 하나만 다르다.
const jamo = (s) => s.normalize('NFD')
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  let j = 0
  while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++
  return Math.max(a.length, b.length) - i - j === 1
}

/** 고른 물건의 답을 글에서 찾는다. 외래어 표기가 자모 하나만 다르면 같은 낱말로 고쳐 읽는다. */
export function readNames(text, answers, item = '') {
  const nouns = norm(item)
  const words = new Set(answers.flatMap((a) => [a.name, ...(a.also ?? [])]).flatMap((n) => n.match(/[가-힣]{3,}/g) ?? [])
    .filter((w) => jamo(w).length >= 6 && !COMMON.has(w) && !nouns.includes(w)))
  const list = [...words].map((w) => [w, jamo(w)])
  const fixed = text.replace(/[가-힣]{3,}/g, (word) => {
    if (words.has(word) || (nouns.length > 2 && word.startsWith(nouns))) return word
    for (const [w, j] of list) {
      for (const n of [w.length, w.length - 1, w.length + 1]) {
        const rest = word.slice(n)
        // 짧은 낱말은 끝 글자까지 같아야 한다. '라이드'와 '라이더'는 다른 말이다.
        if (j.length < 7 && word[n - 1] !== w.at(-1)) continue
        if (word.length >= n && PARTICLE.test(rest) && oneOff(jamo(word.slice(0, n)), j) && !words.has(word.slice(0, w.length))) return w + rest
      }
    }
    return word
  })
  return findNames(fixed, answers, item)
}

const ALIKE = { 남자: '남자|남성', 여자: '여자|여성', 아기: '아기|유아|베이비', 강아지: '강아지|반려견|견종', 고양이: '고양이|반려묘|집사' }
/** '하이브리드 세단'의 '하이브리드'처럼 비슷한 물건을 가르는 꾸밈말이 글에 나온 만큼 더 믿는다. */
function qualified(t, name) {
  const words = name.split(' ').slice(0, -1).filter((w) => w.length > 1 && !COMMON.has(w))
  if (!words.length) return 0
  const times = words.map((w) => Math.min(3, t.match(new RegExp(ALIKE[w] ?? norm(w), 'g'))?.length ?? 0))
  return 0.4 * Math.min(...times)
}

/**
 * 어떤 물건을 물은 답인지 점수가 높은 순서로 놓는다. 단서가 없는 물건은 뺀다.
 * 물건 이름이 글 첫머리에 나오면 더 믿고, 그 물건의 제품이 하나도 없으면 덜 믿는다
 * ('스마트폰 기종에 맞는 거치대', 에어컨 브랜드 '캐리어').
 */
export function rankItems(text, items) {
  const found = items.map((item) => findNames(text, item.answers, item.item).map((n) => item.answers[n]))
  const hits = found.map((answers) => answers.map((a) => a.name))
  const count = new Map()
  for (const names of hits) for (const name of names) count.set(name, (count.get(name) ?? 0) + 1)
  // '얼음정수기'를 '정수기'로 세지 않도록 긴 물건 이름부터 지워 가며 센다.
  let left = norm(text)
  const start = Math.max(20, left.length * 0.1)
  const said = new Map()
  const whole = left
  const words = items.map((item) => [norm(item.item), item, item.item.split(' ').map(norm)])
  for (const [word, item, parts] of words.sort((a, b) => b[0].length - a[0].length)) {
    // '차량용 거치대'는 '차량용 휴대폰 거치대'로도 찾는다.
    const spots = [...left.matchAll(new RegExp(parts.join('[^|]{0,6}?'), 'g'))]
    said.set(item, { times: Math.min(2, spots.length), early: spots.length > 0 && spots[0].index < start })
    for (const f of spots) left = left.slice(0, f.index) + '|'.repeat(f[0].length) + left.slice(f.index + f[0].length)
  }
  return items
    .map((item, i) => {
      const { times, early } = said.get(item)
      const names = hits[i].reduce((sum, name, n) => sum + (found[i][n].vague ? 0.15 : 1) / count.get(name), 0)
      // 점수가 같으면 그 제품을 더 많은 AI가 말한 물건을 앞에 둔다.
      const voices = found[i].reduce((sum, a) => sum + a.by.length, 0)
      // 질문까지 함께 복사해 붙인 글이면 그 질문의 물건이다.
      const asked = Boolean(item.text) && whole.includes(norm(item.text))
      const extra = names || times ? qualified(whole, item.item) : 0
      return { item, voices, score: extra + times * 0.7 * (names ? 1 : 0.5) + names + (early ? 1.5 : 0) + (asked ? 5 : 0), named: times > 0 || asked }
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || b.voices - a.voices)
}

/** item: 고른 물건, 자신 없으면 null. maybe: 다른 물건일 수도 있으면 사용자에게 물어볼 후보 */
export function guess(text, items) {
  const [first, ...rest] = rankItems(text, items)
  if (!first) return { item: null, maybe: [] }
  // 점수가 낮아도 둘째보다 훨씬 앞서면 믿는다.
  if (first.score < 1.5 && (first.score < 0.7 || first.score < (rest[0]?.score ?? 0) * 1.5)) return { item: null, maybe: [first, ...rest].slice(0, 3).map((r) => r.item) }
  // 물건 이름 없이 제품만 보고 짐작했으면 더 넓게 되묻는다.
  const near = first.score * (first.named ? 0.5 : 0.35)
  return { item: first.item, maybe: rest.filter((r) => r.score > near).slice(0, 2).map((r) => r.item) }
}
export const guessItem = (text, items) => guess(text, items).item
