import test from 'node:test'
import assert from 'node:assert/strict'
import { generateStudy } from '../src/study-client.js'
import { outputs } from '../server/schemas.js'
import { localStudy } from '../src/local-study.js'

const materials = [{ name: 'appunti.txt', title: 'Reti', text: [
  'Il router inoltra pacchetti fra reti differenti.',
  'Una subnet suddivide uno spazio di indirizzamento.',
  'Il protocollo TCP verifica la consegna dei segmenti.',
  'Il DNS risolve nomi simbolici in indirizzi numerici.',
  'Il cablaggio ottico utilizza impulsi luminosi.'
].join('\n') }]
const options = { materials, count: 5, focus: [], subject: 'informatica', config: {}, report() {} }

test('dopo due errori gateway crea risultati esportabili e quiz dalle fonti', async t => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => new Response('Gateway', { status: ++calls % 2 ? 502 : 504 }))
  for (const kind of ['summary', 'slides', 'quiz']) {
    const result = await generateStudy({ ...options, kind })
    assert.ok(result.localNotice)
    assert.ok(outputs[kind].parse(result))
    if (kind === 'quiz') assert.equal(result.questions.length, 5)
  }
  assert.equal(calls, 6)
})

test('il recupero del digest mantiene il filtro e non aggira il codice classe', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 504 }))
  const request = { ...options, kind: 'summary', focus: ['router'] }
  const result = await generateStudy(request)
  assert.equal(result.sections[0].blocks.length, 1)
  assert.match(result.sections[0].blocks[0].text, /router/)
  mock.mock.mockImplementation(async () => Response.json({ error: 'Codice classe errato' }, { status: 401 }))
  await assert.rejects(generateStudy(request), /Codice classe/)
})

test('un testo troppo breve non produce un quiz inventato', () => {
  assert.throws(() => localStudy({ ...options, kind: 'quiz', count: 15 }), /15/)
})

test('la scelta degli estratti interrompe l’attesa del modello', async t => {
  const controller = new AbortController()
  let calls = 0
  t.mock.method(globalThis, 'fetch', (_, { signal }) => {
    calls++
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  })
  const pending = generateStudy({ ...options, kind: 'summary', signal: controller.signal })
  controller.abort()
  const data = await pending
  assert.equal(calls, 1)
  assert.ok(data.localNotice)
  assert.match(data.sections[0].blocks[0].text, /router/)
})
