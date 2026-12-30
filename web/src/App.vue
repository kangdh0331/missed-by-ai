<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import data from '@items'
import Face from './Face.vue'
import { guess, norm, readNames } from './match.js'
import { askUrl, checkSeen, day, findMissed, findRare, followUp, josa, keptRates, missRate, saidBy, sampleText, searchItems, sinceLast, sourceUrl, weeksOld } from './pick.js'

const { ais, facts, items, preview } = data
const base = import.meta.env.BASE_URL
const groups = [...new Set(items.map((i) => i.group))]
const rate = missRate(items)
const kept = keptRates(facts)
const sameAi = facts?.same_ai[0] ? Math.round((facts.same_ai[1] / facts.same_ai[0]) * 100) : 0
const START = 'electronics-audio-best-general' // 처음 온 사람에게 보여줄 예시

const slugInUrl = () => location.pathname.slice(base.length).match(/^q\/([a-z0-9-]+)/)?.[1]
const findItem = (slug) => items.find((i) => i.slug === slug)
const wrongUrl = ref(Boolean(slugInUrl() && !findItem(slugInUrl())))
const item = shallowRef(findItem(slugInUrl()) ?? findItem(START) ?? items[0])
const group = ref(item.value?.group)

function savedAi() {
  try {
    return localStorage.getItem('missed:ai')
  } catch {
    return null
  }
}
const fromUrl = new URLSearchParams(location.search).get('ai')
const me = ref(Math.max(0, ais.findIndex((a) => a.id === (fromUrl ?? savedAi() ?? 'gpt'))))
// 공유받은 링크로 온 사람에게는 결과를 맨 위에 보여준다.
const landed = Boolean(slugInUrl() && !wrongUrl.value)
const example = ref(!slugInUrl() && !fromUrl)

// 붙여 넣은 답. 이 기기 안에서만 쓰고 어디에도 보내거나 저장하지 않는다.
const text = ref('')
const pasted = ref('')
const picking = ref(false)
const resultBox = ref(null)
const MAX = 20000 // AI 답 하나보다 훨씬 긴 글을 통째로 넣어도 멈추지 않게 앞부분만 읽는다
const maybe = shallowRef([]) // 답을 읽고 헷갈린 다른 물건
const waiting = ref('') // 물건을 몰라서 사용자가 고르기를 기다리는 답
const namesIn = (i) => readNames(pasted.value, i.answers, i.item).map((n) => i.answers[n].name)

// 물건 고르기: 이름으로 찾거나, 갈래마다 몇 개만 먼저 보여준다.
const FIRST = 12
const find = ref('')
const all = ref(false)
const inGroup = computed(() => (norm(find.value) ? searchItems(items, find.value) : items.filter((i) => i.group === group.value)))
const choices = computed(() => (all.value ? inGroup.value : inGroup.value.filter((i, n) => n < FIRST || i === item.value)))
watch([group, find], () => (all.value = false))

const seen = ref([])
const status = ref('')
const note = ref('')
watch(
  [item, me, pasted],
  () => {
    seen.value = !item.value ? [] : pasted.value ? namesIn(item.value) : saidBy(item.value, me.value)
    status.value = ''
  },
  { immediate: true },
)

// 붙여 넣은 답에 있던 제품. AI 한 곳만 말한 것은 다시 확인하라고 알린다.
const mine = computed(() => (pasted.value ? checkSeen(item.value, seen.value) : { list: [], alone: [] }))
const answered = computed(() => item.value.asked.includes(me.value))
const result = computed(() => findMissed(item.value, pasted.value ? -1 : me.value, seen.value))
// AI 한 곳만 말한 답은 접어 두고, 고른 것만 비교 부탁에 담는다.
const FEW = 6
const rare = computed(() => findRare(item.value, seen.value))
const allRare = ref(false)
const picked = ref([])
const asking = computed(() => [...result.value.missed, ...rare.value.filter((a) => picked.value.includes(a.name))])
const added = computed(() => {
  const n = asking.value.length - result.value.missed.length
  return n ? `과 담은 ${n}개까지` : '까지'
})
watch([item, me, pasted], () => {
  picked.value = []
  allRare.value = false
})
const pick = (name) =>
  (picked.value = picked.value.includes(name) ? picked.value.filter((n) => n !== name) : [...picked.value, name])
const nextAi = computed(() => (result.value.next === null ? null : ais[result.value.next]))
const editable = computed(() => item.value.answers.filter((a) => a.by.length > 1 || seen.value.includes(a.name)))
const pageUrl = computed(() => `${base}q/${item.value.slug}/${pasted.value ? '' : `?ai=${ais[me.value].id}`}`)

// 지난번에 본 물건. 붙여 넣은 글이 아니라 물건과 그때 화면에 있던 답 이름만 이 기기에 남긴다.
function lastSeen() {
  try {
    return JSON.parse(localStorage.getItem('missed:last'))
  } catch {
    return null
  }
}
const back = shallowRef(landed ? null : sinceLast(lastSeen(), items))
function openBack() {
  const { item: i } = back.value
  waiting.value = note.value = '' // 물건을 못 정한 글이 이 물건에 붙지 않게 한다
  chooseItem(i)
  showResult()
}

function remember(save = true) {
  back.value = null
  if (save) try {
    const names = item.value.answers.filter((a) => a.by.length > 1).map((a) => a.name)
    localStorage.setItem('missed:last', JSON.stringify({ slug: item.value.slug, week: item.value.week, names }))
  } catch {
    // 저장할 수 없어도 계속 쓸 수 있다.
  }
  example.value = wrongUrl.value = false
  history.replaceState(null, '', pageUrl.value)
  document.title = `${item.value.item}, AI가 빼놓은 답`
}
// 휴대폰 자판이 닫히며 화면 크기가 바뀌면 부드러운 이동이 끊긴다. 자판을 내리고 다 닫힐 때까지 기다린다.
// 버튼을 누르면 선택이 글 칸에서 버튼으로 옮겨 가므로, 자판이 열렸는지는 화면 높이가 줄었는지로 안다.
const view = window.visualViewport
let full = { width: view?.width, height: view?.height }
view?.addEventListener('resize', () => {
  if (view.width !== full.width || view.height > full.height) full = { width: view.width, height: view.height }
})
async function closeKeyboard() {
  const open = view && view.height < full.height - 120
  document.activeElement?.blur()
  if (!open) return
  await new Promise((done) => {
    let quiet = setTimeout(done, 600)
    const wait = () => {
      clearTimeout(quiet)
      quiet = setTimeout(done, 150)
    }
    view.addEventListener('resize', wait)
    setTimeout(() => {
      view.removeEventListener('resize', wait)
      done()
    }, 1000)
  })
}
async function showResult() {
  picking.value = false
  await closeKeyboard()
  await nextTick()
  const go = () => resultBox.value?.scrollIntoView({ behavior: 'smooth' })
  go()
  // 느린 휴대폰에서는 자판이 이제야 열리거나 닫히면서 내려가던 화면을 멈춘다. 손대기 전까지만 다시 내려간다.
  let late
  const again = () => {
    clearTimeout(late)
    late = setTimeout(go, 150)
  }
  const stop = () => {
    clearTimeout(late)
    clearTimeout(end)
    view?.removeEventListener('resize', again)
    for (const e of ['touchstart', 'wheel', 'keydown']) removeEventListener(e, stop)
  }
  const end = setTimeout(stop, 2000)
  view?.addEventListener('resize', again)
  for (const e of ['touchstart', 'wheel', 'keydown']) addEventListener(e, stop, { passive: true })
}
function chooseItem(i) {
  maybe.value = []
  item.value = i
  group.value = i.group
  find.value = ''
  if (waiting.value) {
    pasted.value = waiting.value
    waiting.value = note.value = ''
  }
  remember()
  if (pasted.value) showResult()
}
// 잘못 읽은 물건을 한 번에 바꾼다. 붙여 넣은 답은 그대로 쓴다.
function swap(i) {
  chooseItem(i)
  note.value = ''
}
function chooseAi(n) {
  maybe.value = []
  me.value = n
  pasted.value = waiting.value = note.value = ''
  remember()
  try {
    localStorage.setItem('missed:ai', ais[n].id)
  } catch {
    // 저장할 수 없어도 계속 쓸 수 있다.
  }
  showResult()
}
async function check(sample = false) {
  const answer = text.value.trim().slice(0, MAX)
  if (!answer) {
    document.activeElement?.blur()
    note.value = '받은 답을 먼저 붙여 넣어 주세요.'
    return
  }
  const read = guess(answer, items)
  maybe.value = read.maybe
  pasted.value = read.item ? answer : ''
  waiting.value = read.item ? '' : answer
  if (read.item) {
    item.value = read.item
    group.value = read.item.group
    note.value = sample ? '직접 만든 예시 글이에요. 받은 답이 있으면 지우고 붙여 넣어 보세요.' : ''
    remember(!sample)
  } else {
    document.activeElement?.blur()
    picking.value = !read.maybe.length
    note.value = read.maybe.length
      ? '어떤 물건의 답인지 확실하지 않아요. 이 중에 있나요?'
      : `어떤 물건의 답인지 찾지 못했어요. 지금은 물건 ${items.length}개만 알아요. 아래에서 골라 주세요.`
    return
  }
  showResult()
}
function clear() {
  text.value = pasted.value = waiting.value = note.value = ''
  maybe.value = []
}
function trySample() {
  text.value = sampleText(findItem(START) ?? items[0])
  check(true)
}
// 빈 칸에 길게 눌러 붙여 넣으면 버튼을 누르지 않아도 바로 찾는다.
async function pastedIn() {
  if (text.value) return
  await new Promise((done) => setTimeout(done))
  if (text.value.trim()) check()
}
async function pasteNow() {
  try {
    text.value = await navigator.clipboard.readText()
  } catch {
    note.value = '바로 붙여 넣지 못했어요. 위 칸을 길게 눌러 붙여 넣어 주세요.'
    return
  }
  check()
}
// 다른 앱의 공유 메뉴에서 받은 글. 서비스 워커가 잠깐 맡아 둔 것을 꺼내고 바로 지운다.
async function takeShared() {
  if (!new URLSearchParams(location.search).has('shared')) return
  history.replaceState(null, '', base)
  try {
    const box = await caches.open('shared')
    const got = await box.match('text')
    await box.delete('text')
    text.value = (await got?.text()) ?? ''
    if (text.value) check()
  } catch {
    note.value = '공유한 글을 받지 못했어요. 복사해서 붙여 넣어 주세요.'
  }
}
takeShared()

function toggle(name) {
  seen.value = seen.value.includes(name) ? seen.value.filter((n) => n !== name) : [...seen.value, name]
}
async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text)
    status.value = done
  } catch {
    status.value = `복사하지 못했어요. 직접 복사해 주세요: ${text}`
  }
}
async function share() {
  const url = new URL(pageUrl.value, location.href).href
  const who = pasted.value ? '내가 받은 AI 답이' : josa(ais[me.value].name, '이', '가')
  const n = result.value.missed.length
  const text = pasted.value && !mine.value.list.length ? `${item.value.item} 추천, 여러 AI가 말한 제품 ${n}개`
    : n ? `${item.value.item} 추천, ${who} 빼놓은 답 ${n}개` : `${item.value.item} 추천, ${who} 빼놓은 답이 없어요`
  if (!navigator.share) return copy(`${text}\n${url}`, '복사했어요. 친구에게 붙여 넣어 주세요.')
  try {
    await navigator.share({ text, url })
  } catch (e) {
    if (e.name !== 'AbortError') copy(`${text}\n${url}`, '복사했어요. 친구에게 붙여 넣어 주세요.')
  }
}
</script>

<template>
  <p v-if="preview" class="preview">내부 확인용 미리보기입니다. 아직 확정하지 않은 질문이 들어 있어요.</p>
  <header>
    <a :href="base">AI가 빼놓은 답</a>
    <h1>AI가 추천한 것만 보고 사려고요?<br />빠진 제품을 찾아 드려요</h1>
    <p v-if="items.length">
      물건 {{ items.length }}개를 확인하니, AI 한 곳은 여러 AI가 말한 답의 평균 {{ rate }}%&NoBreak;를 빼놓았어요.
    </p>
  </header>

  <main v-if="item" :class="{ first: landed && !pasted && !waiting }">
    <p v-if="wrongUrl" class="notice">찾는 물건이 없어서 다른 물건을 보여드려요.</p>
    <p v-if="back" class="back">
      지난번에 본 {{ back.item.item }}, {{ day(back.item.week) }} 주 답으로 바뀌었어요.
      <button type="button" @click="openBack">{{ back.fresh.length ? `새로 들어온 답 ${back.fresh.length}개 보기` : '다시 보기' }}</button>
    </p>

    <section class="paste">
      <label for="answer">AI에게 받은 추천 답을 붙여 넣으세요</label>
      <!-- v-model은 한글을 조합하는 동안 값을 바꾸지 않아서 @input으로 받는다. -->
      <textarea id="answer" :value="text" rows="4" @input="text = $event.target.value" @paste="pastedIn" placeholder="무선 이어폰은 아이폰이면 에어팟 프로 3, 갤럭시면…"></textarea>
      <div class="go">
        <button type="button" class="main" @click="text.trim() ? check() : pasteNow()">{{ text.trim() ? '빠진 제품 찾기' : '복사한 답 붙여 넣기' }}</button>
        <button v-if="text" type="button" @click="clear">지우기</button>
        <button v-else type="button" @click="trySample">예시 답으로 해보기</button>
      </div>
      <p class="status" role="status">{{ note }}</p>
      <div v-if="waiting && maybe.length" class="chips maybe">
        <button v-for="i in maybe" :key="i.slug" type="button" @click="chooseItem(i)">{{ i.item }}</button>
        <button type="button" class="rest" @click="picking = true">여기에 없어요</button>
      </div>
      <p class="safe">붙여 넣은 글은 이 기기에서만 확인하고, 보내거나 저장하지 않아요.</p>
    </section>

    <details class="ask" :open="picking" @toggle="picking = $event.target.open">
      <summary>{{ pasted ? '물건이 다른가요? 직접 고르기' : example ? '받은 답이 없나요? 물건과 AI 고르기' : '다른 물건이나 AI 고르기' }}</summary>
      <h2>무엇을 사려고 하나요?</h2>
      <input :value="find" type="search" @input="find = $event.target.value" enterkeyhint="search" autocomplete="off" aria-label="물건 이름으로 찾기" placeholder="물건 이름으로 찾기" />
      <div v-if="!norm(find)" class="tabs">
        <button v-for="g in groups" :key="g" type="button" :aria-pressed="g === group" @click="group = g">{{ g }}</button>
      </div>
      <div class="chips">
        <button v-for="i in choices" :key="i.slug" type="button"
          :aria-pressed="i === item" @click="chooseItem(i)">{{ i.item }}</button>
        <button v-if="choices.length < inGroup.length" type="button" class="rest" @click="all = true">{{ inGroup.length - choices.length }}개 더 보기</button>
        <p v-if="!inGroup.length">아직 모르는 물건이에요. 다른 이름으로 찾아보세요.</p>
      </div>

      <h2>어느 AI에 물어봤나요?</h2>
      <div class="faces">
        <button v-for="(ai, n) in ais" :key="ai.id" type="button" :aria-pressed="n === me" @click="chooseAi(n)">
          <Face :i="n" :on="n === me" />
          <span>{{ ai.name }}</span>
        </button>
      </div>
    </details>

    <section v-if="!waiting" ref="resultBox" class="result" aria-live="polite">
      <p v-if="pasted" class="q">{{ item.item }} 답으로 확인했어요.{{ mine.list.length ? '' : ' 다만 이 답에서 아는 제품 이름은 찾지 못했어요. 아래에 이미 들은 제품이 있을 수 있어요.' }}</p>
      <div v-if="pasted && maybe.length" class="chips maybe">
        <p>혹시 다른 물건의 답인가요?</p>
        <button v-for="i in maybe" :key="i.slug" type="button" @click="swap(i)">{{ i.item }}</button>
      </div>
      <p v-else class="q"><b v-if="example">예시</b> “{{ item.text }}”</p>

      <template v-if="result.missed.length">
        <div class="next">
          <Face v-if="!pasted" :i="me" />
          <h2>{{ pasted ? (mine.list.length ? '이 답에서 빠진 제품' : '여러 AI가 말한 제품') : `${josa(ais[me].name, '이', '가')} 빼놓은 답` }} {{ result.missed.length }}개</h2>
        </div>
        <p v-if="!pasted && !answered">이번 주 이 질문에는 {{ ais[me].name }}의 답이 없어서 모두 빼놓은 것으로 보여요.</p>
        <p>AI 6곳에 같은 질문을 했을 때 두 곳 이상이 말한 {{ result.total }}개{{ pasted && !mine.list.length ? '예요.' : ` 중 ${result.missed.length}개가 빠졌어요.` }}</p>
        <p class="from">{{ day(item.week) }} 주 측정 <a :href="sourceUrl(item)" target="_blank" rel="noopener">출처: GenRank.com 원문 질문</a></p>
        <ul class="found">
          <li v-for="a in result.missed" :key="a.name">
            <span class="name"><a :href="askUrl('naver', a.name)" target="_blank" rel="noopener">{{ a.name }}</a> <b v-if="a.new">이번 주 새로 나옴</b></span>
            <span class="dots" aria-hidden="true"><i v-for="n in ais.length" :key="n" :class="{ hit: n <= a.by.length }" /></span>
            <small>{{ a.by.length }}곳이 말함<span v-if="a.was">지난주 {{ a.was }}곳</span></small>
          </li>
        </ul>
        <div class="go">
          <button v-if="pasted" type="button" class="main"
            @click="copy(followUp(item, asking, mine.alone), '복사했어요. 쓰던 AI 대화창에 붙여 넣어 주세요.')">빠진 제품{{ added }} 비교해 달라고 복사하기</button>
          <a v-else class="main" :href="askUrl(ais[me].id, followUp(item, asking))" target="_blank" rel="noopener"
            @click="copy(followUp(item, asking), ais[me].id === 'navertab' ? '복사했어요. 네이버 검색에서 AI 탭을 눌러 주세요.' : '복사했어요. 새 창에 붙여 넣어 주세요.')">빼놓은 답{{ added }} {{ ais[me].name }}에 비교 부탁하기</a>
          <button type="button" @click="share">공유하기</button>
        </div>
      </template>
      <template v-else>
        <h2 class="enough">빼놓은 답이 없어요</h2>
        <p>AI 두 곳 이상이 말한 답 {{ result.total }}개를 이미 다 들었어요. 더 묻지 않아도 괜찮아요.</p>
        <p class="from">{{ day(item.week) }} 주 측정 <a :href="sourceUrl(item)" target="_blank" rel="noopener">출처: GenRank.com 원문 질문</a></p>
        <div class="go">
          <button v-if="asking.length || mine.alone.length" type="button" class="main"
            @click="copy(followUp(item, asking, mine.alone), '복사했어요. 쓰던 AI 대화창에 붙여 넣어 주세요.')">{{ asking.length ? `담은 ${asking.length}개도 비교해 달라고 복사하기` : '한 곳만 말한 제품 확인해 달라고 복사하기' }}</button>
          <button type="button" @click="share">공유하기</button>
        </div>
      </template>
      <p class="status" role="status">{{ status }}</p>
      <p v-if="nextAi && result.missed.length" class="more">
        다른 AI에도 묻고 싶다면, 이 중 {{ result.nextCount }}개를 말한
        <a :href="askUrl(nextAi.id, item.text)" target="_blank" rel="noopener"
          @click="copy(item.text, nextAi.id === 'navertab' ? '질문을 복사했어요. 네이버 검색에서 AI 탭을 눌러 주세요.' : '질문을 복사했어요. 새 창에 붙여 넣어 주세요.')">{{ nextAi.name }} 열기</a>
      </p>

      <div v-if="mine.list.length" class="mine">
        <h2>받은 답 속 제품 {{ mine.list.length }}개</h2>
        <ul class="found">
          <li v-for="a in mine.list" :key="a.name">
            <span class="name">{{ a.name }} <b v-if="a.by.length === 1">다시 확인하세요</b></span>
            <span class="dots" aria-hidden="true"><i v-for="n in ais.length" :key="n" :class="{ hit: n <= a.by.length }" /></span>
            <small>{{ a.by.length }}곳{{ a.by.length === 1 ? '만' : '이' }} 말함<span v-if="a.was">지난주 {{ a.was }}곳</span></small>
          </li>
        </ul>
        <p v-if="mine.alone.length">AI 한 곳만 말한 제품이 {{ mine.alone.length }}개 있어요.{{ kept[0]?.ais === 1 ? ` 이런 답은 일주일 뒤 ${kept[0].rate}%\u2060만 다시 나왔어요.` : '' }} 위 버튼으로 복사하면 지금 파는 제품이 맞는지도 함께 물어봐요.</p>
      </div>

      <p v-if="item.gone" class="gone">
        <b>지난주에는 있었는데 이번 주에 사라진 답</b>
        <span v-for="g in item.gone" :key="g.name">{{ g.name }} <small>지난주 {{ g.by }}곳</small></span>
      </p>

      <details v-if="rare.length" class="edit rare">
        <summary>더 다양한 답 보기: AI 한 곳만 말한 {{ rare.length }}개</summary>
        <p>한 곳만 말한 답이라 틀린 이름이 섞일 수 있어요.{{ kept[0]?.ais === 1 ? ` 이런 답은 일주일 뒤 ${kept[0].rate}%\u2060만 다시 나왔어요.` : '' }} 눌러서 찾아보고, 궁금한 것은 담아서 함께 비교해 보세요.</p>
        <ul class="found">
          <li v-for="a in allRare ? rare : rare.slice(0, FEW)" :key="a.name">
            <a :href="askUrl('naver', a.name)" target="_blank" rel="noopener">{{ a.name }}</a>
            <small>{{ ais[a.by[0]].name }}</small>
            <button type="button" :aria-pressed="picked.includes(a.name)" :aria-label="`${a.name} 담기`" @click="pick(a.name)">{{ picked.includes(a.name) ? '담음' : '담기' }}</button>
          </li>
        </ul>
        <button v-if="!allRare && rare.length > FEW" type="button" class="rest" @click="allRare = true">{{ rare.length - FEW }}개 더 보기</button>
      </details>

      <details class="edit">
        <summary>내가 받은 답과 다른가요? 고치면 다시 찾아 드려요</summary>
        <p>AI는 물을 때마다 다르게 답할 수 있어요. 내가 받은 답에 있던 이름만 켜 두세요.</p>
        <div class="chips">
          <button v-for="a in editable" :key="a.name" type="button" :aria-pressed="seen.includes(a.name)"
            @click="toggle(a.name)">{{ a.name }}</button>
        </div>
      </details>
    </section>

    <section v-if="kept.length > 1" class="facts">
      <h2>AI {{ kept[0].ais }}곳만 말한 답은<br />일주일 뒤 {{ kept[0].rate }}%&NoBreak;만 다시 나왔어요</h2>
      <p>{{ kept.at(-1).ais }}곳{{ kept.at(-1).ais === 4 ? ' 이상이' : '이' }} 말한 답은 {{ kept.at(-1).rate }}%&NoBreak;가 다시 나왔어요. GenRank.com이 물건 {{ facts.items }}개를 AI 6곳에 두 주 연속 똑같이 물은 답으로 셌어요.</p>
      <dl>
        <div v-for="k in kept" :key="k.ais">
          <dt>{{ k.ais }}곳{{ k.ais === 4 ? ' 이상' : '' }}</dt>
          <dd><i :style="{ width: `${k.rate}%` }" /><span>{{ k.rate }}%</span></dd>
        </div>
      </dl>
      <p v-if="sameAi">같은 AI도 지난주에 말한 답의 {{ sameAi }}%&NoBreak;만 다시 말했어요. 그래서 한 번 받은 답만 보고 사면 놓치는 제품이 생겨요.</p>
      <details>
        <summary>어떻게 셌나요?</summary>
        <p>{{ day(facts.before) }} 주와 {{ day(facts.now) }} 주에 같은 질문을 한 GenRank.com 답변을 견줬어요.
          {{ kept.map((k) => `${k.ais}곳${k.ais === 4 ? ' 이상' : ''} ${k.total}개 중 ${k.again}개`).join(', ') }}가 다시 나왔어요.</p>
        <p>이름이 같은 것만 셌어요. 표기가 달라 이어지지 않은 답이 있으면 실제 비율은 더 높을 수 있어요. 두 주만 견준 결과이고, 제품이 좋다는 뜻은 아니에요.</p>
      </details>
    </section>
  </main>

  <main v-else class="none"><h2>질문을 준비하고 있어요</h2><p>조금 뒤에 다시 와 주세요.</p></main>

  <footer>
    <p v-if="item && weeksOld(item.week) > 1" class="old">측정한 지 {{ weeksOld(item.week) }}주가 지난 답이에요. 새 답으로 바꾸는 일이 늦어지고 있어요.</p>
    <p v-if="item">{{ item.week }} 주에 측정한 AI 답변으로 찾았어요. 지금 물으면 답이 다를 수 있어요. 매주 새로 측정한 답으로 바꿔요.</p>
    <p v-if="item?.answers.some((a) => a.new)">‘이번 주 새로 나옴’은 지난주 같은 질문에서 어느 AI도 말하지 않은 답이에요.</p>
    <p>많이 나온 답이 더 좋은 제품이라는 뜻은 아니에요. 사기 전에 가격과 사양을 확인하세요.</p>
    <p>
      <a :href="item ? sourceUrl(item) : 'https://www.genrank.com/'"
        target="_blank" rel="noopener">출처: GenRank.com</a>
    </p>
  </footer>
</template>
