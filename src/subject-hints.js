// Due indizi distinti e un vantaggio netto evitano di assegnare una materia
// sulla base di una sola parola, per esempio «IRC» o «forza».
const hints = {
  italiano: ['manzoni', 'dante', 'leopardi', 'petrarca', 'verga', 'romanzo', 'poetica', 'poesia', 'letteratura italiana', 'promessi sposi', 'divina commedia'],
  storia: ['impero romano', 'medioevo', 'rivoluzione francese', 'guerra mondiale', 'feudalesimo', 'paleolitico', 'neolitico', 'faraone', 'antico egitto'],
  geografia: ['latitudine', 'longitudine', 'cartografia', 'densità di popolazione', 'clima', 'geografia', 'continenti'],
  inglese: ['present simple', 'present continuous', 'past simple', 'present perfect', 'vocabulary', 'grammar', 'reading comprehension', 'irregular verbs'],
  matematica: ['equazione', 'equazioni', 'polinomio', 'monomi', 'algebra', 'geometria', 'incognita', 'parabola', 'scomposizione'],
  fisica: ['cinematica', 'accelerazione', 'velocità', 'forza peso', 'newton', 'attrito', 'energia cinetica', 'moto rettilineo'],
  chimica: ['stechiometria', 'tavola periodica', 'numero atomico', 'legame covalente', 'reazione chimica', 'massa molare', 'reagenti', 'molecole'],
  scienze: ['cellula', 'mitocondri', 'cromosomi', 'mitosi', 'fotosintesi', 'ecosistema', 'tettonica', 'magma', 'placche', 'sistema solare', 'pianeti'],
  informatica: ['algoritmo', 'programmazione', 'hardware', 'software', 'subnet', 'indirizzo ip', 'router', 'cpu', 'sistema operativo', 'linguaggio di programmazione'],
  ttrg: ['assonometria', 'proiezioni ortogonali', 'disegno tecnico', 'autocad', 'quotatura', 'cad', 'scala di riduzione'],
  diritto: ['costituzione', 'norma giuridica', 'norme giuridiche', 'parlamento', 'economia politica', 'domanda e offerta', 'mercato', 'inflazione'],
  religione: ['bibbia', 'vangelo', 'cristianesimo', 'gesù', 'antico testamento', 'chiesa cattolica', 'sacramenti'],
  motorie: ['pallavolo', 'pallacanestro', 'sport', 'educazione fisica', 'allenamento', 'riscaldamento', 'pallone', 'atletica']
}
const normalize = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')

export function suggestSubject(name, text) {
  const words = ' ' + normalize(name + ' ' + text) + ' '
  const scores = Object.entries(hints).map(([subject, terms]) => ({
    subject, score: terms.filter(term => words.includes(' ' + normalize(term) + ' ')).length
  })).sort((a, b) => b.score - a.score)
  const [first, second] = scores
  return first.score >= 2 && first.score - second.score >= 2 ? first.subject : null
}
