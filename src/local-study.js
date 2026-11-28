// Se il servizio remoto è indisponibile, costruisce esercizi e schede da citazioni delle fonti.
const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('it')
const words = text => text.match(/[\p{L}][\p{L}\p{M}'’-]*/gu) || []
const common = new Set('della delle degli nello nella nelle anche questa questo questi queste sono essere come viene viene detto viene chiamato quindi attraverso quando quale quali perché mentre hanno ogni dalla dalle degli prima dopo tutto tutti tutte molto nello della degli dalla delle between these that with from which their have about'.split(' '))

function excerpts(materials, focus) {
  const filters = focus.map(topic => words(fold(topic)).filter(w => w.length > 2 && !common.has(w))).filter(list => list.length)
  const groups = []
  for (const file of materials) {
    const fragments = file.text.split(/(?:\r?\n)+|(?<=[.!?])\s+(?=[\p{Lu}\d])/u)
    const lines = [...new Set(fragments.map(line => line.trim()).filter(line => line && !/^Pagina \d+$/iu.test(line)))]
    const kept = lines.filter(line => {
      if (!focus.length) return true
      const terms = new Set(words(fold(line)))
      return filters.some(filter => filter.every(term => terms.has(term)))
    })
    if (kept.length) groups.push({ title: file.title || file.name, lines: kept })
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

function makeQuiz(groups, count) {
  const entries = []
  const seen = new Set()
  // Alterna le fonti quando sono selezionati più file.
  const candidates = groups.map(group => sample(group.lines.filter(line => line.length >= 24 && line.length <= 215), 45))
  for (let i = 0; i < Math.max(...candidates.map(lines => lines.length)); i++) {
    for (let g = 0; g < groups.length; g++) {
      const line = candidates[g][i]
      if (!line) continue
      const terms = words(line).filter(term => term.length >= 4 && term.length <= 40 && !common.has(fold(term)))
      const term = terms.sort((a, b) => b.length - a.length)[0]
      if (!term || seen.has(fold(line))) continue
      seen.add(fold(line))
      entries.push({ line, term, topic: shorten(groups[g].title, 100) })
    }
  }
  const vocabulary = new Map(entries.flatMap(entry => words(entry.line))
    .filter(word => word.length >= 4 && word.length <= 40 && !common.has(fold(word)))
    .map(word => [fold(word), word]))
  const questions = []
  for (const entry of entries) {
    const index = questions.length
    const others = [...vocabulary.values()].filter(word => !fold(entry.line).includes(fold(word))).slice(0, 3)
    if (others.length < 3) continue
    const gap = entry.line.replace(entry.term, '_____')
    const explanation = 'Nel materiale si legge: «' + entry.line + '»'
    if (index % 3 === 1) {
      const exact = index % 2 === 0
      const proposed = exact ? entry.term : others[0]
      questions.push({ type: 'boolean', prompt: 'Nel testo «' + gap + '» la parola mancante è «' + proposed + '».',
        options: ['Vero', 'Falso'], answer: exact ? 0 : 1, explanation, topic: entry.topic })
    } else {
      const answer = index % 4
      others.splice(answer, 0, entry.term)
      questions.push({ type: 'multiple', prompt: 'Completa la frase della fonte: «' + gap + '»',
        options: others, answer, explanation, topic: entry.topic })
    }
    if (questions.length === count) break
  }
  if (questions.length < count) throw new Error('Il servizio IA non è disponibile. I passaggi selezionati permettono di costruire ' + questions.length + ' domande locali su ' + count + '. Aggiungi altro testo o scegli meno domande.')
  return questions
}

export function localStudy({ materials, focus, kind, count }) {
  const groups = excerpts(materials, focus)
  const title = shorten(focus.join(', ') || (groups.length === 1 ? groups[0].title : 'Ripasso dei materiali selezionati'), 100)
  const localNotice = 'Il servizio IA non disponibile. Questa versione è stata preparata sul dispositivo usando estratti dei file selezionati.'
  if (kind === 'quiz') return { title, localNotice, questions: makeQuiz(groups, count) }
  if (kind === 'summary') {
    const sections = groups.map(group => ({ title: shorten(group.title, 95), subsections: [],
      blocks: sample(group.lines, 10).map(line => ({ type: 'text', text: shorten(line, 950) })) }))
    return { title, localNotice, intro: 'Passaggi scelti per il ripasso.', sections }
  }
  const slides = []
  for (const group of groups) {
    const lines = sample(group.lines, 12)
    for (let i = 0; i < lines.length; i += 4) {
      const chunk = lines.slice(i, i + 4)
      slides.push({ title: shorten(group.title, 80), points: chunk.slice(0, 3).map(line => shorten(line, 145)),
        takeaway: shorten(chunk.at(-1), 160) })
    }
  }
  if (slides.length === 1) slides.unshift({ title, points: ['Fonte: ' + shorten(groups[0].title, 125)], takeaway: slides[0].points[0] })
  return { title, localNotice, slides }
}
