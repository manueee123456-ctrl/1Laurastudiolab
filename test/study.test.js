import test from 'node:test'
import assert from 'node:assert/strict'
import { runStudy } from '../server/study.js'
import { defaults, subjects } from '../src/domain.js'
import { demoOutput } from '../src/demo.js'
import { outputs } from '../server/schemas.js'

const env = { NVIDIA_API_KEY: 'test-server-key', CLASS_ACCESS_CODE: 'classe-test' }
const config = { accessCode: env.CLASS_ACCESS_CODE }
const classify = { action: 'classify', name: 'appunti.txt', text: 'Reti IP e subnet mask.' }
const sample = { subject: 'informatica', title: 'Reti IP', topics: ['Indirizzamento'], review: false, reason: '' }
const provider = content => Response.json({ choices: [{ finish_reason: 'stop', message: { content } }] })

test('protegge le chiavi condivise sul deploy', async () => {
  const noFetch = async () => { assert.fail('non deve contattare NVIDIA') }
  const shared = { NVIDIA_API_KEY: env.NVIDIA_API_KEY }
  assert.equal((await runStudy(classify, shared, noFetch))[0], 503)
  shared.CLASS_ACCESS_CODE = 'corrente-per-il-test'
  assert.equal((await runStudy(classify, shared, noFetch))[0], 401)
  let called = false
  const result = await runStudy({ ...classify, config: { accessCode: shared.CLASS_ACCESS_CODE, textModel: 'evil/other', textKey: 'ignored' } }, shared,
    async (url, args) => {
      called = true
      assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions')
      assert.equal(args.headers.Authorization, 'Bearer test-server-key')
      assert.equal(JSON.parse(args.body).model, defaults.textModel)
      return provider(JSON.stringify(sample))
    })
  assert.ok(called)
  assert.deepEqual(result, [200, sample])
})

test('usa la stessa chiave per Vision e richiede il codice classe', async () => {
  const calls = []
  const image = 'data:image/jpeg;base64,AAAA'
  const result = await runStudy({ action: 'ocr', image, config: { ...config, visionKey: 'ignored' } }, env,
    async (url, args) => {
      assert.equal(url, 'https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-parse/parse')
      assert.ok(args.body instanceof FormData)
      const page = args.body.get('document')
      assert.equal(page.type, 'image/jpeg')
      assert.equal(Buffer.from(await page.arrayBuffer()).toString('base64'), 'AAAA')
      calls.push(args.headers.Authorization)
      return Response.json({ content: '<x_0.031><y_0.12>Appunti di fisica.<class_Text>', finish_reason: 'stop' })
    })
  assert.deepEqual(result, [200, { text: 'Appunti di fisica.' }])
  assert.deepEqual(calls, ['Bearer test-server-key'])
})

test('valida la classificazione, incluse le materie di confine per IRC', async () => {
  assert.equal(subjects.length, 13)
  assert.equal(subjects.find(item => item.id === 'informatica').name, 'Informatica / IRC')
  assert.equal(subjects.find(item => item.id === 'religione').name, 'Religione')
  const validResponse = await runStudy({ ...classify, config }, env, async () => provider('\x60\x60\x60json\n' + JSON.stringify({ ...sample, review: true }) + '\n\x60\x60\x60'))
  assert.equal(validResponse[1].review, true)
  const invalid = await runStudy({ ...classify, config }, env, async () => provider(JSON.stringify({ ...sample, subject: 'altro' })))
  assert.equal(invalid[0], 502)
})

test('rifiuta quiz con il numero di domande sbagliato', async () => {
  const req = { action: 'generate', kind: 'quiz', subject: 'informatica', focus: [], text: 'Algoritmi di ricerca.', count: 10 }
  const result = await runStudy({ ...req, config }, env, async () => provider(JSON.stringify(demoOutput('quiz', 5, []))))
  assert.equal(result[0], 502)
})

test('l’esempio produce output validi e rispetta il filtro', () => {
  for (const kind of ['summary', 'slides', 'quiz']) {
    assert.ok(outputs[kind].safeParse(demoOutput(kind, 5, ['Ricerca binaria'])).success)
  }
  const quiz = demoOutput('quiz', 15, [])
  assert.ok(quiz.questions.some(item => item.type === 'boolean'))
  assert.ok(quiz.questions.some(item => item.type === 'multiple'))
  assert.equal(quiz.questions.length, 15)
  assert.equal(demoOutput('summary', 5, ['Complessità']).sections[0].title, 'Complessità')
})

test('una trascrizione troncata non viene archiviata e il recupero usa Nano Omni con l’immagine completa', async () => {
  const image = 'data:image/jpeg;base64,AAAA'
  const request = { action: 'ocr', config, image }
  const limited = async () => Response.json({ finish_reason: 'length', content: 'Solo la prima riga' })
  const [status, failure] = await runStudy(request, env, limited)
  assert.equal(status, 422)
  assert.equal(failure.code, 'OCR_LENGTH')
  const recovered = await runStudy({ ...request, retryLength: true }, env, async (_, options) => {
    const body = JSON.parse(options.body)
    assert.equal(body.model, 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning')
    assert.equal(body.messages[0].content[1].image_url.url, image)
    return provider('Testo completo.')
  })
  assert.deepEqual(recovered, [200, { text: 'Testo completo.' }])
})

test('il recupero della classificazione usa più spazio e convalida il risultato', async () => {
  const budgets = []
  for (const retryLength of [false, true]) {
    const [status, data] = await runStudy({ ...classify, config, retryLength }, env, async (_, options) => {
      budgets.push(JSON.parse(options.body).max_tokens)
      return retryLength ? provider(JSON.stringify(sample)) :
        Response.json({ choices: [{ finish_reason: 'length', message: { content: '{' } }] })
    })
    if (retryLength) assert.deepEqual([status, data], [200, sample])
    else assert.deepEqual([status, data.code], [422, 'CLASSIFY_LENGTH'])
  }
  assert.ok(budgets[1] > budgets[0])
})

test('il client completa la classificazione con GLM se NVIDIA rifiuta Mistral', async t => {
  const { study } = await import('../src/study-client.js')
  const models = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/study')
    const [status, result] = await runStudy(JSON.parse(options.body), env, async (_, request) => {
      const payload = JSON.parse(request.body)
      models.push(payload.model)
      if (payload.model === defaults.textModel) return new Response(null, { status: 422 })
      assert.equal(payload.model, 'z-ai/glm-5.3-flash')
      assert.equal(payload.reasoning_effort, 'low')
      return provider(JSON.stringify(sample))
    })
    return Response.json(result, { status })
  })
  assert.deepEqual(await study('classify', { name: classify.name, text: classify.text }, config), sample)
  assert.deepEqual(models, [defaults.textModel, 'z-ai/glm-5.3-flash'])
})

test('la materia può essere suggerita localmente, ma un pareggio o il solo IRC richiedono una scelta', async () => {
  const { suggestSubject } = await import('../src/subject-hints.js')
  assert.equal(suggestSubject('foto.png', 'La poetica di Manzoni.'), 'italiano')
  assert.equal(suggestSubject('IRC.png', 'IRC del venerdì'), null)
  assert.equal(suggestSubject('IRC.png', 'Bibbia e Vangelo'), 'religione')
  assert.equal(suggestSubject('IRC.png', 'Router e subnet'), 'informatica')
  assert.equal(suggestSubject('Lezione', 'Bibbia, Vangelo, router e subnet'), null)
})

test('con classificazione 502 e 504 conserva originale e testo per la scelta manuale', async t => {
  const { importMaterial } = await import('../src/extract.js')
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const { action, retryLength } = JSON.parse(options.body)
    calls.push([action, Boolean(retryLength)])
    return retryLength ? new Response('Gateway Timeout', { status: 504 }) :
      Response.json({ code: 'MODEL_UNAVAILABLE', error: 'Servizio occupato' }, { status: 502 })
  })
  const text = 'Una lezione del venerdì'
  const file = new File([text], 'pagina.txt')
  const draft = await importMaterial(file, config, () => {})
  assert.equal(draft.source, file)
  assert.equal(draft.text, text)
  assert.equal(draft.subject, null)
  assert.deepEqual(calls, [['classify', false], ['classify', true]])
})

test('Cloudflare riceve solo il testo e in caso di quota passa a NVIDIA', async t => {
  const { study } = await import('../src/study-client.js')
  const account = '0123456789abcdef0123456789abcdef'
  const configured = { ...env, CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: 'token-di-prova' }
  const providers = []
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const [status, result] = await runStudy(JSON.parse(options.body), configured, async (url, request) => {
      const payload = JSON.parse(request.body)
      providers.push(payload.model)
      if (payload.model === '@cf/qwen/qwen3.8-27b') {
        assert.equal(url, 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/v1/chat/completions')
        assert.equal(request.headers.Authorization, 'Bearer token-di-prova')
        assert.deepEqual(payload.response_format, { type: 'json_object' })
        return new Response(null, { status: 429 })
      }
      assert.equal(request.headers.Authorization, 'Bearer test-server-key')
      return provider(JSON.stringify(sample))
    })
    return Response.json(result, { status })
  })
  assert.deepEqual(await study('classify', { name: classify.name, text: classify.text }, config), sample)
  assert.deepEqual(providers, ['@cf/qwen/qwen3.8-27b', 'z-ai/glm-5.3-flash'])
  const [status] = await runStudy({ action: 'ocr', image: 'data:image/jpeg;base64,AAAA', config }, configured, async (url, request) => {
    assert.equal(new URL(url).host, 'ai.api.nvidia.com')
    assert.equal(request.headers.Authorization, 'Bearer test-server-key')
    return Response.json({ content: 'Testo di prova', finish_reason: 'stop' })
  })
  assert.equal(status, 200)
})
