import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createClient } from '@libsql/client/web'
import { z } from 'zod'
import { subjectId } from './schemas.js'

const id = z.uuid()
const code = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const material = z.object({
  id, subject: subjectId, name: z.string().min(1).max(300),
  title: z.string().min(1).max(100), topics: z.array(z.string().min(1).max(100)).min(1).max(8),
  ext: z.enum(['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'pptx', 'txt']),
  review: z.boolean(), reason: z.string().max(220), warning: z.string().max(220).optional(),
  date: z.number().int().nonnegative(), size: z.number().int().nonnegative().max(30 * 1024 * 1024),
  text: z.string().min(1).max(500000)
})
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), accessCode: z.string().trim().max(256).optional() }),
  z.object({ action: z.literal('list'), code, after: id.optional() }),
  z.object({ action: z.literal('read'), code, id }),
  z.object({ action: z.literal('add'), code, material }),
  z.object({ action: z.literal('move'), code, id, subject: subjectId }),
  z.object({ action: z.literal('delete'), code, id })
])
const digest = value => createHash('sha256').update(value).digest()
const schema = [
  'CREATE TABLE IF NOT EXISTS studiolab_libraries (owner TEXT PRIMARY KEY)',
  'CREATE TABLE IF NOT EXISTS studiolab_materials (owner TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL, extracted_text TEXT NOT NULL, PRIMARY KEY (owner, id))'
]

let client
function getClient(env) {
  if (!client) {
    const url = new URL(env.TURSO_DATABASE_URL)
    // HTTPS keeps functions stateless and avoids opening persistent sockets.
    const endpoint = url.href.replace(/^libsql:/, 'https:')
    client = createClient({ url: endpoint, authToken: env.TURSO_AUTH_TOKEN, timeout: 15000 })
  }
  return client
}

export async function runLibrary(body, env = process.env, database) {
  if (body?.action === 'status') return [200, { enabled: Boolean(env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) }]
  const parsed = input.safeParse(body)
  if (!parsed.success) return [400, { error: 'Dati della libreria non validi.' }]
  if (!database && !(env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN)) return [503, { error: 'Il gestore deve configurare Turso.' }]
  const data = parsed.data
  try {
    if (data.action === 'create') {
      const expected = env.CLASS_ACCESS_CODE?.trim()
      if (!expected) return [503, { error: 'Il gestore deve configurare il codice classe prima di creare librerie.' }]
      if (!data.accessCode || !timingSafeEqual(digest(expected), digest(data.accessCode))) {
        return [401, { error: 'Inserisci il codice classe nelle Impostazioni.' }]
      }
      const db = database || getClient(env)
      await db.batch(schema, 'write')
      const secret = randomBytes(32).toString('base64url')
      await db.execute({ sql: 'INSERT INTO studiolab_libraries (owner) VALUES (?)', args: [digest(secret).toString('hex')] })
      return [200, { code: secret }]
    }
    const db = database || getClient(env)
    const owner = digest(data.code).toString('hex')
    const execute = (sql, ...args) => db.execute({ sql, args })
    const account = await execute('SELECT 1 FROM studiolab_libraries WHERE owner = ?', owner)
    if (!account.rows.length) return [401, { error: 'Codice personale non valido.' }]
    switch (data.action) {
      case 'list': {
        const { rows } = await execute(
          'SELECT id, metadata FROM studiolab_materials WHERE owner = ? AND id > ? ORDER BY id LIMIT 101',
          owner, data.after || ''
        )
        const page = rows.slice(0, 100)
        return [200, { materials: page.map(row => JSON.parse(row.metadata)), next: rows.length > 100 ? page.at(-1).id : null }]
      }
      case 'read': {
        const { rows } = await execute('SELECT extracted_text FROM studiolab_materials WHERE owner = ? AND id = ?', owner, data.id)
        return rows.length ? [200, { text: rows[0].extracted_text }] : [404, { error: 'Materiale non trovato. Aggiorna la libreria.' }]
      }
      case 'add': {
        const { text, ...metadata } = data.material
        await execute(
          'INSERT INTO studiolab_materials (owner, id, metadata, extracted_text) VALUES (?, ?, ?, ?) ON CONFLICT(owner, id) DO NOTHING',
          owner, metadata.id, JSON.stringify(metadata), text
        )
        return [200, { saved: true }]
      }
      case 'move': {
        const result = await execute(
          "UPDATE studiolab_materials SET metadata = json_set(metadata, '$.subject', ?, '$.review', json('false'), '$.reason', '') WHERE owner = ? AND id = ?",
          data.subject, owner, data.id
        )
        return result.rowsAffected ? [200, { saved: true }] : [404, { error: 'Materiale non trovato. Aggiorna la libreria.' }]
      }
      case 'delete':
        await execute('DELETE FROM studiolab_materials WHERE owner = ? AND id = ?', owner, data.id)
        return [200, { saved: true }]
    }
  } catch {
    return [502, { error: 'Turso non è raggiungibile o la configurazione del database non è valida.' }]
  }
}
