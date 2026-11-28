const baseName = text => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'studiolab'

async function loadPdfFont(doc, file, name, style) {
  const result = await fetch('/fonts/' + file)
  if (!result.ok) throw new Error('Impossibile caricare i caratteri del PDF.')
  const bytes = new Uint8Array(await result.arrayBuffer())
  const pieces = []
  for (let index = 0; index < bytes.length; index += 8192) {
    pieces.push(String.fromCharCode(...bytes.subarray(index, index + 8192)))
  }
  doc.addFileToVFS(file, btoa(pieces.join('')))
  doc.addFont(file, name, style)
}

export async function exportPdf(result, subject) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true })
  await Promise.all([
    loadPdfFont(doc, 'DejaVuSans.ttf', 'StudioSans', 'normal'),
    loadPdfFont(doc, 'DejaVuSans-Bold.ttf', 'StudioSans', 'bold'),
    loadPdfFont(doc, 'DejaVuSansMono.ttf', 'StudioMono', 'normal')
  ])
  const ink = '#242033'
  const accent = '#6342a8'
  let y
  function start() {
    doc.setFillColor('#f0eafb').rect(0, 0, 210, 14, 'F')
    doc.setFont('StudioSans', 'bold').setFontSize(9).setTextColor(accent)
    doc.text('StudioLab  /  ' + subject, 18, 9)
    y = 25
  }
  function ensure(height) {
    if (y + height > 278) { doc.addPage(); start() }
  }
  function text(value, { size = 11, style = 'normal', color = ink, inset = 0, after = 2 } = {}) {
    doc.setFont('StudioSans', style).setFontSize(size)
    const lines = doc.splitTextToSize(value, 174 - inset)
    const step = size * .48
    for (const line of lines) {
      ensure(step + 1)
      doc.setFont('StudioSans', style).setFontSize(size).setTextColor(color)
      doc.text(line, 18 + inset, y)
      y += step
    }
    y += after
  }
  async function block(item, inset) {
    if (item.type === 'definition') {
      ensure(14)
      text(item.term, { style: 'bold', inset, after: 0 })
      text(item.text, { inset })
    } else if (item.type === 'point') {
      text('•  ' + item.text, { inset: inset + 2 })
    } else if (item.type === 'code') {
      ensure(15)
      if (item.language) text(item.language, { style: 'bold', size: 9, inset, color: accent })
      doc.setFont('StudioMono', 'normal').setFontSize(9)
      const columns = Math.floor((168 - inset) / doc.getTextWidth('M'))
      for (const line of item.code.replace(/\t/g, '    ').split('\n')) {
        const chars = Array.from(line)
        for (let index = 0; index < Math.max(1, chars.length); index += columns) {
          ensure(6)
          doc.setFillColor('#f0edf6').rect(18 + inset, y - 3.4, 174 - inset, 4.4, 'F')
          doc.setFont('StudioMono', 'normal').setFontSize(9).setTextColor(ink)
          doc.text(chars.slice(index, index + columns).join(''), 20 + inset, y)
          y += 4.4
        }
      }
      y += 4
    } else if (item.type === 'formula') {
      try {
        const { rasterFormula } = await import('./pdf-formulas.js')
        const image = await rasterFormula(item.tex)
        ensure(image.height + 8)
        doc.addImage(image.png, 'PNG', 18 + inset, y - 2, image.width, image.height)
        y += image.height + 3
      } catch {
        text(item.tex, { inset, color: accent })
      }
      if (item.text) text(item.text, { inset })
    } else text(item.text, { inset })
  }

  start()
  doc.setProperties({ title: result.title, subject, creator: 'StudioLab' })
  text(result.title, { size: 26, style: 'bold', after: 4 })
  text(result.intro, { size: 12, color: '#595166', after: 7 })
  for (const [index, section] of result.sections.entries()) {
    ensure(33)
    text((index + 1) + '. ' + section.title, { size: 16, style: 'bold', color: accent })
    for (const item of section.blocks) await block(item, 0)
    for (const subsection of section.subsections) {
      ensure(25)
      text(subsection.title, { size: 12, style: 'bold', inset: 5 })
      for (const item of subsection.blocks) await block(item, 5)
    }
    y += 5
  }
  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page++) {
    doc.setPage(page).setDrawColor('#ddd4ec').line(18, 282, 192, 282)
    doc.setFont('StudioSans', 'normal').setFontSize(8).setTextColor('#665d70')
    doc.text(page + ' / ' + total, 192, 288, { align: 'right' })
  }
  doc.save(baseName(result.title) + '.pdf')
}

export async function exportSlides(result, subject) {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.author = 'StudioLab'
  pptx.title = result.title
  pptx.subject = subject
  pptx.lang = 'it-IT'
  pptx.theme = { headFontFace: 'Aptos Display', bodyFontFace: 'Aptos', lang: 'it-IT' }
  for (const [index, item] of result.slides.entries()) {
    const slide = pptx.addSlide()
    slide.background = { color: 'F9F7FF' }
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: .13, line: { transparency: 100 }, fill: { color: '6C4BD0' } })
    slide.addText(subject.toUpperCase(), { x: .82, y: .42, w: 11.6, h: .35, fontSize: 11, bold: true, color: '6542A9', margin: 0 })
    slide.addText(item.title, { x: .82, y: .92, w: 11.65, h: 1.0, fontSize: 34, bold: true, fit: 'shrink', color: '241932', margin: 0 })
    for (const [pointIndex, point] of item.points.entries()) {
      const y = 2.14 + pointIndex * .76
      slide.addShape(pptx.ShapeType.ellipse, {
        x: .9, y: y + .25, w: .1, h: .1, line: { transparency: 100 }, fill: { color: '6C4BD0' }
      })
      slide.addText(point, { x: 1.17, y, w: 11.1, h: .68, fontSize: 21, fit: 'shrink', margin: 0, color: '372E43' })
    }
    slide.addShape(pptx.ShapeType.roundRect, { x: .82, y: 5.42, w: 11.69, h: 1.34, rectRadius: .12, line: { transparency: 100 }, fill: { color: 'EDE5FB' } })
    slide.addText('DA RICORDARE', { x: 1.05, y: 5.58, w: 11.1, h: .24, fontSize: 11, bold: true, color: '6542A9', margin: 0 })
    slide.addText(item.takeaway, { x: 1.05, y: 5.91, w: 11.06, h: .62, fontSize: 17, fit: 'shrink', margin: 0, color: '382B51' })
    slide.addText((index + 1) + ' / ' + result.slides.length, { x: 11.35, y: 6.91, w: 1.15, h: .28, color: '6542A9', fontSize: 11, align: 'right' })
  }
  await pptx.writeFile({ fileName: baseName(result.title) + '.pptx' })
}
