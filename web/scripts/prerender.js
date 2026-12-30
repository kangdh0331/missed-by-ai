// 물건마다 검색에 보이는 HTML과 sitemap을 만든다.
import { day, keptRates, sourceUrl } from '../src/pick.js'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const preview = process.argv.includes('--preview')
const site = (process.env.SITE_URL || '').replace(/\/$/, '') // 예: https://example.pages.dev
const base = process.env.BASE_PATH || '/'
const dist = new URL('../dist/', import.meta.url)
const { facts, items } = JSON.parse(
  readFileSync(new URL(`../data/items${preview ? '.preview' : ''}.json`, import.meta.url), 'utf8'),
)
if (!preview && !site) {
  console.error('SITE_URL이 필요합니다. 예: SITE_URL=https://주소 npm run build')
  process.exit(1)
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const template = readFileSync(new URL('index.html', dist), 'utf8')
const root = `${site}${base}`
const lastWeek = items.map((i) => i.week).sort().at(-1) // 새 주의 그림을 다시 받아 가게 주소에 붙인다

function page(title, desc, path, body, week = lastWeek) {
  const hasImage = existsSync(new URL(`${path}og.png`, dist))
  const head = [
    `<meta name="description" content="${esc(desc)}" />`,
    !preview ? `<link rel="canonical" href="${root}${path}" />` : '<meta name="robots" content="noindex" />',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="AI가 빼놓은 답" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${root}${path}" />`,
    hasImage && `<meta property="og:image" content="${root}${path}og.png?v=${week}" />`,
    hasImage && '<meta property="og:image:width" content="1200" />',
    hasImage && '<meta property="og:image:height" content="630" />',
    hasImage && `<meta property="og:image:alt" content="${esc(title)}" />`,
    `<meta name="twitter:card" content="${hasImage ? 'summary_large_image' : 'summary'}" />`,
  ]
  // 함수로 바꿔야 질문 속 $ 기호가 특별한 뜻으로 읽히지 않는다.
  return template
    .replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace('<!--head-->', () => head.filter(Boolean).join('\n    '))
    .replace('<!--body-->', () => body)
}

const links = items.map((i) => `<li><a href="${base}q/${i.slug}/">${esc(i.item)}</a></li>`).join('')
const kept = keptRates(facts)
const found = kept.length < 2 ? '' :
  `<h2>AI에게 일주일 뒤 다시 물었을 때 같은 답이 또 나온 비율</h2><ul>${kept.map((k) =>
    `<li>AI ${k.ais}곳${k.ais === 4 ? ' 이상이' : '만'} 말한 답: ${k.rate}% (${k.total}개 중 ${k.again}개)</li>`).join('')}</ul>` +
  `<p>${facts.before} 주와 ${facts.now} 주에 물건 ${facts.items}개를 물은 GenRank.com 답변을 견줬습니다.</p>`
const how = 'AI에게 받은 추천 답을 붙여 넣으면, 다른 AI들은 말했는데 그 답에서 빠진 제품을 찾아 드려요.'
const source = (path = '') => `<p><a href="https://www.genrank.com/${path}">출처: GenRank.com</a></p>`

// 화면이 켜지기 전에도, 자바스크립트가 없어도 읽을 수 있는 내용
const shell = (title, body) =>
  `<header><a href="${base}">AI가 빼놓은 답</a><h1>${title}</h1><p>${how}</p></header><main class="early">` +
  `<noscript><p>답을 붙여 넣어 확인하려면 브라우저에서 자바스크립트를 켜 주세요.</p></noscript>${body}</main>`

writeFileSync(
  new URL('index.html', dist),
  page('AI가 빼놓은 답: 사기 전에 한 번 더 확인하기', how, '', shell('AI가 추천한 것만 보고 사려고요?<br />빠진 제품을 찾아 드려요', `${found}<h2>확인할 수 있는 물건</h2><ul class="links">${links}</ul>${source()}`)),
)
for (const i of items) {
  const dir = new URL(`q/${i.slug}/`, dist)
  mkdirSync(dir, { recursive: true })
  const shared = i.answers.filter((a) => a.by.length > 1)
  const names = shared.map((a) => `<li>${esc(a.name)}: AI ${a.by.length}곳이 말했어요${a.was ? `, 지난주에는 ${a.was}곳` : ''}${a.new ? ' (이번 주 새로 나온 답)' : ''}</li>`).join('')
  writeFileSync(
    new URL('index.html', dir),
    page(
      `${i.item} 추천에서 빠진 답은? | AI가 빼놓은 답`,
      `"${i.text}" AI 한 곳에만 물었다면 빼놓은 답이 있을 수 있어요. AI 두 곳 이상이 말한 답은 ${shared.length}개예요.`,
      `q/${i.slug}/`,
      shell(`${esc(i.item)} 추천,<br />AI가 빼놓은 답`, `<h2>${esc(i.text)}</h2><p>${day(i.week)} 주 측정, <a href="${sourceUrl(i)}">출처: GenRank.com 원문 질문</a></p><ul class="names">${names}</ul>` +
        (i.gone ? `<h2>지난주에는 있었는데 이번 주에 사라진 답</h2><ul>${i.gone.map((g) => `<li>${esc(g.name)}: 지난주 AI ${g.by}곳</li>`).join('')}</ul>` : '') +
        `<p>${i.week} 주에 측정한 AI 답변입니다. 추천이나 품질 평가가 아닙니다.</p>${found}<h2>다른 물건</h2><ul class="links">${links}</ul>${source(`ko-kr/q/${i.slug}`)}`),
      i.week,
    ),
  )
}
copyFileSync(new URL('index.html', dist), new URL('404.html', dist))
if (preview) writeFileSync(new URL('robots.txt', dist), 'User-agent: *\nDisallow: /\n')
else {
  const urls = ['', ...items.map((i) => `q/${i.slug}/`)].map((u) => `<url><loc>${root}${u}</loc></url>`).join('')
  writeFileSync(new URL('sitemap.xml', dist),
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`)
  writeFileSync(new URL('robots.txt', dist), `User-agent: *\nAllow: /\nSitemap: ${root}sitemap.xml\n`)
}
console.log(`물건 페이지 ${items.length}개`)
