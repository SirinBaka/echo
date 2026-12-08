import { randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { digest } from './accounts.mjs'
import { guestSessionHash, issueGuestSession } from './guest.mjs'
import { problem } from './http-error.mjs'
import { publishEvent } from './notifications.mjs'

const noticeVersion = 'echo-privacy-v1'
const caseCode = z.string().regex(/^LTV-\d{3,12}$/)
const keyForm = z.object({key:z.string().trim().regex(/^ECHO-[A-Za-z0-9_-]{43}$/)}).strict()
const grade = z.enum(['6','7','8','9','10','11','12']).optional()
const className = z.string().trim().min(1).max(30).optional()
const confirmation = z.object({confirmed:z.literal(true),noticeVersion:z.literal(noticeVersion)})
const sharing = z.discriminatedUnion('level',[
  confirmation.extend({level:z.literal(1),fields:z.object({grade}).strict()}).strict(),
  confirmation.extend({level:z.literal(2),fields:z.object({grade,className}).strict()}).strict(),
  confirmation.extend({level:z.literal(3),fields:z.object({
    grade,className,preferredName:z.string().trim().min(1).max(80).optional(),
    fullName:z.string().trim().min(1).max(100).optional(),
    contact:z.string().trim().min(1).max(160).optional(),
  }).strict()}).strict(),
])
const newKey = () => 'ECHO-'+randomBytes(32).toString('base64url')
export function validateDisclosure(validate,body) {
  const {level,fields}=validate(sharing,body)
  if (level===2 && !fields.grade && !fields.className) throw problem(400,'Hãy nhập ít nhất một thông tin lớp.')
  if (level===3 && !fields.preferredName && !fields.fullName && !fields.contact) {
    throw problem(400,'Hãy nhập ít nhất một tên hoặc thông tin liên hệ muốn chia sẻ.')
  }
  return {level,fields}
}

export async function storeDisclosure(query,caseId,{level,fields},now) {
  const {rows:[prior]}=await query('SELECT level FROM case_privacy WHERE case_id=$1',[caseId])
  await query(`INSERT INTO case_privacy(case_id,level,disclosure,confirmed_at,notice_version) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT(case_id) DO UPDATE SET level=EXCLUDED.level,disclosure=EXCLUDED.disclosure,
    confirmed_at=EXCLUDED.confirmed_at,notice_version=EXCLUDED.notice_version`,[caseId,level,JSON.stringify(fields),now,noticeVersion])
  await query(`INSERT INTO identity_disclosure_history(id,case_id,previous_level,level,field_names,confirmed_at,notice_version)
    VALUES ($1,$2,$3,$4,$5,$6,$7)`,[randomUUID(),caseId,prior?.level??null,level,Object.keys(fields),now,noticeVersion])
  return {level,fields,confirmedAt:now,noticeVersion}
}

async function saveKey(query,id,key,now) {
  await query(`INSERT INTO recovery_credentials(account_id,key_hash,issued_at) VALUES ($1,$2,$3)
    ON CONFLICT(account_id) DO UPDATE SET key_hash=EXCLUDED.key_hash,issued_at=EXCLUDED.issued_at`,[id,digest(key),now])
}

export function registerIdentity(app,{db,clock,secure,guestFor,limit,validate,features}) {
  function requireFlag(flag) {
    if (!features[flag]) throw problem(404,'Tính năng này chưa mở.')
  }
  app.post('/api/v1/guest/recovery/key',async r=>{
    requireFlag('echoIdentity')
    const actor=await guestFor(r)
    limit('recovery-key:'+actor.id,5,3600000)
    const now=clock()
    return db.transaction(async query=>{
      await query('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[actor.id])
      const {rows:[session]}=await query('SELECT 1 FROM sessions WHERE token_hash=$1 AND account_id=$2 AND expires_at>$3',
        [guestSessionHash(r),actor.id,now])
      if (!session) throw problem(401,'Phiên khách đã hết hạn.')
      const key=newKey()
      await saveKey(query,actor.id,key,now)
      return {key}
    })
  })
  app.post('/api/v1/guest/recovery',async(r,reply)=>{
    requireFlag('echoIdentity')
    limit('recovery-attempt:'+r.ip,10,15*60000)
    const {key}=validate(keyForm,r.body)
    const hash=digest(key)
    const now=clock()
    const result=await db.transaction(async query=>{
      const {rows:[account]}=await query(`SELECT a.id FROM accounts a JOIN recovery_credentials c ON c.account_id=a.id
        WHERE c.key_hash=$1 AND a.active AND a.role='student' AND a.password_hash='' FOR UPDATE OF a`,[hash])
      if (!account || !(await query('SELECT 1 FROM recovery_credentials WHERE account_id=$1 AND key_hash=$2',[account.id,hash])).rows.length) {
        throw problem(401,'Mã khôi phục không hợp lệ hoặc đã được thay thế.')
      }
      const replacement=newKey()
      await saveKey(query,account.id,replacement,now)
      await query('DELETE FROM sessions WHERE account_id=$1',[account.id])
      await query('UPDATE push_subscriptions SET is_active=false,revoked_at=$2,updated_at=$2 WHERE user_id=$1 AND is_active',[account.id,now])
      return {key:replacement,cookie:await issueGuestSession(query,account.id,now,secure)}
    })
    return reply.header('Set-Cookie',result.cookie).send({key:result.key})
  })

  app.put('/api/v1/guest/cases/:id/privacy',async r=>{
    requireFlag('privacyLevels')
    const actor=await guestFor(r)
    limit('privacy-write:'+actor.id,25,3600000)
    const code=validate(caseCode,r.params.id)
    const input=validateDisclosure(validate,r.body)
    const result=await db.transaction(async query=>{
      const {rows:[item]}=await query('SELECT id,school,teacher_id FROM cases WHERE code=$1 AND owner_id=$2 FOR UPDATE',[code,actor.id])
      if (!item) throw problem(404,'Không tìm thấy hồ sơ.')
      const data=await storeDisclosure(query,item.id,input,clock())
      return {data,school:item.school,teacherId:item.teacher_id}
    })
    if (result.teacherId) publishEvent({kind:'case',userId:actor.id,school:result.school,teacherId:result.teacherId,caseCode:code})
    return result.data
  })
}

export async function caseDisclosure(db,id) {
  const {rows:[row]}=await db.query('SELECT level,disclosure,confirmed_at,notice_version FROM case_privacy WHERE case_id=$1',[id])
  return row && {level:row.level,fields:row.disclosure,confirmedAt:row.confirmed_at,noticeVersion:row.notice_version}
}
