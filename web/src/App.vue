<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import data from '@items'
import Face from './Face.vue'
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
const example = ref(!slugInUrl() && !fromUrl)

const seen = ref([])
const status = ref('')
watch(
  [item, me],
  () => {
    seen.value = item.value ? saidBy(item.value, me.value) : []
    status.value = ''
  },
  { immediate: true },
)

const answered = computed(() => item.value.asked.includes(me.value))
const result = computed(() => findMissed(item.value, me.value, seen.value))
const nextAi = computed(() => (result.value.next === null ? null : ais[result.value.next]))
const editable = computed(() => item.value.answers.filter((a) => a.by.length > 1 || a.by.includes(me.value)))
const pageUrl = computed(() => `${base}q/${item.value.slug}/?ai=${ais[me.value].id}`)

function remember() {
  example.value = wrongUrl.value = false
  history.replaceState(null, '', pageUrl.value)
  document.title = `${item.value.item}, AI가 빼놓은 답`
}
function chooseItem(i) {
  item.value = i
  remember()
}
function chooseAi(n) {
  me.value = n
  remember()
  try {
    localStorage.setItem('missed:ai', ais[n].id)
  } catch {
    // 저장할 수 없어도 계속 쓸 수 있다.
  }
}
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
  const text = `${item.value.item} 추천, ${josa(ais[me.value].name, '이', '가')} 빼놓은 답 ${result.value.missed.length}개`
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
    <h1>AI 한 곳에 물어보고 사려고요?<br />빼놓은 답부터 보세요</h1>
    <p v-if="items.length">
      물건 {{ items.length }}개를 확인하니, AI 한 곳은 여러 AI가 말한 답의 평균 {{ rate }}%를 빼놓았어요.
    </p>
  </header>

  <main v-if="item">
    <p v-if="wrongUrl" class="notice">찾는 물건이 없어서 다른 물건을 보여드려요.</p>

    <section class="ask">
      <h2>무엇을 사려고 하나요?</h2>
      <div class="tabs">
        <button v-for="g in groups" :key="g" type="button" :aria-pressed="g === group" @click="group = g">{{ g }}</button>
      </div>
      <div class="chips">
        <button v-for="i in items.filter((x) => x.group === group)" :key="i.slug" type="button"
          :aria-pressed="i === item" @click="chooseItem(i)">{{ i.item }}</button>
      </div>

      <h2>어느 AI에 물어봤나요?</h2>
      <div class="faces">
        <button v-for="(ai, n) in ais" :key="ai.id" type="button" :aria-pressed="n === me" @click="chooseAi(n)">
          <Face :i="n" :on="n === me" />
          <span>{{ ai.name }}</span>
        </button>
      </div>
    </section>

    <section class="result" aria-live="polite">
      <p class="q"><b v-if="example">예시</b> “{{ item.text }}”</p>

      <template v-if="result.missed.length">
        <div class="next">
          <Face :i="me" />
          <h2>{{ josa(ais[me].name, '이', '가') }} 빼놓은 답 {{ result.missed.length }}개</h2>
        </div>
        <p v-if="!answered">이번 주 이 질문에는 {{ ais[me].name }}의 답이 없어서 모두 빼놓은 것으로 보여요.</p>
        <p>AI 두 곳 이상이 말한 답 {{ result.total }}개 중 {{ result.missed.length }}개가 빠졌어요.</p>
        <ul class="found">
          <li v-for="a in result.missed" :key="a.name">
            <a :href="askUrl('naver', a.name)" target="_blank" rel="noopener">{{ a.name }}</a>
            <span class="dots" aria-hidden="true"><i v-for="n in ais.length" :key="n" :class="{ hit: n <= a.by.length }" /></span>
            <small>{{ a.by.length }}곳이 말함</small>
          </li>
        </ul>
        <div class="go">
          <a class="main" :href="askUrl(ais[me].id, followUp(item, result.missed))" target="_blank" rel="noopener"
            @click="copy(followUp(item, result.missed), ais[me].id === 'navertab' ? '복사했어요. 네이버 검색에서 AI 탭을 눌러 주세요.' : '복사했어요. 새 창에 붙여 넣어 주세요.')">빼놓은 답까지 {{ ais[me].name }}에 비교 부탁하기</a>
          <button type="button" @click="share">공유하기</button>
        </div>
        <p v-if="nextAi" class="more">
          다른 AI에도 묻고 싶다면, 이 중 {{ result.nextCount }}개를 말한
          <a :href="askUrl(nextAi.id, item.text)" target="_blank" rel="noopener"
            @click="copy(item.text, nextAi.id === 'navertab' ? '질문을 복사했어요. 네이버 검색에서 AI 탭을 눌러 주세요.' : '질문을 복사했어요. 새 창에 붙여 넣어 주세요.')">{{ nextAi.name }} 열기</a>
        </p>
      </template>
      <template v-else>
        <h2 class="enough">빼놓은 답이 없어요</h2>
        <p>AI 두 곳 이상이 말한 답 {{ result.total }}개를 이미 다 들었어요. 더 묻지 않아도 괜찮아요.</p>
        <div class="go"><button type="button" @click="share">공유하기</button></div>
      </template>
      <p class="status" role="status">{{ status }}</p>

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
