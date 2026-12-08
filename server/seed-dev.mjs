import { openDatabase } from './db.mjs'
import { provision } from './accounts.mjs'
if (process.env.NODE_ENV==='production' || process.env.DATABASE_URL) throw new Error('Fictional accounts are only for a local development database.')
const db=await openDatabase({localPath:process.env.LOCAL_DB_PATH??'.echorical-db'})
try {
  for (const [email,role,name,officeEmail] of [
    ['student@example.test','student','Học sinh thử nghiệm'],
    ['teacher@example.test','teacher','Giáo viên thử nghiệm','teacher@example.test'],
    ['admin@example.test','admin','Quản trị thử nghiệm'],
    ['editor@example.test','editor','Biên tập thử nghiệm'], 
  ]) {
    const exists=(await db.query('SELECT 1 FROM accounts WHERE email=$1',[email])).rows.length
    if (!exists) await provision(db,{email,role,name,school:process.env.GUEST_SCHOOL??'local-demo',officeEmail,password:'Echorical-local-2026!'})
  }
  console.log('Local fictional accounts ready.')
} finally {await db.close()}

