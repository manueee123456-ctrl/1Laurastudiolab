import { jsonHeaders, MAX_BODY, runStudy } from './study.js'

export async function hostedHandler(request, run = runStudy, limit = MAX_BODY) {
  let result = [405, { error: 'Usa POST.' }]
  if (request.method === 'POST') {
    try {
      if (Number(request.headers.get('content-length')) > limit) {
        result = [413, { error: 'Richiesta troppo grande.' }]
      } else {
        const text = await request.text()
        result = Buffer.byteLength(text) > limit
          ? [413, { error: 'Richiesta troppo grande.' }]
          : await run(JSON.parse(text), { ...process.env, STUDIOLAB_HOSTED: true })
      }
    } catch {
      result = [400, { error: 'JSON non valido.' }]
    }
  }
  return new Response(JSON.stringify(result[1]), { status: result[0], headers: jsonHeaders })
}
