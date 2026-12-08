import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { problem } from './http-error.mjs'

const info=z.object({
  title:z.string().trim().min(1).max(100),description:z.string().trim().min(1).max(800),
  category:z.enum(['calm','listening','school']),
  url:z.url({protocol:/^https$/}).max(500).refine(value=>{const url=new URL(value);return !url.username&&!url.password}),
}).strict()
const publishing=z.object({approved:z.literal(true),publish:z.boolean(),updatedAt:z.iso.datetime()}).strict()
export function registerSupportResources(app,{db,clock,guestSchool,requireActor,limit,validate,features}) {
  function requireEnabled() {
    if (!features.moonlitSupport) throw problem(404,'Tính năng này chưa mở.')
  }
  async function teacherFor(r) {
    requireEnabled()
    return requireActor(r,'teacher')
  }
  app.get('/api/v1/support-resources',async()=>{
    requireEnabled()
    const {rows}=await db.query(`SELECT id,title,description,category,url FROM support_resources
      WHERE school=$1 AND published_at IS NOT NULL ORDER BY published_at DESC LIMIT 80`,[guestSchool])
    return {resources:rows}
  })
  app.get('/api/v1/teacher/support-resources',async r=>{
    const teacher=await teacherFor(r)
    const {rows}=await db.query(`SELECT id,title,description,category,url,published_at AS "publishedAt",updated_at AS "updatedAt" FROM support_resources
      WHERE school=$1 AND author_id=$2 ORDER BY updated_at DESC LIMIT 100`,[teacher.school,teacher.id])
    return {resources:rows}
  })
  app.post('/api/v1/teacher/support-resources',async(r,reply)=>{
    const teacher=await teacherFor(r)
    limit('resources-write:'+teacher.id,45,60000)
    const {title,description,category,url}=validate(info,r.body)
    await db.query(`INSERT INTO support_resources(id,school,author_id,title,description,category,url,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[randomUUID(),teacher.school,teacher.id,title,description,category,url,clock()])
    return reply.code(204).send()
  })
  app.put('/api/v1/teacher/support-resources/:id',async(r,reply)=>{
    const teacher=await teacherFor(r)
    limit('resources-write:'+teacher.id,45,60000)
    const id=validate(z.uuid(),r.params.id)
    const {title,description,category,url}=validate(info,r.body)
    const {rows}=await db.query(`UPDATE support_resources SET title=$4,description=$5,category=$6,url=$7,updated_at=$8,published_at=NULL
      WHERE id=$1 AND school=$2 AND author_id=$3 RETURNING id`,[id,teacher.school,teacher.id,title,description,category,url,clock()])
    if (!rows.length) throw problem(404,'Không tìm thấy tài nguyên.')
    return reply.code(204).send()
  })
  app.patch('/api/v1/teacher/support-resources/:id',async(r,reply)=>{
    const teacher=await teacherFor(r)
    limit('resources-write:'+teacher.id,45,60000)
    const id=validate(z.uuid(),r.params.id)
    const {publish,updatedAt}=validate(publishing,r.body)
    const now=clock()
    const {rows}=await db.query(`UPDATE support_resources SET published_at=$4,updated_at=$5
      WHERE id=$1 AND school=$2 AND author_id=$3 AND updated_at=$6 RETURNING id`,[id,teacher.school,teacher.id,publish?now:null,now,updatedAt])
    if (!rows.length) {
      const existing=await db.query('SELECT 1 FROM support_resources WHERE id=$1 AND school=$2 AND author_id=$3',[id,teacher.school,teacher.id])
      if (existing.rows.length) throw problem(409,'Tài nguyên đã thay đổi. Hãy xem lại trước khi công bố.')
      throw problem(404,'Không tìm thấy tài nguyên.')
    }
    return reply.code(204).send()
  })
}
