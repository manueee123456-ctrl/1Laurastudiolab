import { suggestSubject } from './subject-hints.js'
import { classifyText, serviceUnavailable, study } from './study-client.js'

const maxFile = 30 * 1024 * 1024
const maxOcrLength = 1700000
const maxPages = 100
const maxText = 500000
const images = new Set(['jpg', 'jpeg', 'png', 'webp'])

export const fileAccept = '.jpg,.jpeg,.png,.webp,.pdf,.txt,.docx,.pptx'
const extension = name => name.toLowerCase().split('.').pop()
const imageMime = ext => ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg'

function imageAsJpeg(source) {
  const longest = Math.max(source.width, source.height)
  const scale = Math.min(1, 2200 / longest)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  const context = canvas.getContext('2d', { alpha: false })
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  for (const quality of [.88, .75, .62, .45]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length <= maxOcrLength && url.startsWith('data:image/jpeg;base64,')) return url
  }
  throw new Error('La foto è troppo grande. Ridimensionala e riprova.')
}

async function ocrImage(blob, ocr) {
  let bitmap
  try {
    bitmap = await createImageBitmap(blob)
    return await ocr(imageAsJpeg(bitmap))
  } finally {
    bitmap?.close()
  }
}

async function extractPdf(file, ocr, report) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  // Tables and fonts are served from the same origin as the worker.
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false,
    cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/'
  })
  let reader
  try {
    const pdf = await task.promise
    if (pdf.numPages > maxPages) throw new Error('Il PDF ha più di 100 pagine. Dividilo in più file.')
    const pages = []
    let unread = 0
    for (let index = 1; index <= pdf.numPages; index++) {
      report('Lettura PDF · pagina ' + index + '/' + pdf.numPages)
      const page = await pdf.getPage(index)
      const content = await page.getTextContent()
      let text = content.items.map(item => item.str === undefined ? '' : item.str + (item.hasEOL ? '\n' : ' ')).join('').trim()
      const glyphs = text.replace(/[^\p{L}\p{N}]/gu, '').length
      if (glyphs < 55) {
        // Un titolo, un numero di pagina o un'intestazione non bastano per una scansione.
        const ops = await page.getOperatorList()
        const hasImages = ops.fnArray.some(op => [
          pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject,
          pdfjs.OPS.paintImageXObjectRepeat, pdfjs.OPS.paintInlineImageXObjectGroup, pdfjs.OPS.paintImageMaskXObject
        ].includes(op))
        if (glyphs === 0 || hasImages) {
          report('Lettura scansione · pagina ' + index + '/' + pdf.numPages)
          const { width, height } = page.getViewport({ scale: 1 })
          const viewport = page.getViewport({ scale: Math.min(3, 2000 / Math.max(width, height)) })
          const canvas = document.createElement('canvas')
          canvas.width = Math.ceil(viewport.width)
          canvas.height = Math.ceil(viewport.height)
          await page.render({ canvas, viewport }).promise
          try {
            const image = imageAsJpeg(canvas)
            if (!reader) {
              const { createPageReader } = await import('./local-ocr.js')
              reader = createPageReader(() => {})
            }
            const localText = await reader.read(image).catch(() => '')
            const transcription = localText || await ocr(image)
            if (transcription) text = transcription
            else unread++
          } finally {
            canvas.width = 0
            canvas.height = 0
          }
        }
      }
      if (text) pages.push('Pagina ' + index + '\n' + text)
      page.cleanup()
    }
    return { text: pages.join('\n\n'), warning: unread ? 'Pagine senza testo riconosciuto: ' + unread : '' }
  } finally {
    await Promise.all([task.destroy(), reader?.close()])
  }
}

function xmlDocument(contents) {
  const doc = new DOMParser().parseFromString(contents, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new Error('Documento Office danneggiato.')
  return doc
}

function inlineText(node) {
  if (node.localName === 't') return node.textContent
  if (node.localName === 'tab') return '\t'
  if (node.localName === 'br') return '\n'
  const children = Array.from(node.children)
  const get = key => children.filter(child => child.localName === key).map(inlineText).join('')
  if (node.namespaceURI?.endsWith('/math')) {
    if (node.localName === 'f') return '\\frac{' + get('num') + '}{' + get('den') + '}'
    if (node.localName === 'sSup') return get('e') + '^{' + get('sup') + '}'
    if (node.localName === 'sSub') return get('e') + '_{' + get('sub') + '}'
    if (node.localName === 'rad') return '\\sqrt{' + get('e') + '}'
  }
  return children.map(inlineText).join('')
}

async function extractOffice(file, ext, ocr, report) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const docx = ext === 'docx'
  const paths = docx ? ['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml'].filter(path => zip.file(path)) :
    Object.keys(zip.files).filter(path => /^ppt\/slides\/slide\d+\.xml$/.test(path)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  if (!paths.length) throw new Error('Il file non contiene un documento o delle slide valide.')
  if (paths.length > maxPages) throw new Error('La presentazione ha più di 100 slide. Dividila in più file.')
  // Segue l'ordine dichiarato dalla presentazione, anche se le slide sono state riordinate.
  if (!docx && zip.file('ppt/presentation.xml') && zip.file('ppt/_rels/presentation.xml.rels')) {
    const manifest = xmlDocument(await zip.file('ppt/presentation.xml').async('string'))
    const relations = xmlDocument(await zip.file('ppt/_rels/presentation.xml.rels').async('string'))
    const target = new Map(Array.from(relations.getElementsByTagNameNS('*', 'Relationship')).map(item => {
      const link = item.getAttribute('Target') || ''
      return [item.getAttribute('Id'), link.startsWith('/') ? link.slice(1) : 'ppt/' + link]
    }))
    const ordered = Array.from(manifest.getElementsByTagNameNS('*', 'sldId')).map(item =>
      target.get(item.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'))
    )
    if (ordered.length && ordered.every(path => paths.includes(path))) paths.splice(0, paths.length, ...ordered)
  }
  const sections = []
  for (const [index, path] of paths.entries()) {
    const xml = xmlDocument(await zip.file(path).async('string'))
    const text = Array.from(xml.getElementsByTagNameNS('*', 'p'))
      .filter(node => /wordprocessingml|drawingml/.test(node.namespaceURI || ''))
      .map(inlineText).filter(value => value.trim()).join('\n')
    if (text) sections.push((docx ? '' : 'Slide ' + (index + 1) + '\n') + text)
  }
  // Per un documento Office interamente fotografico recupera le immagini incorporate.
  if (!sections.length) {
    const paths = Object.keys(zip.files).filter(path => /^(word|ppt)\/media\/[^/]+$/.test(path) && images.has(extension(path)))
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    if (paths.length > maxPages) throw new Error('Il documento contiene più di 100 immagini. Dividilo in più file.')
    for (const [index, path] of paths.entries()) {
      report('Nemotron Parse · immagine ' + (index + 1) + '/' + paths.length)
      const blob = new Blob([await zip.file(path).async('uint8array')], { type: imageMime(extension(path)) })
      const text = await ocrImage(blob, ocr)
      if (text) sections.push(text)
    }
  }
  return { text: sections.join('\n\n') }
}

export async function importMaterial(file, config, report) {
  if (!file.size) throw new Error('Il file è vuoto.')
  if (file.size > maxFile) throw new Error('Il limite è di 30 MB per file.')
  const ext = extension(file.name)
  let localOcr = false
  const ocr = async image => {
    if (!localOcr) {
      try {
        const result = await study('ocr', { image }, config, report)
        if (result.text?.trim()) return result.text
      } catch (failure) {
        if (!serviceUnavailable(failure) && failure.code !== 'OCR_LENGTH') throw failure
      }
    }
    localOcr = true
    report('Avvio della lettura sul dispositivo…')
    const { recognizePage } = await import('./local-ocr.js')
    return recognizePage(image, report)
  }
  let result
  report('Lettura del file…')
  if (images.has(ext)) {
    report('Lettura foto con Nemotron Parse…')
    result = { text: await ocrImage(file, ocr) }
  } else if (ext === 'pdf') result = await extractPdf(file, ocr, report)
  else if (ext === 'docx' || ext === 'pptx') result = await extractOffice(file, ext, ocr, report)
  else if (ext === 'txt') {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : null
    try { result = { text: new TextDecoder(utf16 || 'utf-8', { fatal: true }).decode(bytes) } }
    catch { result = { text: new TextDecoder('windows-1252').decode(bytes) } }
  } else throw new Error('Formato non supportato. Esporta in PDF, DOCX, PPTX, TXT, JPG, PNG o WebP.')
  const text = result.text.trim()
  if (!text) throw new Error('Nessun testo riconosciuto. Prova con una foto più nitida.')
  if (text.length > maxText) throw new Error('Il testo estratto supera 500.000 caratteri. Dividi il documento.')
  report('Rilevamento della materia…')
  const material = { name: file.name, source: file, text, warning: result.warning, date: Date.now(), ext }
  try {
    const classified = await study('classify', { name: file.name.slice(0, 300), text: classifyText(text) }, config, report)
    return { ...material, ...classified }
  } catch (failure) {
    // L’originale e il testo già letto bastano per archiviare il file nella materia scelta.
    if (!['CLASSIFY_LENGTH', 'MODEL_UNAVAILABLE', 'NETWORK_ERROR'].includes(failure.code) &&
        !(failure.status >= 500 || failure.status === 429)) throw failure
    const subject = suggestSubject(file.name, classifyText(text))
    const heading = text.split('\n').map(line => line.trim()).find(line => line.length >= 4 && line.length <= 95 && !/^Pagina \d+$/i.test(line))
    const title = (heading || file.name.replace(/\.[^.]+$/, '').trim() || 'Materiale di studio').slice(0, 100)
    return { ...material, subject, title, topics: [title], review: Boolean(subject),
      reason: subject ? 'Materia suggerita dalle parole del documento. Verifica la cartella.' : '' }
  }
}
