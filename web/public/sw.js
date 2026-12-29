// 다른 앱이 공유한 글을 서버로 보내지 않고 이 기기에서 받는다. 그 밖의 요청은 건드리지 않는다.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const home = new URL('./', self.registration.scope)
  if (e.request.method !== 'POST' || new URL(e.request.url).pathname !== `${home.pathname}share`) return
  e.respondWith((async () => {
    const form = await e.request.formData()
    const text = ['title', 'text', 'url'].map((k) => form.get(k)).filter(Boolean).join('\n')
    await (await caches.open('shared')).put('text', new Response(text))
    return Response.redirect(`${home.href}?shared=1`, 303)
  })())
})
