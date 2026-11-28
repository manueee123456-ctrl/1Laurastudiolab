import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { createWorker } from 'tesseract.js'

test('il motore OCR locale legge testo italiano da una vera immagine', async () => {
  const require = createRequire(import.meta.url)
  const langPath = dirname(require.resolve('@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz'))
  const worker = await createWorker('ita', 1, { langPath, cacheMethod: 'none' })
  try {
    const image = await readFile(new URL('./fixtures/testo.bmp', import.meta.url))
    const { data } = await worker.recognize(image)
    assert.match(data.text.toUpperCase(), /TESTO|PROVA/)
  } finally {
    await worker.terminate()
  }
})
