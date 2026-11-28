import { mathjax } from 'mathjax-full/js/mathjax.js'
import { TeX } from 'mathjax-full/js/input/tex.js'
import { SVG } from 'mathjax-full/js/output/svg.js'
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js'
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js'
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js'
import 'mathjax-full/js/input/tex/mhchem/MhchemConfiguration.js'

const adaptor = liteAdaptor()
RegisterHTMLHandler(adaptor)
const math = mathjax.document('', {
  InputJax: new TeX({
    packages: ['base', 'ams', 'mhchem'], maxBuffer: 2000, maxMacros: 200,
    formatError: (_, error) => { throw error }
  }),
  OutputJax: new SVG({ fontCache: 'local' })
})

export async function rasterFormula(tex) {
  const node = math.convert(tex, { display: true })
  const markup = adaptor.innerHTML(node)
  const xml = new DOMParser().parseFromString(markup, 'image/svg+xml')
  const vector = xml.documentElement
  if (vector.localName !== 'svg' || vector.querySelector('[data-mml-node="merror"]')) throw new Error('Formula non valida')
  const view = vector.getAttribute('viewBox').split(/\s+/).map(Number)
  const mmPerUnit = 0.0048
  const naturalWidth = view[2] * mmPerUnit
  const naturalHeight = view[3] * mmPerUnit
  const scale = Math.min(1, 155 / naturalWidth, 130 / naturalHeight)
  const width = naturalWidth * scale
  const height = naturalHeight * scale
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('Formula vuota')
  const pixels = 9
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * pixels)
  canvas.height = Math.ceil(height * pixels)
  vector.setAttribute('width', canvas.width)
  vector.setAttribute('height', canvas.height)
  vector.setAttribute('color', '#31234b')
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(vector)], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    return { png: canvas.toDataURL('image/png'), width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}
