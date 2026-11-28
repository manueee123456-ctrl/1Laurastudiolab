// Tutte le risorse OCR provengono dal sito; l'immagine resta nel browser.
export async function recognizePage(image, report) {
  const { createWorker } = await import('tesseract.js')
  const base = new URL('/ocr/', window.location.origin).href
  let worker
  try {
    worker = await createWorker('ita+eng', 1, {
      workerPath: base + 'worker.min.js', corePath: base, langPath: base,
      workerBlobURL: false,
      logger(event) {
        if (event.status === 'recognizing text') report('Lettura sul dispositivo · ' + Math.round(event.progress * 100) + '%')
      }
    })
    const { data } = await worker.recognize(image)
    return data.text.trim()
  } catch {
    throw new Error('Lettura sul dispositivo non riuscita. Prova una foto più nitida oppure carica un documento con testo selezionabile.')
  } finally {
    await worker?.terminate()
  }
}
