import { z } from 'zod'
import { cardTitles } from '../src/features/support-toolkit/cards.ts'
import { sendMessage } from './cases.mjs'
import { problem } from './http-error.mjs'
import { createNotification, publishEvent } from './notifications.mjs'

const code=z.string().regex(/^LTV-\d{3,12}$/)
const cardInput=z.object({kind:z.enum(Object.keys(cardTitles)),key:z.uuid()}).strict()
const stress=z.number().int().min(1).max(10)
const answerSchemas = {
  stress:z.object({stress}).strict(),
  assessment_before:z.object({stress:stress.optional(),goal:z.enum(['listen','advice','next_step']).optional()}).strict(),
  assessment_after:z.object({stress:stress.optional(),relief:z.number().int().min(1).max(5).optional(),
    heard:z.boolean().optional(),continueLater:z.boolean().optional()}).strict(),
}
const assessment = kind=>kind.startsWith('assessment_')

export function registerSupportToolkit(app,{db,clock,requireActor,guestFor,limit,validate,features}) {
  function requireToolkit() {
    if (!features.supportToolkit) throw problem(404,'Tính năng này chưa mở.')
  }
  app.post('/api/v1/cases/:id/support-cards',async(r,reply)=>{
    requireToolkit()
    const teacher=await requireActor(r,'teacher')
    limit('toolkit-send:'+teacher.id,40,60000)
    const {kind,key}=validate(cardInput,r.body)
    if ((assessment(kind) && !features.reflectionLab) ||
      (['breathing','grounding','reflection'].includes(kind) && !features.moonlitExercises)) {
      throw problem(409,'Hoạt động này chưa được mở.')
    }
    const caseCode=validate(code,r.params.id)
    await db.transaction(async query=>{
      const {rows:[record]}=await query('SELECT id FROM cases WHERE code=$1 AND school=$2 AND teacher_id=$3 FOR UPDATE',[caseCode,teacher.school,teacher.id])
      if (!record) throw problem(404,'Không tìm thấy hồ sơ được phân công.')
      if (assessment(kind) && (await query('SELECT 1 FROM messages WHERE case_id=$1 AND support_card=$2 AND request_key<>$3',[record.id,kind,key])).rows.length) {
        throw problem(409,'Phiếu đánh giá này đã được gửi.')
      }
      await sendMessage(query,teacher,caseCode,{content:cardTitles[kind],key,source:'studio',supportCard:kind},clock())
    })
    return reply.code(204).send()
  })
  app.put('/api/v1/guest/cases/:id/support-cards/:messageId/response',async(r,reply)=>{
    requireToolkit()
    const student=await guestFor(r,true)
    limit('toolkit-answer:'+student.id,35,60000)
    const caseCode=validate(code,r.params.id)
    const id=validate(z.uuid(),r.params.messageId)
    const now=clock()
    const inserted=await db.transaction(async query=>{
      const {rows:[card]}=await query(`SELECT m.support_card,c.teacher_id,c.school FROM messages m JOIN cases c ON c.id=m.case_id
        WHERE m.id=$1 AND c.code=$2 AND c.owner_id=$3 AND m.sender_role='teacher' FOR UPDATE OF c`,[id,caseCode,student.id])
      if (!card?.support_card || !Object.hasOwn(answerSchemas,card.support_card)) throw problem(404,'Không tìm thấy phiếu.')
      if (assessment(card.support_card) && !features.reflectionLab) throw problem(404,'Tính năng này chưa mở.')
      const answers=validate(answerSchemas[card.support_card],r.body)
      if (!Object.keys(answers).length) throw problem(400,'Bạn có thể bỏ qua nếu không muốn chia sẻ.')
      const result=await query(`INSERT INTO support_card_responses(message_id,account_id,answers,created_at) VALUES ($1,$2,$3,$4)
        ON CONFLICT(message_id) DO NOTHING`,[id,student.id,JSON.stringify(answers),now])
      if (!(result.rowCount??result.affectedRows)) return null
      if (card.teacher_id) await createNotification(query,{recipientId:card.teacher_id,role:'teacher',type:'ASSESSMENT_RECEIVED',
        caseCode,resourceType:'support_card',resourceId:id,title:'Có phản hồi tự nguyện cho một thẻ hỗ trợ',dedupKey:'card-response:'+id,now})
      return card
    })
    if (inserted) publishEvent({kind:'case',userId:student.id,school:inserted.school,teacherId:inserted.teacher_id,caseCode})
    return reply.code(204).send()
  })
  app.get('/api/v1/teacher/reflection-analytics',async r=>{
    if (!features.reflectionLab) throw problem(404,'Tính năng này chưa mở.')
    const teacher=await requireActor(r,'teacher')
    const {rows:[summary]}=await db.query(`WITH pairs AS (
      SELECT c.id,MAX(CASE WHEN m.support_card='assessment_before' THEN (a.answers->>'stress')::integer END) AS before,
        MAX(CASE WHEN m.support_card='assessment_after' THEN (a.answers->>'stress')::integer END) AS after,
        MAX(CASE WHEN m.support_card='assessment_after' THEN (a.answers->>'relief')::integer END) AS relief,
        COUNT(*) FILTER (WHERE a.message_id IS NOT NULL) AS answered,
        COUNT(*) FILTER (WHERE m.support_card IN ('assessment_before','assessment_after')) AS sent
      FROM cases c JOIN messages m ON m.case_id=c.id AND m.support_card IN ('assessment_before','assessment_after')
      LEFT JOIN support_card_responses a ON a.message_id=m.id WHERE c.school=$1 AND c.teacher_id=$2 GROUP BY c.id
      ), relief_sizes AS (
        SELECT relief,COUNT(*)::int AS count FROM pairs WHERE relief IS NOT NULL GROUP BY relief
      ) SELECT COUNT(*)::int AS "caseCount",SUM(sent)::int AS "cardsSent",SUM(answered)::int AS "cardsAnswered",
      COUNT(*) FILTER (WHERE answered>0)::int AS "respondingCases",
      (SELECT CASE WHEN MIN(count)>=5 THEN jsonb_object_agg(relief,count) END FROM relief_sizes) AS "reliefDistribution",
      COUNT(before)::int AS "beforeCount",COUNT(after)::int AS "afterCount",COUNT(after-before)::int AS "pairCount",
      CASE WHEN COUNT(before)>=5 THEN ROUND(AVG(before),2)::float END AS "meanBefore",
      CASE WHEN COUNT(after)>=5 THEN ROUND(AVG(after),2)::float END AS "meanAfter",
      CASE WHEN COUNT(after-before)>=5 THEN ROUND(AVG(after-before),2)::float END AS "meanChange" FROM pairs`,[teacher.school,teacher.id])
    return summary
  })
}
