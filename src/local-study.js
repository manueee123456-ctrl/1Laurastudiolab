// Se il servizio remoto è indisponibile, costruisce esercizi e schede da citazioni delle fonti.
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it')
const words = text => text.match(/[\p{L}][\p{L}\p{M}'’-]*/gu) || []
const common = new Set('della delle degli nello nella nelle anche questa questo questi queste sono essere come viene viene detto viene chiamato quindi attraverso quando quale quali perché mentre hanno ogni dalla dalle degli prima dopo tutto tutti tutte molto nello della degli dalla delle between these that with from which their have about'.split(' '))

const clean = text => text.replace(/\*\*|__|`/g, '').replace(/^\s*#{1,6}\s+/u, '').trim()

function sourceTitle(file) {
  const firstLine = file.title || file.name.replace(/\.[^.]+$/u, '')
  const heading = firstLine.match(/^\s*(?:\*\*(.+?)\*\*|__(.+?)__)/u)
  return shorten(clean((heading?.[1] || heading?.[2] || firstLine).replace(/[\s-]+$/u, '')) || 'Materiale di studio', 60)
}

function excerpts(materials, focus) {
  const filters = focus.map(topic => words(fold(topic)).filter(w => w.length > 2 && !common.has(w))).filter(list => list.length)
  const groups = []
  for (const file of materials) {
    const fragments = file.text.split(/(?:\r?\n)+|(?<=[.!?])\s+(?=[\p{Lu}\d])/u)
    const lines = [...new Set(fragments.map(clean).filter(line => line && !/^Pagina \d+$/iu.test(line)))]
    const kept = lines.filter(line => {
      if (!focus.length) return true
      const terms = new Set(words(fold(line)))
      return filters.some(filter => filter.every(term => terms.has(term)))
    })
    if (kept.length) {
      const title = sourceTitle(file)
      const body = kept.filter(line => fold(line) !== fold(title))
      groups.push({ title, lines: body.length ? body : kept })
    }
  }
  if (!groups.length) throw new Error('Non ho trovato passaggi per gli argomenti selezionati. Prova a selezionare il file intero.')
  return groups
}

function sample(items, cap) {
  if (items.length <= cap) return items
  return Array.from({ length: cap }, (_, i) => items[Math.round(i * (items.length - 1) / Math.max(1, cap - 1))])
}

function shorten(text, limit) {
  if (text.length <= limit) return text
  const cut = text.slice(0, limit - 1)
  return (cut.replace(/\s+\S*$/u, '').trimEnd() || cut) + '…'
}

export function localStudy({ materials, focus }) {
  const groups = excerpts(materials, focus)
  const title = shorten(focus.join(', ') || (groups.length === 1 ? groups[0].title : 'Ripasso dei materiali selezionati'), 100)
  const localNotice = 'Preparato sul dispositivo dagli estratti dei file selezionati.'
  const sections = groups.map(group => ({ title: shorten(group.title, 95), subsections: [],
    blocks: sample(group.lines, 10).map(line => ({ type: 'text', text: shorten(line, 950) })) }))
  return { title, localNotice, intro: 'Passaggi scelti per il ripasso.', sections }
}
