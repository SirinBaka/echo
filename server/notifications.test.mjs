import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { openDatabase } from './db.mjs'
import { provision } from './accounts.mjs'
import { buildApp } from './app.mjs'

const origin = 'http://localhost:5174'
const password = 'Local-test-only-2026!'

test('notifications, state transition matrix, and teacher analytics', async t => {
  const db = await openDatabase()
  const app = buildApp({ db, origin })
  t.after(async () => { await app.close(); await db.close() })

  await provision(db, { email: 'teacher@example.test', password, role: 'teacher', name: 'Teacher', school: 'school-a' })
  await provision(db, { email: 'other-teacher@example.test', password, role: 'teacher', name: 'Other', school: 'school-b' })

  const req = (method, url, payload, cookie) =>
    app.inject({ method, url: '/api/v1' + url, headers: { origin, ...(cookie ? { cookie } : {}) }, payload })

  const loginRes = await req('POST', '/session', { email: 'teacher@example.test', password })
  assert.equal(loginRes.statusCode, 200)
  const teacher = loginRes.headers['set-cookie'].split(';')[0]

  const otherRes = await req('POST', '/session', { email: 'other-teacher@example.test', password })
  const otherTeacher = otherRes.headers['set-cookie'].split(';')[0]

  const guestRes = await req('POST', '/guest/session')
  const student = guestRes.headers['set-cookie'].split(';')[0]

  // Align guest school for this test via env-less default 'local-demo' -> update teacher school to 'local-demo'
  await db.query("UPDATE accounts SET school='local-demo' WHERE email='teacher@example.test'")

  const created = await req('POST', '/guest/cases', {
    jarId: 'talk',
    values: { message: 'Em cảm thấy áp lực.', wish: 'Mong muốn được phản hồi', anonymous: 'true', contact: '' },
    key: randomUUID(),
  }, student)
  assert.equal(created.statusCode, 201)
  const code = created.json().id

  // Teacher receives notification
  const tNotifs = await req('GET', '/notifications', undefined, teacher)
  assert.equal(tNotifs.statusCode, 200)
  assert.equal(tNotifs.json().unreadCount, 1)
  assert.ok(tNotifs.json().notifications[0].title.includes(code))
  assert.equal((await req('GET', '/notifications', undefined, otherTeacher)).json().unreadCount, 0)

  // Invalid transition: pending -> responded must fail with 409
  const badTransition = await req('PATCH', `/cases/${code}`, { status: 'responded' }, teacher)
  assert.equal(badTransition.statusCode, 409)

  // Valid transition: pending -> accepted
  assert.equal((await req('PATCH', `/cases/${code}`, { status: 'accepted' }, teacher)).statusCode, 204)

  // Student receives CASE_ACCEPTED notification
  const sNotifs = await req('GET', '/guest/notifications', undefined, student)
  assert.equal(sNotifs.statusCode, 200)
  assert.equal(sNotifs.json().unreadCount, 1)

  // Teacher replies and updates status accepted -> responded
  assert.equal((await req('POST', `/cases/${code}/messages`, { content: 'Cô đã đọc chia sẻ của em.', status: 'responded', key: randomUUID() }, teacher)).statusCode, 204)
  assert.equal((await req('GET', '/guest/notifications', undefined, student)).json().unreadCount, 2)

  // Mark one notification read and then read-all
  const firstId = sNotifs.json().notifications[0].id
  assert.equal((await req('PATCH', `/guest/notifications/${firstId}/read`, undefined, student)).statusCode, 204)
  assert.equal((await req('GET', '/guest/notifications', undefined, student)).json().unreadCount, 1)
  assert.equal((await req('POST', '/guest/notifications/read-all', undefined, student)).statusCode, 204)
  assert.equal((await req('GET', '/guest/notifications', undefined, student)).json().unreadCount, 0)

  // Teacher analytics
  const analytics = await req('GET', '/teacher/analytics', undefined, teacher)
  assert.equal(analytics.statusCode, 200)
  assert.equal(analytics.json().totalCases, 1)
  assert.equal(analytics.json().repliedCases, 1)
  assert.equal((await req('GET', '/teacher/analytics', undefined, student)).statusCode, 401)
})
