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
      const body = JSON.parse(args.body)
      assert.equal(body.model, defaults.visionModel)
      assert.equal(body.messages[0].content[1].image_url.url, image)
      calls.push(args.headers.Authorization)
      return provider('Appunti di fisica.')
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
  const invalid = await runStudy(classify, env, async () => provider(JSON.stringify({ ...sample, subject: 'altro' })))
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
