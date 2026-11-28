import { classAccessError } from './access.js'
import { chunkSize, maxFileSize } from '../src/shared-files.js'
import { createClient } from '@libsql/client/web'
import { z } from 'zod'
import { accessCode, subjectId } from './schemas.js'

const id = z.uuid()
const owner = 'studiolab:classe'
const part = z.number().int().min(0).max(Math.ceil(maxFileSize / chunkSize) - 1)
const material = z.object({
  id, subject: subjectId, name: z.string().min(1).max(300),
  title: z.string().min(1).max(100), topics: z.array(z.string().min(1).max(100)).min(1).max(8),
  ext: z.enum(['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'pptx', 'txt']),
  review: z.boolean(), reason: z.string().max(220), warning: z.string().max(220).optional(),
  date: z.number().int().nonnegative(), size: z.number().int().positive().max(maxFileSize),
  text: z.string().min(1).max(500000)
})
const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list'), code: accessCode, after: id.optional() }),
  z.object({ action: z.literal('read'), code: accessCode, id }),
  z.object({ action: z.literal('uploadChunk'), code: accessCode, id, part, payload: z.base64().min(4).max(chunkSize / 3 * 4) }),
  z.object({ action: z.literal('downloadChunk'), code: accessCode, id, part }),
  z.object({ action: z.literal('add'), code: accessCode, material }),
  z.object({ action: z.literal('move'), code: accessCode, id, subject: subjectId }),
  z.object({ action: z.literal('delete'), code: accessCode, id })
])
const schema = [
  "CREATE TABLE IF NOT EXISTS studiolab_materials (owner TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL, extracted_text TEXT NOT NULL, PRIMARY KEY (owner, id))",
  "CREATE TABLE IF NOT EXISTS studiolab_shared_chunks (id TEXT NOT NULL, part INTEGER NOT NULL, payload TEXT NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY (id, part))"
]

let client
let initialization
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
  const parsed = input.safeParse(body)
  if (!parsed.success) return [400, { error: 'Dati della libreria non validi.' }]
  const data = parsed.data
  const denied = classAccessError(data.code, env)
  if (denied) return denied
  if (!database && !(env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN)) {
    return [503, { error: 'Il gestore deve configurare il database della classe.' }]
  }
  try {
    const db = database || getClient(env)
    if (database) await db.batch(schema, 'write')
    else {
      initialization ??= db.batch(schema, 'write').catch(error => {
        initialization = undefined
        throw error
      })
      await initialization
    }
    const execute = (sql, ...args) => db.execute({ sql, args })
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
      case 'uploadChunk': {
        const bytes = Buffer.from(data.payload, 'base64').length
        if (!bytes || bytes > chunkSize) return [400, { error: 'Dimensione della parte non valida.' }]
        await execute(
          'INSERT INTO studiolab_shared_chunks (id, part, payload, bytes) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM studiolab_materials WHERE owner = ? AND id = ?) ON CONFLICT(id, part) DO UPDATE SET payload = excluded.payload, bytes = excluded.bytes',
          data.id, data.part, data.payload, bytes, owner, data.id
        )
        return [200, { saved: true }]
      }
      case 'downloadChunk': {
        const { rows } = await execute(
          'SELECT c.payload FROM studiolab_shared_chunks c JOIN studiolab_materials m ON m.id = c.id WHERE m.owner = ? AND c.id = ? AND c.part = ?',
          owner, data.id, data.part
        )
        return rows.length ? [200, { payload: rows[0].payload }] : [404, { error: 'File originale non trovato.' }]
      }
      case 'add': {
        const { text, ...metadata } = data.material
        const parts = Math.ceil(metadata.size / chunkSize)
        const last = metadata.size - (parts - 1) * chunkSize
        const result = await execute(
          `INSERT INTO studiolab_materials (owner, id, metadata, extracted_text)
            SELECT ?, ?, ?, ? FROM studiolab_shared_chunks WHERE id = ?
            GROUP BY id HAVING COUNT(*) = ? AND MIN(part) = 0 AND MAX(part) = ?
              AND SUM(CASE WHEN bytes = CASE WHEN part = ? THEN ? ELSE ? END THEN 1 ELSE 0 END) = COUNT(*)
            ON CONFLICT(owner, id) DO NOTHING`,
          owner, metadata.id, JSON.stringify(metadata), text, metadata.id, parts, parts - 1, parts - 1, last, chunkSize
        )
        if (result.rowsAffected) return [200, { saved: true }]
        const previous = await execute('SELECT 1 FROM studiolab_materials WHERE owner = ? AND id = ?', owner, metadata.id)
        return previous.rows.length ? [200, { saved: true }] : [409, { error: 'Caricamento del file incompleto. Riprova.' }]
      }
      case 'move': {
        const result = await execute(
          "UPDATE studiolab_materials SET metadata = json_set(metadata, '$.subject', ?, '$.review', json('false'), '$.reason', '') WHERE owner = ? AND id = ?",
          data.subject, owner, data.id
        )
        return result.rowsAffected ? [200, { saved: true }] : [404, { error: 'Materiale non trovato. Aggiorna la libreria.' }]
      }
      case 'delete':
        await db.batch([
          { sql: 'DELETE FROM studiolab_materials WHERE owner = ? AND id = ?', args: [owner, data.id] },
          { sql: 'DELETE FROM studiolab_shared_chunks WHERE id = ?', args: [data.id] }
        ], 'write')
        return [200, { saved: true }]
    }
  } catch {
    return [502, { error: 'Turso non è raggiungibile o la configurazione del database non è valida.' }]
  }
}
