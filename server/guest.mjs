import { randomBytes, randomUUID } from 'node:crypto'
import { digest } from './accounts.mjs'

const lifetime = 180 * 86400

export async function startGuest(db, school, now, secure) {
  const id = randomUUID()
  return db.transaction(async query => {
    await query("INSERT INTO accounts(id,email,password_hash,role,display_name,school) VALUES ($1,$2,'','student','Học sinh',$3)",
      [id,id+'@guest.invalid',school])
    return issueGuestSession(query,id,now,secure)
  })
}

export async function issueGuestSession(query,id,now,secure) {
  const token = randomBytes(32).toString('hex')
  await query('INSERT INTO sessions(token_hash,account_id,expires_at) VALUES ($1,$2,$3)',
    [digest(token),id,new Date(now.getTime()+lifetime*1000)])
  return 'echo_guest='+token+'; Path=/api/v1/guest; HttpOnly; SameSite=Strict; Max-Age='+lifetime+(secure?'; Secure':'')
}

export function guestSessionHash(request) {
  const token = /(?:^|;\s*)echo_guest=([a-f0-9]{64})(?:;|$)/.exec(request.headers.cookie ?? '')?.[1]
  return token ? digest(token) : null
}

export async function guestActor(db, request, now) {
  const hash = guestSessionHash(request)
  if (!hash) return null
  const {rows:[actor]} = await db.query("SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account_id WHERE s.token_hash=$1 AND s.expires_at>$2 AND a.active AND a.role='student' AND a.password_hash=''",
    [hash,now])
  return actor ?? null
}
