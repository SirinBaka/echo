export const liveConsultation = import.meta.env.VITE_CONSULTATION_API === '1'

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch('/api/v1' + path, {
    method, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(12000),
    ...(body === undefined ? {} : {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new ApiError(response.status, data?.message || 'Chưa thể kết nối. Vui lòng thử lại.')
  }
  return response.status === 204 ? undefined as T : response.json()
}
let guestSetup: Promise<void> | undefined
export function ensureGuestSession() {
  if (guestSetup) return guestSetup
  const open = () => api<void>('/guest/session','POST')
  guestSetup = (navigator.locks ? navigator.locks.request('echorical-guest-session',open) : open())
    .finally(() => {guestSetup=undefined})
  return guestSetup
}

export function actionError(error: unknown) {
  return error instanceof ApiError ? error.message : 'Kết nối bị gián đoạn. Vui lòng thử lại.'
}
