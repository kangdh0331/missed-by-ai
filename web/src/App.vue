<script setup>
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import data from '@items'
import Face from './Face.vue'
import { findNames, guessItem, norm } from './match.js'
import { askUrl, findMissed, followUp, josa, missRate, saidBy } from './pick.js'

const { ais, items, preview } = data
const base = import.meta.env.BASE_URL
const groups = [...new Set(items.map((i) => i.group))]
const rate = missRate(items)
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
const waiting = ref('') // 물건을 몰라서 사용자가 고르기를 기다리는 답
// '소니 WF-1000XM6'이 있으면 '소니'는 따로 보여주지 않는다.
const known = computed(() => {
  const names = pasted.value ? namesIn(item.value) : []
  return names.filter((a) => !names.some((b) => a !== b && norm(b).includes(norm(a))))
})
const namesIn = (i) => findNames(pasted.value, i.answers, i.item).map((n) => i.answers[n].name)

// 물건 고르기: 이름으로 찾거나, 갈래마다 몇 개만 먼저 보여준다.
const FIRST = 12
const find = ref('')
const all = ref(false)
const inGroup = computed(() => {
  const word = norm(find.value)
  return items.filter((i) => (word ? norm(i.item).includes(word) : i.group === group.value))
})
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

const answered = computed(() => item.value.asked.includes(me.value))
const result = computed(() => findMissed(item.value, pasted.value ? -1 : me.value, seen.value))
const nextAi = computed(() => (result.value.next === null ? null : ais[result.value.next]))
const editable = computed(() => item.value.answers.filter((a) => a.by.length > 1 || seen.value.includes(a.name)))
const pageUrl = computed(() => `${base}q/${item.value.slug}/${pasted.value ? '' : `?ai=${ais[me.value].id}`}`)

function remember() {
  example.value = wrongUrl.value = false
  history.replaceState(null, '', pageUrl.value)
  document.title = `${item.value.item}, AI가 빼놓은 답`
}
async function showResult() {
  picking.value = false
  await nextTick()
  resultBox.value?.scrollIntoView({ behavior: 'smooth' })
}
function chooseItem(i) {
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
function chooseAi(n) {
  me.value = n
  pasted.value = waiting.value = ''
  remember()
  try {
    localStorage.setItem('missed:ai', ais[n].id)
  } catch {
    // 저장할 수 없어도 계속 쓸 수 있다.
  }
  showResult()
}
async function check() {
  document.activeElement?.blur() // 휴대폰 자판을 내린다
  const answer = text.value.trim()
  if (!answer) {
    note.value = '받은 답을 먼저 붙여 넣어 주세요.'
    return
  }
  const guess = guessItem(answer, items)
  pasted.value = guess ? answer : ''
  waiting.value = guess ? '' : answer
  if (guess) {
    item.value = guess
    group.value = guess.group
    note.value = ''
    remember()
  } else {
    picking.value = true
    note.value = `어떤 물건의 답인지 찾지 못했어요. 지금은 물건 ${items.length}개만 알아요. 아래에서 골라 주세요.`
    return
  }
  showResult()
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
  const text = `${item.value.item} 추천, ${who} 빼놓은 답 ${result.value.missed.length}개`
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
      물건 {{ items.length }}개를 확인하니, AI 한 곳은 여러 AI가 말한 답의 평균 {{ rate }}%를 빼놓았어요.
    </p>
  </header>

  <main v-if="item" :class="{ first: landed && !pasted && !waiting }">
    <p v-if="wrongUrl" class="notice">찾는 물건이 없어서 다른 물건을 보여드려요.</p>

    <section class="paste">
      <label for="answer">AI에게 받은 추천 답을 붙여 넣으세요</label>
      <textarea id="answer" v-model="text" rows="4" @paste="pastedIn" placeholder="무선 이어폰은 아이폰이면 에어팟 프로 3, 갤럭시면…"></textarea>
      <div class="go">
        <button type="button" class="main" @click="text.trim() ? check() : pasteNow()">{{ text.trim() ? '빠진 제품 찾기' : '복사한 답 붙여 넣기' }}</button>
        <button v-if="text" type="button" @click="text = pasted = waiting = note = ''">지우기</button>
      </div>
      <p class="status" role="status">{{ note }}</p>
      <p class="safe">붙여 넣은 글은 이 기기에서만 확인하고, 보내거나 저장하지 않아요.</p>
    </section>

    <details class="ask" :open="picking" @toggle="picking = $event.target.open">
      <summary>{{ pasted ? '물건이 다른가요? 직접 고르기' : example ? '받은 답이 없나요? 물건과 AI 고르기' : '다른 물건이나 AI 고르기' }}</summary>
      <h2>무엇을 사려고 하나요?</h2>
      <input v-model="find" type="search" enterkeyhint="search" autocomplete="off" aria-label="물건 이름으로 찾기" placeholder="물건 이름으로 찾기" />
      <div v-if="!find.trim()" class="tabs">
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
      <p v-if="pasted" class="q">{{ item.item }} 답으로 확인했어요. {{ known.length ? `답에서 찾은 제품: ${known.join(', ')}` : '이 답에서 아는 제품은 찾지 못했어요.' }}</p>
      <p v-else class="q"><b v-if="example">예시</b> “{{ item.text }}”</p>

      <template v-if="result.missed.length">
        <div class="next">
          <Face v-if="!pasted" :i="me" />
          <h2>{{ pasted ? '이 답에서 빠진 제품' : `${josa(ais[me].name, '이', '가')} 빼놓은 답` }} {{ result.missed.length }}개</h2>
        </div>
        <p v-if="!pasted && !answered">이번 주 이 질문에는 {{ ais[me].name }}의 답이 없어서 모두 빼놓은 것으로 보여요.</p>
        <p>AI 6곳에 같은 질문을 했을 때 두 곳 이상이 말한 {{ result.total }}개 중 {{ result.missed.length }}개가 빠졌어요.</p>
        <ul class="found">
          <li v-for="a in result.missed" :key="a.name">
            <a :href="askUrl('naver', a.name)" target="_blank" rel="noopener">{{ a.name }}</a>
            <span class="dots" aria-hidden="true"><i v-for="n in ais.length" :key="n" :class="{ hit: n <= a.by.length }" /></span>
            <small>{{ a.by.length }}곳이 말함</small>
          </li>
        </ul>
        <div class="go">
          <button v-if="pasted" type="button" class="main"
            @click="copy(followUp(item, result.missed), '복사했어요. 쓰던 AI 대화창에 붙여 넣어 주세요.')">빠진 제품까지 비교해 달라고 복사하기</button>
          <a v-else class="main" :href="askUrl(ais[me].id, followUp(item, result.missed))" target="_blank" rel="noopener"
            @click="copy(followUp(item, result.missed), ais[me].id === 'navertab' ? '복사했어요. 네이버 검색에서 AI 탭을 눌러 주세요.' : '복사했어요. 새 창에 붙여 넣어 주세요.')">빼놓은 답까지 {{ ais[me].name }}에 비교 부탁하기</a>
          <button type="button" @click="share">공유하기</button>
        </div>
      </template>
      <template v-else>
        <h2 class="enough">빼놓은 답이 없어요</h2>
        <p>AI 두 곳 이상이 말한 답 {{ result.total }}개를 이미 다 들었어요. 더 묻지 않아도 괜찮아요.</p>
        <div class="go"><button type="button" @click="share">공유하기</button></div>
      </template>
      <p class="status" role="status">{{ status }}</p>
      <p v-if="nextAi && result.missed.length" class="more">
        다른 AI에도 묻고 싶다면, 이 중 {{ result.nextCount }}개를 말한
        <a :href="askUrl(nextAi.id, item.text)" target="_blank" rel="noopener"
          @click="copy(item.text, nextAi.id === 'navertab' ? '질문을 복사했어요. 네이버 검색에서 AI 탭을 눌러 주세요.' : '질문을 복사했어요. 새 창에 붙여 넣어 주세요.')">{{ nextAi.name }} 열기</a>
      </p>

      <details class="edit">
        <summary>내가 받은 답과 다른가요? 고치면 다시 찾아 드려요</summary>
        <p>AI는 물을 때마다 다르게 답할 수 있어요. 내가 받은 답에 있던 이름만 켜 두세요.</p>
        <div class="chips">
          <button v-for="a in editable" :key="a.name" type="button" :aria-pressed="seen.includes(a.name)"
            @click="toggle(a.name)">{{ a.name }}</button>
        </div>
      </details>
    </section>
  </main>

  <main v-else class="none"><h2>질문을 준비하고 있어요</h2><p>조금 뒤에 다시 와 주세요.</p></main>

  <footer>
    <p v-if="item">{{ item.week }} 주에 측정한 AI 답변으로 찾았어요. 지금 물으면 답이 다를 수 있어요.</p>
    <p>많이 나온 답이 더 좋은 제품이라는 뜻은 아니에요. 사기 전에 가격과 사양을 확인하세요.</p>
    <p>
      <a :href="item ? `https://www.genrank.com/ko-kr/q/${item.slug}` : 'https://www.genrank.com/'"
        target="_blank" rel="noopener">출처: GenRank.com</a>
    </p>
  </footer>
</template>
