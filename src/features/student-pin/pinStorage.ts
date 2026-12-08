export interface StudentProfile {
  name: string
  salt: string
  pinHash: string
  createdAt: string
}

const STORAGE_KEY = 'echorical.student.profile'
export const PIN_LENGTH = 4

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

function randomSalt() {
  const bytes = new Uint8Array(16)
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
    return bytesToHex(bytes)
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

async function hashPin(salt: string, pin: string): Promise<string> {
  const input = `${salt}:${pin}`
  if (globalThis.crypto?.subtle) {
    const encoded = new TextEncoder().encode(input)
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded)
    return bytesToHex(new Uint8Array(digest))
  }
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function isValidPin(pin: string) {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)
}

export function loadStudentProfile(): StudentProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StudentProfile>
    if (
      typeof parsed?.name === 'string' &&
      parsed.name.trim().length > 0 &&
      typeof parsed.salt === 'string' &&
      typeof parsed.pinHash === 'string'
    ) {
      return {
        name: parsed.name.trim(),
        salt: parsed.salt,
        pinHash: parsed.pinHash,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      }
    }
    return null
  } catch {
    return null
  }
}

export async function createStudentProfile(name: string, pin: string): Promise<StudentProfile> {
  const cleanName = name.trim()
  if (!cleanName) throw new Error('Vui lòng nhập tên hoặc biệt danh của bạn.')
  if (!isValidPin(pin)) throw new Error(`Mã PIN cần gồm đúng ${PIN_LENGTH} chữ số.`)
  const salt = randomSalt()
  const pinHash = await hashPin(salt, pin)
  const profile: StudentProfile = {
    name: cleanName,
    salt,
    pinHash,
    createdAt: new Date().toISOString(),
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profile))
  return profile
}

export async function verifyStudentPin(profile: StudentProfile, pin: string): Promise<boolean> {
  if (!isValidPin(pin)) return false
  const candidate = await hashPin(profile.salt, pin)
  return candidate === profile.pinHash
}

export async function updateStudentPin(
  profile: StudentProfile,
  oldPin: string,
  newPin: string,
  nextName?: string,
): Promise<StudentProfile> {
  const validOld = await verifyStudentPin(profile, oldPin)
  if (!validOld) throw new Error('Mã PIN hiện tại chưa đúng.')
  const cleanName = (nextName ?? profile.name).trim()
  if (!cleanName) throw new Error('Vui lòng nhập tên hoặc biệt danh của bạn.')
  if (!isValidPin(newPin)) throw new Error(`Mã PIN mới cần gồm đúng ${PIN_LENGTH} chữ số.`)
  const salt = randomSalt()
  const pinHash = await hashPin(salt, newPin)
  const updated: StudentProfile = {
    name: cleanName,
    salt,
    pinHash,
    createdAt: profile.createdAt,
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
  return updated
}

export function clearStudentProfile() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {}
}
