import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'

export const digest = value => createHash('sha256').update(value).digest('hex')
const hashPassword = (password, salt) => scryptSync(password, salt, 64)
const dummySalt = randomBytes(16).toString('hex')
const dummyHash = Buffer.alloc(64)

export async function provision(db, {email, password, role, name, school, officeEmail}) {
  const salt = randomBytes(16).toString('hex')
  await db.query(`INSERT INTO accounts(id,email,password_hash,role,display_name,school,office_email)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`, [randomUUID(),email.toLowerCase(),salt + ':' + hashPassword(password,salt).toString('hex'),role,name,school,officeEmail?.toLowerCase() ?? null])
}

export async function login(db, email, password, now, secure) {
  const {rows:[account]} = await db.query('SELECT * FROM accounts WHERE email=$1 AND active AND length(password_hash)>0', [email.toLowerCase()])
  const [salt, stored] = account?.password_hash.split(':') ?? [dummySalt, '']
  if (!timingSafeEqual(hashPassword(password,salt), stored ? Buffer.from(stored,'hex') : dummyHash) || !account) return null
  const token = randomBytes(32).toString('hex')
  await db.query('INSERT INTO sessions(token_hash,account_id,expires_at) VALUES ($1,$2,$3)',
    [digest(token),account.id,new Date(now.getTime()+8*3600000)])
  return {account, cookie: cookie(token, secure)}
}

function cookie(value, secure, lifetime = 28800) {
  return 'echo_session=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + lifetime + (secure ? '; Secure' : '')
}
export const expiredCookie = secure => cookie('', secure, 0)
export function sessionHash(request) {
  const token = /(?:^|;\s*)echo_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers.cookie ?? '')?.[1]
  return token ? digest(token) : null
}
export async function actorFor(db, request, now) {
  const token = sessionHash(request)
  if (!token) return null
  const {rows:[account]} = await db.query(`SELECT a.* FROM accounts a JOIN sessions s ON s.account_id=a.id
    WHERE s.token_hash=$1 AND s.expires_at>$2 AND a.active`, [token,now])
  return account ?? null
}
export const publicAccount = actor => actor && ({role:actor.role,name:actor.display_name})

