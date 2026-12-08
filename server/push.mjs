import { createCipheriv, createECDH, createHash, createPrivateKey, createSign, hkdfSync, randomBytes, randomUUID } from 'node:crypto'

function base64Url(buf) {
  return Buffer.from(buf).toString('base64url')
}

function vapidConfig(env = process.env) {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() || ''
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() || ''
  const subject = env.VAPID_SUBJECT?.trim() || 'mailto:noreply@echorical.invalid'
  if (!publicKey || !privateKey) return null
  return { publicKey, privateKey, subject }
}

export function pushPublicConfig(env = process.env) {
  const cfg = vapidConfig(env)
  return { configured: Boolean(cfg), publicKey: cfg?.publicKey ?? null }
}

function buildVapidJwt(audience, subject, publicKeyB64, privateKeyB64) {
  const header = base64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600
  const claims = base64Url(JSON.stringify({ aud: audience, exp, sub: subject }))
  const unsigned = `${header}.${claims}`
  const pubBuf = Buffer.from(publicKeyB64, 'base64url')
  const x = base64Url(pubBuf.subarray(1, 33))
  const y = base64Url(pubBuf.subarray(33, 65))
  const d = base64Url(Buffer.from(privateKeyB64, 'base64url'))
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x, y, d }, format: 'jwk' })
  const sig = createSign('SHA256').update(unsigned).sign({ key, dsaEncoding: 'ieee-p1363' })
  return `${unsigned}.${base64Url(sig)}`
}

function encryptWebPushPayload(plaintext, p256dhB64, authSecretB64) {
  const uaPublic = Buffer.from(p256dhB64, 'base64url')
  const authSecret = Buffer.from(authSecretB64, 'base64url')
  const ecdh = createECDH('prime256v1')
  const asPublic = ecdh.generateKeys()
  const shared = ecdh.computeSecret(uaPublic)
  const salt = randomBytes(16)

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic])
  const ikm = Buffer.from(hkdfSync('sha256', shared, authSecret, keyInfo, 32))
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))

  const padded = Buffer.concat([Buffer.from(plaintext, 'utf8'), Buffer.from([2])])
  const cipher = createCipheriv('aes-128-gcm', cek, nonce)
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()])

  const rs = Buffer.alloc(4)
  rs.writeUInt32BE(4096, 0)
  const idlen = Buffer.from([asPublic.length])
  return Buffer.concat([salt, rs, idlen, asPublic, encrypted])
}

export function isInQuietHours(prefs, now = new Date()) {
  if (!prefs?.quietStart || !prefs?.quietEnd) return false
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now)
  const toMin = s => {
    const [h, m] = s.split(':').map(Number)
    return h * 60 + m
  }
  const cur = toMin(parts)
  const start = toMin(prefs.quietStart)
  const end = toMin(prefs.quietEnd)
  if (start === end) return false
  return start < end ? (cur >= start && cur < end) : (cur >= start || cur < end)
}

export async function getPreferences(db, userId) {
  const { rows: [row] } = await db.query(
    `SELECT tab_badge AS "tabBadge", favicon_badge AS "faviconBadge", in_app_toast AS "inAppToast",
            web_push AS "webPush", sound, quiet_start AS "quietStart", quiet_end AS "quietEnd"
     FROM notification_preferences WHERE user_id=$1`,
    [userId],
  )
  return row ?? {
    tabBadge: true,
    faviconBadge: true,
    inAppToast: true,
    webPush: true,
    sound: false,
    quietStart: null,
    quietEnd: null,
  }
}

export async function savePreferences(db, userId, prefs, now = new Date()) {
  await db.query(
    `INSERT INTO notification_preferences (user_id, tab_badge, favicon_badge, in_app_toast, web_push, sound, quiet_start, quiet_end, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (user_id) DO UPDATE SET
       tab_badge=EXCLUDED.tab_badge,
       favicon_badge=EXCLUDED.favicon_badge,
       in_app_toast=EXCLUDED.in_app_toast,
       web_push=EXCLUDED.web_push,
       sound=EXCLUDED.sound,
       quiet_start=EXCLUDED.quiet_start,
       quiet_end=EXCLUDED.quiet_end,
       updated_at=EXCLUDED.updated_at`,
    [userId, prefs.tabBadge, prefs.faviconBadge, prefs.inAppToast, prefs.webPush, prefs.sound, prefs.quietStart ?? null, prefs.quietEnd ?? null, now],
  )
  return getPreferences(db, userId)
}

export async function savePushSubscription(db, userId, sub, now = new Date()) {
  await db.query(
    `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth_secret, device_label, created_at, updated_at, is_active, revoked_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$7,true,NULL)
     ON CONFLICT (endpoint) DO UPDATE SET
       user_id=EXCLUDED.user_id,
       p256dh=EXCLUDED.p256dh,
       auth_secret=EXCLUDED.auth_secret,
       device_label=EXCLUDED.device_label,
       updated_at=EXCLUDED.updated_at,
       is_active=true,
       revoked_at=NULL`,
    [randomUUID(), userId, sub.endpoint, sub.p256dh, sub.auth, sub.deviceLabel ?? '', now],
  )
}

export async function revokePushSubscription(db, userId, endpoint, now = new Date()) {
  await db.query(
    'UPDATE push_subscriptions SET is_active=false, revoked_at=$3, updated_at=$3 WHERE user_id=$1 AND endpoint=$2 AND is_active=true',
    [userId, endpoint, now],
  )
}

export async function listPushDevices(db, userId) {
  const { rows } = await db.query(
    `SELECT id, device_label AS "deviceLabel", created_at AS "createdAt", last_success_at AS "lastSuccessAt",
            substr(encode(digest(endpoint, 'sha256'), 'hex'), 1, 12) AS "endpointHash"
     FROM push_subscriptions WHERE user_id=$1 AND is_active=true ORDER BY updated_at DESC`,
    [userId],
  ).catch(async () => {
    // PGlite without pgcrypto digest(): compute hash in JS
    const res = await db.query(
      'SELECT id, endpoint, device_label AS "deviceLabel", created_at AS "createdAt", last_success_at AS "lastSuccessAt" FROM push_subscriptions WHERE user_id=$1 AND is_active=true ORDER BY updated_at DESC',
      [userId],
    )
    return {
      rows: res.rows.map(r => ({
        id: r.id,
        deviceLabel: r.deviceLabel,
        createdAt: r.createdAt,
        lastSuccessAt: r.lastSuccessAt,
        endpointHash: createHash('sha256').update(r.endpoint).digest('hex').slice(0, 12),
      })),
    }
  })
  return rows
}

export async function sendWebPushToUser(db, env, userId, payload, { now = new Date(), ignoreQuietHours = false } = {}) {
  const cfg = vapidConfig(env)
  if (!cfg) return { sent: 0, configured: false }
  const prefs = await getPreferences(db, userId)
  if (!ignoreQuietHours && (!prefs.webPush || isInQuietHours(prefs, now))) {
    return { sent: 0, configured: true, suppressed: true }
  }
  const { rows: subs } = await db.query(
    'SELECT id, endpoint, p256dh, auth_secret FROM push_subscriptions WHERE user_id=$1 AND is_active=true',
    [userId],
  )
  if (!subs.length) return { sent: 0, configured: true }
  const jsonPayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url,
    tag: payload.tag,
  })
  let sent = 0
  for (const sub of subs) {
    try {
      const origin = new URL(sub.endpoint).origin
      const jwt = buildVapidJwt(origin, cfg.subject, cfg.publicKey, cfg.privateKey)
      const body = encryptWebPushPayload(jsonPayload, sub.p256dh, sub.auth_secret)
      const response = await fetch(sub.endpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: `vapid t=${jwt}, k=${cfg.publicKey}`,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: '86400',
        },
        body,
      })
      if (response.status === 404 || response.status === 410) {
        await db.query('UPDATE push_subscriptions SET is_active=false, revoked_at=$2 WHERE id=$1', [sub.id, now])
      } else if (response.ok) {
        sent++
        await db.query('UPDATE push_subscriptions SET last_success_at=$2 WHERE id=$1', [sub.id, now])
      }
    } catch {
      /* non-fatal push delivery failure */
    }
  }
  return { sent, configured: true }
}

export async function sendWebPushToSchoolTeachers(db, env, school, teacherId, payload, now = new Date()) {
  if (!vapidConfig(env)) return
  if (teacherId) {
    await sendWebPushToUser(db, env, teacherId, payload, { now })
    return
  }
  const { rows } = await db.query("SELECT id FROM accounts WHERE school=$1 AND role='teacher' AND active", [school])
  for (const row of rows) {
    await sendWebPushToUser(db, env, row.id, payload, { now })
  }
}
