import { readFile, readdir } from 'node:fs/promises'
import pg from 'pg'
import { PGlite } from '@electric-sql/pglite'

export async function openDatabase({ url, localPath } = {}) {
  const engine = url ? new pg.Pool({ connectionString: url }) : new PGlite(localPath)
  const query = (sql, params = []) => engine.query(sql, params)
  const transaction = url ? async work => {
    const client = await engine.connect()
    try {
      await client.query('BEGIN')
      const result = await work((sql, params) => client.query(sql, params), sql => client.query(sql))
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  } : work => engine.transaction(tx => work((sql, params = []) => tx.query(sql, params), sql => tx.exec(sql)))
  const dir = new URL('./migrations/', import.meta.url)
  const versions = [['001-baseline.sql', new URL('./schema.sql', import.meta.url)],
    ...(await readdir(dir)).filter(name => /^\d{3}-.*\.sql$/.test(name)).sort().map(name => [name,new URL(name,dir)])]
  try {
    await transaction(async (q,exec) => {
      if (url) await q('SELECT pg_advisory_xact_lock(78249217)')
      await exec('CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT NOW())')
      const {rows}=await q('SELECT version FROM schema_migrations')
      const applied=new Set(rows.map(row=>row.version))
      for (const [name,path] of versions) {
        if (applied.has(name)) continue
        await exec(await readFile(path,'utf8'))
        await q('INSERT INTO schema_migrations(version) VALUES ($1)',[name])
      }
    })
  } catch (error) {
    await (url ? engine.end() : engine.close())
    throw error
  }
  return { query, transaction, close: () => url ? engine.end() : engine.close() }
}
