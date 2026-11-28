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

const sentenceReader = new Intl.Segmenter('it', { granularity: 'sentence' })
const termPattern = /[\p{L}][\p{L}\p{M}'’-]*/gu
const isQuizTerm = word => word.length >= 4 && word.length <= 40 && !common.has(fold(word))

function quizSentences(lines) {
  const paragraphs = lines.join('\n').replace(/(\p{L})-\n(?=\p{Ll})/gu, '$1')
  const sentences = Array.from(sentenceReader.segment(paragraphs.replace(/\n+/g, ' ')), item => item.segment.trim())
  // Use both complete sentences and OCR lines. A long sentence can supply multiple short excerpts.
  return [...new Set([...sentences, ...lines])].flatMap(line => {
    const fragments = []
    let rest = line
    while (rest.length > 205) {
      const boundary = rest.lastIndexOf(' ', 205)
      if (boundary < 24) break
      fragments.push(rest.slice(0, boundary))
      rest = rest.slice(boundary + 1).trimStart()
    }
    if (rest.length >= 24 && rest.length <= 205) fragments.push(rest)
    return fragments
  })
}

function makeQuiz(groups, count) {
  const sources = groups.map(group => ({
    topic: shorten(group.title, 100),
    lines: sample(quizSentences(group.lines), 35)
  }))
  const vocabulary = new Map(sources.flatMap(source => source.lines.flatMap(words))
    .filter(isQuizTerm).map(word => [fold(word), word]))
  const entries = []
  const seen = new Set()
  for (let i = 0; i < 35; i++) {
    for (const { lines, topic } of sources) {
      const line = lines[i]
      if (!line || seen.has(fold(line))) continue
      seen.add(fold(line))
      const terms = [...new Map([...line.matchAll(termPattern)].filter(match => isQuizTerm(match[0]))
        .map(match => [fold(match[0]), match])).values()].sort((a, b) => b[0].length - a[0].length)
      if (terms.length) entries.push({ line, topic, terms })
    }
  }
  const questions = []
  const prompts = new Set()
  for (let round = 0; round < 3 && questions.length < count; round++) {
    for (const { line, topic, terms } of entries) {
      const match = terms[round]
      if (!match) continue
      const term = match[0]
      const gap = line.slice(0, match.index) + '_____' + line.slice(match.index + term.length)
      if (prompts.has(fold(gap))) continue
      const index = questions.length
      const alternatives = []
      const lineTerms = new Set(words(fold(line)))
      for (const [key, word] of vocabulary) {
        if (key !== fold(term) && !lineTerms.has(key)) alternatives.push(word)
        if (alternatives.length === 3) break
      }
      const explanation = 'Nel materiale si legge: «' + line + '»'
      if (index % 3 === 1 || alternatives.length < 3) {
        const exact = index % 2 === 0 || !alternatives.length
        const proposed = exact ? term : alternatives[0]
        questions.push({ type: 'boolean', prompt: 'Nel testo «' + gap + '» la parola mancante è «' + proposed + '».',
          options: ['Vero', 'Falso'], answer: exact ? 0 : 1, explanation, topic })
      } else {
        const answer = index % 4
        alternatives.splice(answer, 0, term)
        questions.push({ type: 'multiple', prompt: 'Completa la frase della fonte: «' + gap + '»',
          options: alternatives, answer, explanation, topic })
      }
      prompts.add(fold(gap))
      if (questions.length === count) break
    }
  }
  if (!questions.length) throw new Error('Il testo selezionato è troppo breve per un quiz. Aggiungi un altro materiale o amplia gli argomenti.')
  return questions
}

export function localStudy({ materials, focus, kind, count }) {
  const groups = excerpts(materials, focus)
  const title = shorten(focus.join(', ') || (groups.length === 1 ? groups[0].title : 'Ripasso dei materiali selezionati'), 100)
  const localNotice = 'Preparato sul dispositivo dagli estratti dei file selezionati.'
  if (kind === 'quiz') {
    const questions = makeQuiz(groups, count)
    const limit = questions.length < count ? ' Il testo consente ' + questions.length + ' domande sulle ' + count + ' richieste.' : ''
    return { title, localNotice: localNotice + limit, questions }
  }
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
      slides.push({ title: group.title, points: chunk.slice(0, 3).map(line => shorten(line, 125)),
        takeaway: shorten(chunk.at(-1), 160) })
    }
  }
  if (slides.length === 1) slides.unshift({ title: shorten(title, 80), points: ['Fonte: ' + shorten(groups[0].title, 125)], takeaway: slides[0].takeaway })
  return { title, localNotice, slides }
}
