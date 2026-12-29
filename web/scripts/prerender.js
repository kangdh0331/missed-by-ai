// 물건마다 검색에 보이는 HTML과 sitemap을 만든다.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const preview = process.argv.includes('--preview')
const site = (process.env.SITE_URL || '').replace(/\/$/, '') // 예: https://example.pages.dev
const base = process.env.BASE_PATH || '/'
const dist = new URL('../dist/', import.meta.url)
const { items } = JSON.parse(
  readFileSync(new URL(`../data/items${preview ? '.preview' : ''}.json`, import.meta.url), 'utf8'),
)
if (!preview && !site) {
  console.error('SITE_URL이 필요합니다. 예: SITE_URL=https://주소 npm run build')
  process.exit(1)
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const template = readFileSync(new URL('index.html', dist), 'utf8')
const root = `${site}${base}`
const hasImage = existsSync(new URL('og.png', dist))

function page(title, desc, path, body) {
  const head = [
    `<meta name="description" content="${esc(desc)}" />`,
    !preview ? `<link rel="canonical" href="${root}${path}" />` : '<meta name="robots" content="noindex" />',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="AI가 빼놓은 답" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${root}${path}" />`,
    hasImage && `<meta property="og:image" content="${root}og.png" />`,
    `<meta name="twitter:card" content="${hasImage ? 'summary_large_image' : 'summary'}" />`,
  ]
  // 함수로 바꿔야 질문 속 $ 기호가 특별한 뜻으로 읽히지 않는다.
  return template
    .replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title>`)
    .replace('<!--head-->', () => head.filter(Boolean).join('\n    '))
    .replace('<!--body-->', () => body)
}

const links = items.map((i) => `<li><a href="${base}q/${i.slug}/">${esc(i.item)}</a></li>`).join('')
const how = 'AI 한 곳에 물어보고 사려는 순간, 다른 AI들은 말했는데 그 AI가 빼놓은 답을 바로 보여드려요.'
const source = (path = '') => `<p><a href="https://www.genrank.com/${path}">출처: GenRank.com</a></p>`

writeFileSync(
  new URL('index.html', dist),
  page('AI가 빼놓은 답: 사기 전에 한 번 더 확인하기', how, '', `<h1>AI가 빼놓은 답</h1><p>${how}</p><ul>${links}</ul>${source()}`),
)
for (const i of items) {
  const dir = new URL(`q/${i.slug}/`, dist)
  mkdirSync(dir, { recursive: true })
  const shared = i.answers.filter((a) => a.by.length > 1)
  const names = shared.map((a) => `<li>${esc(a.name)}: AI ${a.by.length}곳이 말했어요</li>`).join('')
  writeFileSync(
    new URL('index.html', dir),
    page(
      `${i.item} 추천에서 빠진 답은? | AI가 빼놓은 답`,
      `"${i.text}" AI 한 곳에만 물었다면 빼놓은 답이 있을 수 있어요. AI 두 곳 이상이 말한 답은 ${shared.length}개예요.`,
      `q/${i.slug}/`,
      `<h1>${esc(i.item)}, AI가 빼놓은 답</h1><p>${how}</p><h2>${esc(i.text)}</h2><ul>${names}</ul>` +
        `<p>${i.week} 주에 측정한 AI 답변입니다. 추천이나 품질 평가가 아닙니다.</p><ul>${links}</ul>${source(`ko-kr/q/${i.slug}`)}`,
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
