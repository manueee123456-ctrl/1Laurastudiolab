async function requestStudy(action, payload, config, signal) {
  const response = await fetch('/api/study', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload, config }),
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(58000)]) : AbortSignal.timeout(58000)
  }).catch(() => { throw Object.assign(new Error('Connessione al server interrotta. Riprova.'), { code: 'NETWORK_ERROR' }) })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const failure = new Error(data?.error || 'Il servizio IA non è disponibile. Controlla il deploy e riprova.')
    failure.status = response.status
    failure.code = data?.code
    throw failure
  }
  return data
}

export function serviceUnavailable(failure) {
  return failure.code === 'NETWORK_ERROR' || failure.code === 'MODEL_UNAVAILABLE' ||
    failure.status === 429 || failure.status >= 500
}

export async function study(action, payload, config, report, signal) {
  try {
    return await requestStudy(action, payload, config, signal)
  } catch (failure) {
    const retryOcr = action === 'ocr' && failure.code === 'OCR_LENGTH'
    const retryClassify = action === 'classify' && failure.code === 'CLASSIFY_LENGTH'
    const gatewayFailure = !failure.code && [502, 503, 504].includes(failure.status)
    const networkFailure = failure.code === 'NETWORK_ERROR' && action !== 'ocr' && !signal?.aborted
    if (!retryOcr && !retryClassify && failure.code !== 'MODEL_UNAVAILABLE' && !gatewayFailure && !networkFailure) throw failure
    report?.(action === 'ocr' ? 'Nuova lettura della pagina con Nemotron Nano Omni…' : 'Nuovo tentativo con un altro modello…')
    return requestStudy(action, { ...payload, retryLength: true }, config, signal)
  }
}

function splitText(text, size) {
  const parts = []
  let start = 0
  while (start < text.length) {
    let end = Math.min(start + size, text.length)
    if (end < text.length) {
      const lineBreak = text.lastIndexOf('\n', end)
      if (lineBreak > start + size * .65) end = lineBreak + 1
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
    }
    parts.push(text.slice(start, end))
    start = end
  }
  return parts
}

// Campiona l'intero documento per la materia; il testo integrale resta in archivio.
export function classifyText(text) {
  if (text.length <= 20000) return text
  return [0, .25, .5, .75, 1].map(value => {
    const start = Math.round((text.length - 3900) * value)
    return text.slice(start, start + 3900)
  }).join('\n[…]\n')
}

export async function generateStudy(options) {
  try {
    return await generateRemote(options)
  } catch (failure) {
    if (!serviceUnavailable(failure)) throw failure
    if (options.kind !== 'summary') {
      throw new Error('Generazione IA non riuscita. ' + failure.message)
    }
    options.report('Preparazione dagli appunti sul dispositivo…')
    const { localStudy } = await import('./local-study.js')
    return localStudy(options)
  }
}

async function generateRemote({ materials, subject, focus, kind, count, config, report, signal }) {
  const sources = materials.map(file => '### ' + file.name + '\n' + file.text)
  let text = sources.join('\n\n')
  // Per una selezione ampia elaboriamo ogni parte, senza scartare i file finali.
  // Usiamo lo stesso passaggio anche per filtrare i singoli argomenti.
  const needsDigest = kind === 'summary' ? focus.length || text.length > 22000 : text.length > 62000
  if (needsDigest) {
    const parts = splitText(text, 12000)
    const notes = []
    for (const [index, part] of parts.entries()) {
      report('Analisi dei materiali · ' + (index + 1) + '/' + parts.length)
      const result = await study('digest', { text: part, subject, focus }, config, report, signal)
      if (!result.text.startsWith('[NESSUN CONTENUTO PERTINENTE]')) notes.push(result.text)
    }
    text = notes.join('\n\n')
    while (text.length > 62000) {
      const condensed = []
      for (const part of splitText(text, 15000)) {
        report('Organizzazione degli appunti…')
        const result = await study('digest', { text: part, subject, focus }, config, report, signal)
        if (!result.text.startsWith('[NESSUN CONTENUTO PERTINENTE]')) condensed.push(result.text)
      }
      const nextText = condensed.join('\n\n')
      if (nextText.length >= text.length) throw new Error('Seleziona un perimetro più piccolo per generare il contenuto.')
      text = nextText
    }
  }
  if (!text.trim()) throw new Error('Nessun contenuto pertinente agli argomenti selezionati.')
  report('Generazione in corso…')
  return study('generate', { text, subject, focus, kind, count }, config, report, signal)
}

export function downloadOriginal(material) {
  const url = URL.createObjectURL(material.source)
  const link = document.createElement('a')
  link.href = url
  link.download = material.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
