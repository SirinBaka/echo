export function formatTabTitle(pageTitle: string | undefined, studio: boolean, unreadCount: number) {
  const brand = studio ? 'ECHORICAL Studio' : 'ECHORICAL'
  const base = pageTitle ? `${pageTitle} | ${brand}` : studio ? brand : 'ECHORICAL — Bản hòa âm của thế giới cảm xúc'
  if (unreadCount <= 0) return base
  const badge = unreadCount > 99 ? '99+' : `${unreadCount}+`
  return `(${badge}) ${studio ? 'ECHORICAL Studio' : 'ECHORICAL'}`
}
