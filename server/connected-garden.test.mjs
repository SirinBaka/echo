import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { openDatabase } from './db.mjs'
import { provision } from './accounts.mjs'
import { buildApp } from './app.mjs'
import { isInQuietHours } from './push.mjs'

const origin = 'http://localhost:5174'
const password = 'Local-test-only-2026!'

test('Connected Garden 2.0: unread summary, pinning, templates, push & quiet hours', async t => {
  const db = await openDatabase()
  const app = buildApp({ db, origin })
  t.after(async () => { await app.close(); await db.close() })

  await provision(db, { email: 'cg-teacher@example.test', password, role: 'teacher', name: 'Cô Uyên', school: 'local-demo' })
  await provision(db, { email: 'cg-outside@example.test', password, role: 'teacher', name: 'Ngoài trường', school: 'other' })

  const req = (method, url, payload, cookie) =>
    app.inject({ method, url: '/api/v1' + url, headers: { origin, ...(cookie ? { cookie } : {}) }, payload })

  const teacher = (await req('POST', '/session', { email: 'cg-teacher@example.test', password })).headers['set-cookie'].split(';')[0]
  const outside = (await req('POST', '/session', { email: 'cg-outside@example.test', password })).headers['set-cookie'].split(';')[0]
  const student = (await req('POST', '/guest/session')).headers['set-cookie'].split(';')[0]

  // 1. Student submits case -> Teacher unread summary updates accurately
  const created = await req('POST', '/guest/cases', {
    jarId: 'talk',
    values: { message: 'Em cần chia sẻ.', wish: 'Mong muốn được phản hồi', anonymous: 'true', contact: '' },
    key: randomUUID(),
  }, student)
  assert.equal(created.statusCode, 201)
  const code = created.json().id
  assert.equal((await req('POST', `/guest/cases/${code}/post-mood`, { mood: 'Khá tốt' }, student)).statusCode, 409)

  const tSummary1 = (await req('GET', '/unread-summary', undefined, teacher)).json()
  assert.equal(tSummary1.unreadMessages, 1)
  assert.equal(tSummary1.unreadConversations, 1)
  assert.equal(tSummary1.pendingCases, 1)

  // 2. Teacher pins case; outside teacher cannot
  assert.equal((await req('POST', `/cases/${code}/pin`, undefined, teacher)).statusCode, 204)
  assert.equal((await req('POST', `/cases/${code}/pin`, undefined, outside)).statusCode, 404)
  const tList = (await req('GET', '/cases', undefined, teacher)).json().cases
  assert.equal(tList[0].pinned, true)
  assert.equal((await req('DELETE', `/cases/${code}/pin`, undefined, teacher)).statusCode, 204)

  // 3. Teacher accepts and replies -> Student unread summary = 1
  assert.equal((await req('PATCH', `/cases/${code}`, { status: 'accepted' }, teacher)).statusCode, 204)
  assert.equal((await req('POST', `/cases/${code}/messages`, { content: 'Cô đã nhận thư của em.', status: 'responded', key: randomUUID() }, teacher)).statusCode, 204)

  const sSummary1 = (await req('GET', '/guest/unread-summary', undefined, student)).json()
  assert.equal(sSummary1.unreadMessages, 1)
  assert.equal(sSummary1.unreadConversations, 1)

  // Student reads message -> unread drops to 0
  const sDetail = (await req('GET', `/guest/cases/${code}`, undefined, student)).json().item
  assert.equal((await req('POST', `/guest/cases/${code}/read`, { messageId: sDetail.messages[0].id }, student)).statusCode, 204)
  assert.equal((await req('GET', '/guest/unread-summary', undefined, student)).json().unreadMessages, 0)

  // Student records post-counseling mood after teacher reply
  const moodSaved = await req('POST', `/guest/cases/${code}/post-mood`, { mood: 'Khá tốt', note: 'Nhẹ lòng hơn' }, student)
  assert.equal(moodSaved.statusCode, 200)
  assert.equal(moodSaved.json().postMood.mood, 'Khá tốt')
  const detailWithMood = (await req('GET', `/guest/cases/${code}`, undefined, student)).json().item
  assert.equal(detailWithMood.postMood.mood, 'Khá tốt')
  assert.equal(detailWithMood.postMood.note, 'Nhẹ lòng hơn')

  // Student sends 2 replies -> Teacher unreadMessages = 2, unreadConversations = 1
  assert.equal((await req('POST', `/guest/cases/${code}/messages`, { content: 'Tin 1', key: randomUUID() }, student)).statusCode, 204)
  assert.equal((await req('POST', `/guest/cases/${code}/messages`, { content: 'Tin 2', key: randomUUID() }, student)).statusCode, 204)
  const tSummary2 = (await req('GET', '/unread-summary', undefined, teacher)).json()
  assert.equal(tSummary2.unreadMessages, 2)
  assert.equal(tSummary2.unreadConversations, 1)

  // Teacher marks latest student message read -> unread drops to 0
  const tDetail = (await req('GET', `/cases/${code}`, undefined, teacher)).json().item
  const lastStudentMsg = tDetail.messages.filter(m => m.senderRole === 'student').at(-1)
  assert.equal((await req('POST', `/cases/${code}/read`, { messageId: lastStudentMsg.id }, teacher)).statusCode, 204)
  assert.equal((await req('GET', '/unread-summary', undefined, teacher)).json().unreadMessages, 0)

  // 4. Reply templates CRUD
  const tpl = await req('POST', '/teacher/templates', { title: 'Mẫu 1', body: 'Nội dung mẫu 1' }, teacher)
  assert.equal(tpl.statusCode, 201)
  const tplId = tpl.json().id
  assert.equal((await req('GET', '/teacher/templates', undefined, teacher)).json().templates.length, 1)
  assert.equal((await req('PATCH', `/teacher/templates/${tplId}`, { title: 'Mẫu 1B', body: 'Sửa nội dung' }, teacher)).statusCode, 204)
  assert.equal((await req('DELETE', `/teacher/templates/${tplId}`, undefined, teacher)).statusCode, 204)

  // 5. Notification preferences & quiet hours
  const savedPrefs = await req('PUT', '/notification-preferences', {
    tabBadge: true,
    faviconBadge: true,
    inAppToast: false,
    webPush: true,
    sound: true,
    quietStart: '22:00',
    quietEnd: '06:00',
  }, teacher)
  assert.equal(savedPrefs.statusCode, 200)
  assert.equal(savedPrefs.json().sound, true)
  assert.equal(isInQuietHours({ quietStart: '22:00', quietEnd: '06:00' }, new Date('2026-04-01T16:30:00Z')), true) // 23:30 VN
  assert.equal(isInQuietHours({ quietStart: '22:00', quietEnd: '06:00' }, new Date('2026-04-01T05:00:00Z')), false) // 12:00 VN

  // 6. Push subscription registration & revocation
  assert.equal((await req('GET', '/push/config')).json().configured, false)
  const subEndpoint = 'https://push.example.invalid/sub/' + randomUUID()
  assert.equal((await req('POST', '/push/subscribe', {
    endpoint: subEndpoint,
    p256dh: 'BOr7qN3s8l7zF5x9M2p4Q6r8T0v2X4z6A8c0E2g4I6k8M0o2Q4s6U8w0Y2a4C6e8G0i2K4m6O8q0S2u4W6y8',
    auth: 'a1b2c3d4e5f6g7h8i9j0k1',
    deviceLabel: 'Chrome Windows',
  }, teacher)).statusCode, 204)
  assert.equal((await req('GET', '/push/devices', undefined, teacher)).json().devices.length, 1)
  assert.equal((await req('POST', '/push/unsubscribe', { endpoint: subEndpoint }, teacher)).statusCode, 204)
  assert.equal((await req('GET', '/push/devices', undefined, teacher)).json().devices.length, 0)
})
