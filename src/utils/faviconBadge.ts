let lastCount = -1
let currentBlobUrl: string | null = null
let baseImagePromise: Promise<HTMLImageElement> | null = null

function loadBaseIcon(): Promise<HTMLImageElement> {
  if (baseImagePromise) return baseImagePromise
  baseImagePromise = new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = '/echorical.svg'
  })
  return baseImagePromise
}

function setLinkHref(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'icon'
    document.head.appendChild(link)
  }
  link.type = href.startsWith('blob:') ? 'image/png' : 'image/svg+xml'
  link.href = href
}

export async function updateFaviconBadge(count: number) {
  const normalized = Math.max(0, Math.floor(count))
  if (normalized === lastCount) return
  lastCount = normalized

  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>
    clearAppBadge?: () => Promise<void>
  }
  if (normalized > 0) {
    void nav.setAppBadge?.(normalized).catch(() => {})
  } else {
    void nav.clearAppBadge?.().catch(() => {})
  }

  if (normalized === 0) {
    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl)
      currentBlobUrl = null
    }
    setLinkHref('/echorical.svg')
    return
  }

  try {
    const img = await loadBaseIcon()
    const size = 64
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(img, 0, 0, size, size)

    const label = normalized > 9 ? '9+' : String(normalized)
    const radius = label.length > 1 ? 19 : 16
    const cx = size - radius - 2
    const cy = radius + 2

    ctx.beginPath()
    ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2)
    ctx.fillStyle = '#FFFDF9'
    ctx.fill()

    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fillStyle = '#B85D50'
    ctx.fill()

    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 ${label.length > 1 ? 18 : 21}px system-ui, -apple-system, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx, cy + 1)

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob || lastCount !== normalized) return
    const nextUrl = URL.createObjectURL(blob)
    setLinkHref(nextUrl)
    if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl)
    currentBlobUrl = nextUrl
  } catch {
    /* fallback cleanly to document.title */
  }
}
