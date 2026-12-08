const positions = new Map<string, number>()

export function rememberScroll(key: string) {
  if (!positions.has(key) && positions.size > 60) {
    const oldest = positions.keys().next().value
    if (oldest !== undefined) positions.delete(oldest)
  }
  positions.set(key, window.scrollY)
}

export function savedScroll(key: string) {
  return positions.get(key)
}
