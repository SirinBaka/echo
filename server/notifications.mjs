import { randomUUID } from 'node:crypto'

const listeners = new Set()

export function subscribeEvents(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function publishEvent(event) {
  for (const listener of listeners) {
    try { listener(event) } catch { /* ignore closed stream */ }
  }
}

export async function createNotification(query, {
  recipientId,
  role,
  type,
  caseCode = null,
  appointmentId = null,
  resourceType = null,
  resourceId = null,
  background = false,
  title,
  dedupKey = null,
  now = new Date(),
}) {
  const id = randomUUID()
  const { rowCount, affectedRows } = await query(
    `INSERT INTO notifications (id, recipient_user_id, recipient_role, notification_type, related_case_code, related_appointment_id,
       title, created_at, deduplication_key, related_resource_type, related_resource_id,push_delivery_state)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (deduplication_key) DO NOTHING`,
    [id, recipientId, role, type, caseCode, appointmentId, title, now, dedupKey,resourceType,resourceId,background?'pending':null],
  )
  if ((rowCount ?? affectedRows) > 0) {
    publishEvent({ kind: 'notification', id, userId: recipientId, role, type, caseCode, appointmentId })
  }
}

export async function notifySchoolTeachers(query, school, teacherId, payload) {
  if (teacherId) {
    await createNotification(query, {
      ...payload,
      recipientId: teacherId,
      role: 'teacher',
      dedupKey: payload.dedupKey ? `${payload.dedupKey}:${teacherId}` : null,
    })
    return
  }
  const { rows } = await query(
    "SELECT id FROM accounts WHERE school=$1 AND role='teacher' AND active",
    [school],
  )
  for (const row of rows) {
    await createNotification(query, {
      ...payload,
      recipientId: row.id,
      role: 'teacher',
      dedupKey: payload.dedupKey ? `${payload.dedupKey}:${row.id}` : null,
    })
  }
}

export async function listNotifications(db, actor, { unreadOnly = false, limit = 30 } = {}) {
  if (!actor) return { notifications: [], unreadCount: 0 }
  const where = unreadOnly ? 'AND read_at IS NULL' : ''
  const [list, count] = await Promise.all([
    db.query(
      `SELECT id, notification_type AS type, related_case_code AS "caseCode", related_appointment_id AS "appointmentId",
              COALESCE(related_resource_type,CASE WHEN related_appointment_id IS NOT NULL THEN 'appointment' WHEN related_case_code IS NOT NULL THEN 'case' END) AS "resourceType",
              COALESCE(related_resource_id,related_appointment_id::text,related_case_code) AS "resourceId",
              title, created_at AS "createdAt", read_at AS "readAt"
       FROM notifications
       WHERE recipient_user_id=$1 ${where}
       ORDER BY created_at DESC
       LIMIT $2`,
      [actor.id, limit],
    ),
    db.query(
      'SELECT COUNT(*)::integer AS count FROM notifications WHERE recipient_user_id=$1 AND read_at IS NULL',
      [actor.id],
    ),
  ])
  return {
    notifications: list.rows,
    unreadCount: count.rows[0]?.count ?? 0,
  }
}

export async function markNotificationRead(db, actor, id, now = new Date()) {
  const { rowCount, affectedRows } = await db.query(
    'UPDATE notifications SET read_at=$3 WHERE id=$1 AND recipient_user_id=$2 AND read_at IS NULL',
    [id, actor.id, now],
  )
  return (rowCount ?? affectedRows) > 0
}

export async function markAllNotificationsRead(db, actor, now = new Date()) {
  await db.query(
    'UPDATE notifications SET read_at=$2 WHERE recipient_user_id=$1 AND read_at IS NULL',
    [actor.id, now],
  )
}
