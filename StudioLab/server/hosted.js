import { jsonHeaders, MAX_BODY, runStudy } from './study.js'

export async function hostedHandler(request) {
  let result = [405, { error: 'Usa POST.' }]
  if (request.method === 'POST') {
    try {
      if (Number(request.headers.get('content-length')) > MAX_BODY) {
        result = [413, { error: 'Richiesta troppo grande.' }]
      } else {
        const text = await request.text()
        result = Buffer.byteLength(text) > MAX_BODY
          ? [413, { error: 'Richiesta troppo grande.' }]
          : await runStudy(JSON.parse(text), { ...process.env, STUDIOLAB_HOSTED: true })
      }
    } catch {
      result = [400, { error: 'JSON non valido.' }]
    }
  }
  return new Response(JSON.stringify(result[1]), { status: result[0], headers: jsonHeaders })
}
