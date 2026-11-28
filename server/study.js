import { classAccessError } from './access.js'
import { defaults } from '../src/domain.js'
import { classification, credentials, input, outputs } from './schemas.js'
import { messagesFor, ocrMessages } from './prompts.js'

export const MAX_BODY = 1850000
const endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions'

class StudyError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code }
}

function selectedConfig(data, env) {
  const key = env.NVIDIA_API_KEY?.trim()
  if (!key) throw new StudyError(503, 'Il gestore deve impostare la chiave NVIDIA del sito.')
  const vision = data.action === 'ocr' && !data.retryLength
  const modelName = vision ? 'visionModel' : 'textModel'
  const envModel = vision ? env.NVIDIA_VISION_MODEL : undefined
  const model = envModel?.trim() || defaults[modelName]
  if (!/^[\w.-]+(?:\/[\w.-]+)+$/.test(model)) throw new StudyError(400, 'ID del modello NVIDIA non valido.')
  const format = vision ? env.NVIDIA_VISION_FORMAT || defaults.visionFormat : 'image_url'
  return { key, model, format }
}

function providerError(status, model) {
  if (status === 429) return new StudyError(429, 'Quota NVIDIA raggiunta. Riprova tra poco.')
  if (status === 401 || status === 403) return new StudyError(502, 'NVIDIA ha rifiutato le credenziali o l’accesso al modello ' + model + '.')
  if ([400, 404, 422].includes(status)) return new StudyError(502, 'NVIDIA ha rifiutato la richiesta per ' + model + '. Verifica che l’ID e il formato Vision siano supportati dal tuo account.')
  return new StudyError(502, 'Il servizio NVIDIA non ha completato la richiesta. Riprova tra poco.')
}

async function completion(messages, configuration, data, fetcher, timeout) {
  const { key, model } = configuration
  const { action, retryLength } = data
  const maxTokens = { ocr: retryLength ? 16384 : 8192, classify: retryLength ? 4096 : 1536, digest: 1000, generate: 7600 }
  const payload = { model, messages, stream: false, temperature: 0.15, max_tokens: maxTokens[action] }
  if (model === 'mistralai/mistral-large-4-1t-a52b') payload.reasoning_effort = 'none'
  if (model === 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning') payload.reasoning_budget = 256
  if (['nvidia/nemotron-3.5-lightning-30b-a3b', 'nvidia/nemotron-3-super-120b-a12b'].includes(model)) payload.chat_template_kwargs = { enable_thinking: false }
  const signal = AbortSignal.timeout(timeout)
  let response
  try {
    response = await fetcher(endpoint, {
      method: 'POST', signal, redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    })
  } catch {
    throw new StudyError(504, 'NVIDIA non ha risposto in tempo o non è raggiungibile. Riprova.')
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw providerError(response.status, model)
  }
  let result
  try { result = await response.json() } catch { throw new StudyError(502, 'Risposta NVIDIA illeggibile.') }
  const choice = result.choices?.[0]
  if (choice?.finish_reason === 'length') {
    if (action === 'ocr') throw new StudyError(422, 'Trascrizione incompleta. Dividi l’immagine in due parti e riprova.', 'OCR_LENGTH')
    if (action === 'classify') throw new StudyError(422, 'Il modello non ha completato la classificazione del materiale.', 'CLASSIFY_LENGTH')
    throw new StudyError(422, 'Il modello ha raggiunto il limite di risposta. Seleziona meno materiale e riprova.')
  }
  const answer = choice?.message?.content?.trim?.()
  if (!answer) throw new StudyError(502, 'Il modello non ha restituito contenuti.')
  return answer
}

function decode(answer, schema, predicate = () => true) {
  try {
    const clean = answer.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')
    const from = clean.indexOf('{')
    const to = clean.lastIndexOf('}')
    const valid = schema.parse(JSON.parse(clean.slice(from, to + 1)))
    if (predicate(valid)) return valid
  } catch {
    // Keep provider output out of responses and logs.
  }
  throw new StudyError(502, 'Il modello ha prodotto un formato incompleto. Riprova o scegli un modello testuale diverso.')
}

export async function runStudy(body, env = process.env, fetcher = fetch) {
  const request = input.safeParse(body)
  const config = credentials.safeParse(body?.config)
  if (!request.success || !config.success) return [400, { error: 'Richiesta non valida o contenuto oltre il limite.' }]
  const denied = classAccessError(config.data.accessCode, env)
  if (denied) return denied
  const data = request.data
  try {
    const chosen = selectedConfig(data, env)
    const answer = await completion(
      data.action === 'ocr' ? ocrMessages(data.image, chosen.format) : messagesFor(data), chosen, data, fetcher, env.NETLIFY ? 25000 : 45000
    )
    if (data.action === 'ocr') return [200, { text: /^(\[NESSUN TESTO\]|\[illeggibile\])[.!]?$/i.test(answer) ? '' : answer }]
    if (data.action === 'digest') return [200, { text: answer }]
    if (data.action === 'classify') return [200, decode(answer, classification)]
    return [200, decode(answer, outputs[data.kind], result => data.kind !== 'quiz' ||
      (result.questions.length === data.count && new Set(result.questions.map(item => item.type)).size === 2 &&
        new Set(result.questions.map(item => item.prompt.toLowerCase())).size === data.count))]
  } catch (error) {
    return error instanceof StudyError ? [error.status, { error: error.message, ...(error.code && { code: error.code }) }] : [500, { error: 'Errore durante l’elaborazione.' }]
  }
}

export const jsonHeaders = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }

export async function nodeHandler(req, res, env = process.env, run = runStudy, limit = MAX_BODY) {
  let status = 405
  let json = { error: 'Usa POST.' }
  if (req.method === 'POST') {
    try {
      let body = req.body
      if (Number(req.headers['content-length']) > limit) throw new StudyError(413, 'Richiesta troppo grande.')
      if (body === undefined) {
        const chunks = []
        let bytes = 0
        for await (const chunk of req.iterator({ destroyOnReturn: false })) {
          bytes += Buffer.byteLength(chunk)
          if (bytes > limit) {
            req.resume()
            throw new StudyError(413, 'Richiesta troppo grande.')
          }
          chunks.push(Buffer.from(chunk))
        }
        body = Buffer.concat(chunks).toString()
      }
      if (Buffer.isBuffer(body)) body = body.toString()
      if (typeof body === 'string') body = JSON.parse(body)
      const result = await run(body, env)
      status = result[0]
      json = result[1]
    } catch (err) {
      status = err.status || 400
      json = { error: err.status ? err.message : 'JSON non valido.' }
    }
  }
  res.writeHead(status, jsonHeaders).end(JSON.stringify(json))
}
