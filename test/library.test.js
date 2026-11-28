import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { createClient } from '@libsql/client'
import { runLibrary } from '../server/library.js'

test('libreria condivisa protetta e originale scaricabile da ogni dispositivo', async () => {
  const db = createClient({ url: 'file::memory:' })
  const env = { CLASS_ACCESS_CODE: 'classe-test' }
  const using = (action, values = {}) => runLibrary({ action, code: env.CLASS_ACCESS_CODE, ...values }, env, db)
  try {
    assert.equal((await using('list', { code: 'errato' }))[0], 401)
    assert.deepEqual(await using('list'), [200, { materials: [], next: null }])
    const id = randomUUID()
    const text = 'Indirizzamento IP'
    const payload = Buffer.from(text).toString('base64')
    const material = {
      id, name: 'Appunti.txt', title: 'Reti', subject: 'informatica', topics: ['Indirizzi IP'],
      date: 1, ext: 'txt', size: Buffer.byteLength(text), text, review: true, reason: 'Materiale misto'
    }
    assert.equal((await using('add', { material }))[0], 409)
    assert.equal((await using('uploadChunk', { id, part: 0, payload }))[0], 200)
    assert.equal((await using('downloadChunk', { id, part: 0 }))[0], 404)
    assert.equal((await using('add', { material }))[0], 200)
    assert.equal((await using('add', { material }))[0], 200)
    assert.equal((await using('move', { id, subject: 'fisica' }))[0], 200)
    const [, listing] = await using('list')
    assert.equal(listing.materials.length, 1)
    assert.equal(listing.materials[0].subject, 'fisica')
    assert.equal(listing.materials[0].review, false)
    assert.deepEqual(await using('read', { id }), [200, { text }])
    assert.deepEqual(await using('downloadChunk', { id, part: 0 }), [200, { payload }])
    assert.equal((await using('delete', { id }))[0], 200)
    assert.equal((await using('read', { id }))[0], 404)
    assert.equal((await using('downloadChunk', { id, part: 0 }))[0], 404)
  } finally {
    db.close()
  }
})
