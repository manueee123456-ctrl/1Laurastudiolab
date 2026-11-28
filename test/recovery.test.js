import test from 'node:test'
import assert from 'node:assert/strict'
import { generateStudy } from '../src/study-client.js'
import { outputs } from '../server/schemas.js'
import { runStudy } from '../server/study.js'
import { demoOutput } from '../src/demo.js'

const materials = [{ name: 'appunti.txt', title: 'Reti', text: [
  'Il router inoltra pacchetti fra reti differenti.',
  'Una subnet suddivide uno spazio di indirizzamento.',
  'Il protocollo TCP verifica la consegna dei segmenti.',
  'Il DNS risolve nomi simbolici in indirizzi numerici.',
  'Il cablaggio ottico utilizza impulsi luminosi.'
].join('\n') }]
const options = { materials, count: 5, focus: [], subject: 'informatica', config: {}, report() {} }

test('con due errori l’app conserva gli estratti solo per lo schema', async t => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => new Response('Gateway', { status: ++calls % 2 ? 502 : 504 }))
  const result = await generateStudy({ ...options, kind: 'summary' })
  assert.ok(result.localNotice)
  assert.ok(outputs.summary.parse(result))
  for (const kind of ['slides', 'quiz']) {
    await assert.rejects(generateStudy({ ...options, kind }), /Generazione IA non riuscita/)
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


test('dopo un timeout Cloudflare genera slide e quiz con NVIDIA, incluso un vero PPTX', async t => {
  const config = { accessCode: 'classe-prova' }
  const env = { CLASS_ACCESS_CODE: config.accessCode, NVIDIA_API_KEY: 'test-nvidia',
    CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef', CLOUDFLARE_API_TOKEN: 'test-cloudflare' }
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, { body }) => {
    const request = JSON.parse(body)
    const [status, result] = await runStudy(request, env, async (url, providerRequest) => {
      const payload = JSON.parse(providerRequest.body)
      const host = new URL(url).hostname
      calls.push([request.action, request.kind, host])
      if (host === 'api.cloudflare.com') throw new DOMException('timeout', 'TimeoutError')
      assert.equal(host, 'integrate.api.nvidia.com')
      assert.equal(payload.model, 'nvidia/nemotron-3.5-lightning-30b-a3b')
      assert.deepEqual(payload.chat_template_kwargs, { enable_thinking: false })
      const data = demoOutput(request.kind, request.count, [])
      return Response.json({ choices: [{ message: { content: JSON.stringify(data) }, finish_reason: 'stop' }] })
    })
    return Response.json(result, { status })
  })
  const slides = await generateStudy({ ...options, config, kind: 'slides', focus: ['Router'] })
  const quiz = await generateStudy({ ...options, config, kind: 'quiz', count: 15 })
  for (const kind of ['slides', 'quiz']) {
    const entries = calls.filter(item => item[1] === kind)
    assert.deepEqual(entries, [['generate', kind, 'api.cloudflare.com'], ['generate', kind, 'integrate.api.nvidia.com']])
  }
  assert.equal(quiz.questions.length, 15)
  assert.equal(quiz.localNotice, undefined)
  assert.equal(slides.localNotice, undefined)
  const { buildSlideDeck } = await import('../src/export.js')
  const { default: JSZip } = await import('jszip')
  const deck = await buildSlideDeck(slides, 'Informatica')
  const zip = await JSZip.loadAsync(await deck.write({ outputType: 'arraybuffer' }))
  const slide = await zip.file('ppt/slides/slide1.xml').async('string')
  assert.match(slide, /DA RICORDARE/)
})
