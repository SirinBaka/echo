self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

function safeInternalPath(raw) {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return '/'
  if (/^\/(inbox|teacher|appointments?|urgent-support)(\/|\?|#|$)/.test(raw)) return raw
  return '/'
}

self.addEventListener('push', (event) => {
  let payload = { title: 'ECHORICAL', body: 'Bạn có cập nhật mới.', url: '/', tag: 'echorical-update' }
  if (event.data) {
    try {
      const parsed = event.data.json()
      if (parsed && typeof parsed.title === 'string' && typeof parsed.body === 'string') {
        payload = {
          title: parsed.title.slice(0, 80),
          body: parsed.body.slice(0, 160),
          url: safeInternalPath(parsed.url),
          tag: typeof parsed.tag === 'string' ? parsed.tag.slice(0, 80) : 'echorical-update',
        }
      }
    } catch {
      /* fallback to minimal generic notification */
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/echorical.svg',
      badge: '/echorical.svg',
      tag: payload.tag,
      renotify: false,
      data: { url: payload.url },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetPath = safeInternalPath(event.notification?.data?.url)
  const targetUrl = new URL(targetPath, self.location.origin).toString()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          return client.focus().then((focused) => {
            if (focused && 'navigate' in focused) return focused.navigate(targetUrl).catch(() => focused)
            return focused
          })
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl)
    }),
  )
})
