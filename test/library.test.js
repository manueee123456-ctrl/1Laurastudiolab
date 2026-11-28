import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { createClient } from '@libsql/client'
import { runLibrary } from '../server/library.js'
import { POST as vercel } from '../api/library.js'
import netlify from '../netlify/functions/library.js'

test('Turso: librerie isolate, importazione idempotente, testo, spostamento ed eliminazione', async () => {
  const db = createClient({ url: 'file::memory:' })
  try {
    const env = { CLASS_ACCESS_CODE: 'classe-test' }
    const run = body => runLibrary(body, env, db)
    assert.equal((await run({ action: 'create', accessCode: 'errato' }))[0], 401)
    const [created, first] = await run({ action: 'create', accessCode: env.CLASS_ACCESS_CODE })
    assert.equal(created, 200)
    const [, second] = await run({ action: 'create', accessCode: env.CLASS_ACCESS_CODE })
    assert.notEqual(first.code, second.code)
    assert.equal(first.code.length, 43)
    assert.equal((await run({ action: 'list', code: 'A'.repeat(43) }))[0], 401)

    const id = randomUUID()
    const material = {
      id, name: 'Appunti.txt', title: 'Reti', subject: 'informatica', topics: ['Indirizzi IP'],
      date: 1, ext: 'txt', size: 15, text: 'Indirizzamento IP', review: true, reason: 'Materiale misto'
    }
    const using = (account, action, values = {}) => run({ action, code: account.code, ...values })
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.equal((await using(first, 'add', { material }))[0], 200)
    }
    assert.deepEqual(await using(second, 'list'), [200, { materials: [], next: null }])
    assert.equal((await using(second, 'read', { id }))[0], 404)
    assert.equal((await using(second, 'move', { id, subject: 'fisica' }))[0], 404)
    await using(second, 'delete', { id })
    assert.deepEqual(await using(first, 'read', { id }), [200, { text: material.text }])
    assert.equal((await using(first, 'move', { id, subject: 'fisica' }))[0], 200)
    const [, listing] = await using(first, 'list')
    assert.equal(listing.materials.length, 1)
    assert.equal(listing.materials[0].subject, 'fisica')
    assert.equal(listing.materials[0].review, false)
    assert.equal(listing.materials[0].text, undefined)
    assert.equal((await using(first, 'delete', { id }))[0], 200)
    assert.equal((await using(first, 'read', { id }))[0], 404)
  } finally {
    db.close()
  }
})

test('le funzioni di deploy rispondono al client senza divulgare credenziali', async () => {
  for (const handler of [vercel, netlify]) {
    const response = await handler(new Request('https://example.test/api/library', {
      method: 'POST', body: JSON.stringify({ action: 'status' })
    }))
    assert.equal(response.status, 200)
    assert.deepEqual(Object.keys(await response.json()), ['enabled'])
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
  }
})
