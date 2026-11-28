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

test('il quiz ridotto resta utilizzabile e indica quante domande ha trovato', () => {
  const short = [{ name: 'breve.txt', title: 'Reti', text: 'Un router collega reti diverse.' }]
  const result = localStudy({ ...options, materials: short, kind: 'quiz', count: 15 })
  assert.ok(result.questions.length > 0 && result.questions.length < 15)
  assert.match(result.localNotice, /15 richieste/)
  assert.equal(new Set(result.questions.map(question => question.prompt)).size, result.questions.length)
  assert.throws(() => localStudy({ ...options, materials: [{ ...short[0], text: 'Nota.' }], kind: 'quiz' }), /troppo breve/)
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

test('due timeout lasciano una presentazione pulita e scaricabile come PowerPoint', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('Gateway Timeout', { status: 504 }))
  const { buildSlideDeck } = await import('../src/export.js')
  const { default: JSZip } = await import('jszip')
  const materials = [{ name: 'poetica.png', title: '**La poetica del vero** La personalità e il pensiero di Manzoni si sviluppano a con-',
    text: '**La poetica del vero**\nManzoni dedica particolare attenzione alla storia.\nLa letteratura deve parlare anche al popolo.' }]
  const data = await generateStudy({ ...options, materials, kind: 'slides' })
  assert.equal(data.title, 'La poetica del vero')
  assert.ok(outputs.slides.parse(data))
  const deck = await buildSlideDeck(data, 'Italiano')
  const zip = await JSZip.loadAsync(await deck.write({ outputType: 'arraybuffer' }))
  const slide = await zip.file('ppt/slides/slide1.xml').async('string')
  assert.match(slide, /La poetica del vero/)
  assert.match(slide, /DA RICORDARE/)
  assert.doesNotMatch(slide, /\*\*/)
})
