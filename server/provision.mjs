import { z } from 'zod'
import { provision } from './accounts.mjs'
import { openDatabase } from './db.mjs'
const env=process.env
const fields=z.object({email:z.email(),password:z.string().min(12).max(192),role:z.enum(['student','teacher','admin','editor']),
  name:z.string().trim().min(1).max(100),school:z.string().trim().min(1).max(120),officeEmail:z.email().optional()})
const result=fields.safeParse({email:env.ACCOUNT_EMAIL?.trim(),password:env.ACCOUNT_PASSWORD,role:env.ACCOUNT_ROLE,
  name:env.ACCOUNT_NAME,school:env.ACCOUNT_SCHOOL,officeEmail:env.ACCOUNT_OFFICE_EMAIL||undefined})
if (!result.success) {
  const invalid=result.error.issues.map(issue=>'ACCOUNT_'+String(issue.path[0]).replace('officeEmail','office_email').toUpperCase())
  console.error('Biến thiếu hoặc không hợp lệ: '+invalid.join(', ')+'. Xem cấu hình mẫu trong .env.example.')
  process.exitCode=1
} else if (result.data.officeEmail && result.data.role!=='teacher') {
  console.error('ACCOUNT_OFFICE_EMAIL dành cho tài khoản giáo viên.')
  process.exitCode=1
} else {
  let db
  try {
    db=await openDatabase({url:env.DATABASE_URL||undefined,localPath:env.LOCAL_DB_PATH??'.echorical-db'})
    await provision(db,result.data)
    console.log('Đã tạo tài khoản vai trò',result.data.role)
  } catch (error) {
    console.error(error?.code==='23505'?'Email đăng nhập hoặc email công vụ đã được sử dụng.':'Không thể tạo tài khoản. Kiểm tra kết nối cơ sở dữ liệu và cấu hình.')
    process.exitCode=1
  } finally {
    await db?.close()
  }
}

