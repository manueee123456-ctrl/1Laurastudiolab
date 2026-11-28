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
