import { cp, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const root = dirname(require.resolve('pdfjs-dist/package.json'))
const output = new URL('../public/pdfjs/', import.meta.url)
await mkdir(output, { recursive: true })
await Promise.all(['cmaps', 'standard_fonts', 'wasm'].map(name =>
  cp(join(root, name), new URL(name, output), { recursive: true })
))
await cp(join(root, 'LICENSE'), new URL('LICENSE', output))

const ocr = new URL('../public/ocr/', import.meta.url)
await mkdir(ocr, { recursive: true })
await cp(require.resolve('tesseract.js/dist/worker.min.js'), new URL('worker.min.js', ocr))
const core = dirname(require.resolve('tesseract.js-core/package.json'))
for (const filename of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js']) {
  await cp(join(core, filename), new URL(filename, ocr))
}
for (const language of ['ita', 'eng']) {
  const filename = language + '.traineddata.gz'
  const source = require.resolve('@tesseract.js-data/' + language + '/4.0.0_best_int/' + filename)
  await cp(source, new URL(filename, ocr))
}
