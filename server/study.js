import { classAccessError } from './access.js'
import { defaults } from '../src/domain.js'
import { classification, credentials, input, outputs } from './schemas.js'
import { messagesFor, ocrMessages } from './prompts.js'

export const MAX_BODY = 1850000
const endpoint = 'https://integrate.api.nvidia.com/v1/chat/completions'
const nemotron = 'nvidia/nemotron-3.5-lightning-30b-a3b'

class StudyError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code }
}

function selectedConfig(data, env) {
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim()
  const token = env.CLOUDFLARE_API_TOKEN?.trim()
  const cloudflareReady = token && /^[a-f0-9]{32}$/i.test(account || '')
  if (data.action !== 'ocr' && !data.retryLength && cloudflareReady) {
    return {
      key: token, model: '@cf/qwen/qwen3.8-27b', provider: 'Cloudflare',
      url: 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/v1/chat/completions'
    }
  }
  const key = env.NVIDIA_API_KEY?.trim()
  if (!key) throw new StudyError(503, 'Il gestore deve impostare la chiave NVIDIA del sito.')
  const vision = data.action === 'ocr'
  const presentationOrQuiz = data.action === 'generate' && data.kind !== 'summary'
  const useNemotron = presentationOrQuiz && (!data.retryLength || cloudflareReady)
  const model = vision
    ? (data.retryLength ? 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning' : defaults.visionModel)
    : (useNemotron ? nemotron : data.retryLength ? 'z-ai/glm-5.3-flash' : defaults.textModel)
  return { key, model, provider: 'NVIDIA', url: endpoint }
}

function providerError(status, model, provider = 'NVIDIA') {
  if (provider === 'Cloudflare' && status === 429) return new StudyError(429, 'Quota Cloudflare raggiunta.', 'MODEL_UNAVAILABLE')
  if (status === 429) return new StudyError(429, 'Quota NVIDIA raggiunta. Riprova tra poco.')
  if (status === 401) return new StudyError(502, provider + ' non ha accettato la chiave del server (401).', provider === 'Cloudflare' ? 'MODEL_UNAVAILABLE' : undefined)
  return new StudyError(502, provider + ' ha risposto con HTTP ' + status + ' per ' + model + '.', 'MODEL_UNAVAILABLE')
}

async function parsePage(image, { key, model }, fetcher, timeout) {
  const url = 'https://ai.api.nvidia.com/v1/retrieval/nvidia/nemotron-3.5-parse/parse'
  const form = new FormData()
  const bytes = Buffer.from(image.slice(image.indexOf(',') + 1), 'base64')
  form.append('document', new Blob([bytes], { type: 'image/jpeg' }), 'pagina.jpg')
  let response
  try {
    response = await fetcher(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeout),
      headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' }, body: form
    })
  } catch {
    throw new StudyError(504, 'Nemotron Parse non ha risposto in tempo.', 'MODEL_UNAVAILABLE')
  }
  if (response.status !== 200) {
    await response.body?.cancel().catch(() => {})
    throw providerError(response.status, model)
  }
  const result = await response.json().catch(() => null)
  if (result?.finish_reason === 'length') throw new StudyError(422, 'La trascrizione della pagina è incompleta.', 'OCR_LENGTH')
  if (typeof result?.content !== 'string') throw new StudyError(502, 'Risposta di Nemotron Parse illeggibile.', 'MODEL_UNAVAILABLE')
  // Preserve Markdown tables and the page reading order, removing only layout markers.
  const text = result.content.replace(/<(?:[xy]_\d+(?:\.\d+)?|class_[A-Za-z][\w -]*)>/g, '').trim()
  if (!text) throw new StudyError(422, 'Il parser non ha riconosciuto testo.', 'MODEL_UNAVAILABLE')
  return text
}

async function completion(messages, configuration, data, fetcher, timeout) {
  const { key, model, provider, url } = configuration
  const { action, retryLength } = data
  const maxTokens = { ocr: retryLength ? 16384 : 8192, classify: retryLength ? 4096 : 1536, digest: 1000, generate: 7600 }
  const payload = { model, messages, stream: false, temperature: 0.15, max_tokens: maxTokens[action] }
  if (provider === 'Cloudflare') {
    payload.reasoning_effort = 'low'
    payload.options = { rejectIfBusy: true }
    if (action === 'classify' || action === 'generate') payload.response_format = { type: 'json_object' }
  }
  if (model === nemotron) payload.chat_template_kwargs = { enable_thinking: false }
  if (model === 'mistralai/mistral-large-4-1t-a52b') payload.reasoning_effort = 'none'
  if (model === 'z-ai/glm-5.3-flash') payload.reasoning_effort = 'low'
  if (model === 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning') payload.reasoning_budget = 256
  const signal = AbortSignal.timeout(timeout)
  let response
  try {
    response = await fetcher(url, {
      method: 'POST', signal, redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    })
  } catch {
    throw new StudyError(504, provider + ' non ha risposto in tempo o non è raggiungibile.', 'MODEL_UNAVAILABLE')
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw providerError(response.status, model, provider)
  }
  let result
  try { result = await response.json() } catch { throw new StudyError(502, 'Risposta ' + provider + ' illeggibile.', 'MODEL_UNAVAILABLE') }
  const choice = result.choices?.[0]
  if (choice?.finish_reason === 'length') {
    if (action === 'ocr') throw new StudyError(422, 'Trascrizione incompleta. Dividi l’immagine in due parti e riprova.', 'OCR_LENGTH')
    if (action === 'classify') throw new StudyError(422, 'Il modello non ha completato la classificazione del materiale.', 'CLASSIFY_LENGTH')
    throw new StudyError(422, 'Il modello ha raggiunto il limite di risposta. Seleziona meno materiale e riprova.', 'MODEL_UNAVAILABLE')
  }
  const answer = choice?.message?.content?.trim?.()
  if (!answer) throw new StudyError(502, 'Il modello non ha restituito contenuti.', 'MODEL_UNAVAILABLE')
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
  throw new StudyError(502, 'Il modello ha prodotto un formato incompleto.', 'MODEL_UNAVAILABLE')
}

export async function runStudy(body, env = process.env, fetcher = fetch) {
  const request = input.safeParse(body)
  const config = credentials.safeParse(body?.config)
  if (!request.success || !config.success) return [400, { error: 'Richiesta non valida o contenuto oltre il limite.' }]
  const denied = classAccessError(config.data.accessCode, env)
  if (denied) return denied
  const data = request.data
  let chosen
  try {
    chosen = selectedConfig(data, env)
    const standardTimeout = data.action === 'classify' ? 18000 : env.NETLIFY ? 25000 : data.retryLength ? 52000 : 35000
    const shortGeneration = data.action === 'generate' && data.kind !== 'summary'
    const timeout = shortGeneration && !env.NETLIFY ? (chosen.provider === 'NVIDIA' ? 49000 : 25000) : standardTimeout
    if (data.action === 'ocr' && !data.retryLength) {
      return [200, { text: await parsePage(data.image, chosen, fetcher, timeout) }]
    }
    const answer = await completion(
      data.action === 'ocr' ? ocrMessages(data.image, 'image_url') : messagesFor(data), chosen, data, fetcher, timeout
    )
    if (data.action === 'ocr') return [200, { text: /^(\[NESSUN TESTO\]|\[illeggibile\])[.!]?$/i.test(answer) ? '' : answer }]
    if (data.action === 'digest') return [200, { text: answer }]
    if (data.action === 'classify') return [200, decode(answer, classification)]
    return [200, decode(answer, outputs[data.kind], result => data.kind !== 'quiz' ||
      (result.questions.length === data.count && new Set(result.questions.map(item => item.type)).size === 2 &&
        new Set(result.questions.map(item => item.prompt.toLowerCase())).size === data.count))]
  } catch (error) {
    if (error instanceof StudyError && (error.status >= 500 || error.code)) {
      console.warn('studio.upstream', { action: data.action, provider: chosen?.provider, model: chosen?.model, alternate: Boolean(data.retryLength), status: error.status, code: error.code, detail: error.message })
    }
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
