const sampleText = `Algoritmi di ricerca
La ricerca lineare controlla gli elementi uno alla volta. Funziona anche su sequenze non ordinate. Si ferma alla prima corrispondenza; se arriva in fondo restituisce -1. Nel caso peggiore esegue n confronti, nel migliore un solo confronto: O(n) e O(1).
La ricerca binaria richiede una sequenza ordinata. Si confronta il valore cercato con l'elemento centrale. Se è minore, si continua nella metà sinistra; se è maggiore, nella metà destra. Quando i limiti si incrociano, il valore è assente. Per scegliere l'indice centrale si usa (sinistra + destra) // 2. I limiti vengono aggiornati a centro - 1 o centro + 1. Il caso peggiore richiede O(log n) confronti. La variante iterativa usa spazio aggiuntivo O(1).
Esempio: per cercare 14 in [3, 7, 10, 14, 19], si comincia da 10. La nuova metà contiene 14 e 19. Il nuovo centro è 14, quindi l'indice è 3, contando da zero. Una lista vuota restituisce -1. Con valori duplicati la ricerca binaria standard non garantisce di trovare la prima occorrenza.`

export function makeDemo() {
  return {
    id: 'demo-ricerca', subject: 'informatica', name: 'Algoritmi di ricerca.txt', title: 'Algoritmi di ricerca',
    topics: ['Ricerca lineare', 'Ricerca binaria', 'Complessità'], date: Date.now(), ext: 'txt',
    text: sampleText, source: new Blob([sampleText], { type: 'text/plain' }), demo: true
  }
}

const python = `def ricerca_binaria(lista, valore):
    sinistra, destra = 0, len(lista) - 1
    while sinistra <= destra:
        centro = (sinistra + destra) // 2
        if lista[centro] == valore:
            return centro
        if lista[centro] < valore:
            sinistra = centro + 1
        else:
            destra = centro - 1
    return -1`

const groups = [
  {
    title: 'Ricerca lineare', blocks: [
      { type: 'definition', term: 'Scansione', text: 'Controllo degli elementi in ordine fino alla prima corrispondenza.' },
      { type: 'point', text: 'Funziona anche su sequenze non ordinate. Se il valore manca, restituisce −1.' }
    ], slide: { title: 'Ricerca lineare', points: ['Scorri i valori uno alla volta.', 'Fermati appena trovi la prima corrispondenza.'], takeaway: 'Funziona anche senza ordinamento.' }
  },
  {
    title: 'Ricerca binaria', blocks: [
      { type: 'definition', term: 'Dimezzamento', text: 'Confronta con l’elemento centrale e conserva soltanto la metà che può contenere il valore.' },
      { type: 'point', text: 'Richiede che la sequenza sia ordinata.' }
    ], subsections: [{ title: 'Implementazione iterativa', blocks: [{ type: 'code', language: 'Python', code: python }] }],
    slide: { title: 'Ricerca binaria', points: ['Parti da una sequenza ordinata.', 'Confronta con il centro.', 'Cerca nella metà pertinente.'], takeaway: 'A ogni confronto si riduce l’intervallo di ricerca.' }
  },
  {
    title: 'Complessità', blocks: [
      { type: 'formula', tex: 'O(n)\\quad\\text{vs.}\\quad O(\\log_2 n)', text: 'Nel caso peggiore: ricerca lineare e ricerca binaria.' },
      { type: 'point', text: 'La ricerca binaria iterativa usa spazio aggiuntivo costante.' }
    ], slide: { title: 'Complessità', points: ['Lineare: O(n) nel caso peggiore.', 'Binaria: O(log n) nel caso peggiore.'], takeaway: 'Dimezzare riduce il numero di confronti.' }
  }
]

const quizRows = [
  ['Ricerca lineare', 'La ricerca lineare funziona su una lista non ordinata.', ['Vero', 'Falso'], 0, 'Il controllo sequenziale confronta ogni elemento con il valore cercato, indipendentemente dall’ordine.'],
  ['Ricerca binaria', 'Che cosa richiede la ricerca binaria?', ['Una lista ordinata', 'Valori tutti negativi', 'Una lista di lunghezza pari', 'Valori senza duplicati'], 0, 'L’ordinamento permette di scartare con certezza una delle due metà.'],
  ['Complessità', 'Qual è il caso peggiore della ricerca lineare?', ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'], 2, 'Se il valore è assente o in ultima posizione bisogna confrontare tutti gli n elementi.'],
  ['Ricerca binaria', 'Se il valore cercato è minore del centro, dove si cerca?', ['Nella metà destra', 'Nella metà sinistra', 'Di nuovo nell’intera lista', 'Soltanto all’ultimo indice'], 1, 'In una lista crescente tutti i valori a destra del centro sono maggiori o uguali al centro.'],
  ['Ricerca lineare', 'Cosa restituisce l’algoritmo di esempio se il valore è assente?', ['0', '1', 'n', '−1'], 3, 'Negli appunti −1 è il valore convenzionale che segnala che l’elemento manca.'],
  ['Ricerca binaria', 'La ricerca binaria standard trova sempre la prima occorrenza.', ['Vero', 'Falso'], 1, 'Si ferma al primo centro che corrisponde. Un duplicato con indice minore può esistere.'],
  ['Complessità', 'Quanto spazio aggiuntivo usa la versione iterativa della ricerca binaria?', ['O(n²)', 'O(n)', 'O(1)', 'O(log n)'], 2, 'I limiti e il centro occupano un numero fisso di variabili.'],
  ['Ricerca lineare', 'La ricerca lineare si ferma alla prima corrispondenza.', ['Vero', 'Falso'], 0, 'L’algoritmo restituisce immediatamente l’indice del primo elemento uguale al valore cercato.'],
  ['Ricerca binaria', 'Cercando 14 in [3, 7, 10, 14, 19], qual è il primo centro?', ['3', '7', '10', '14'], 2, 'Il centro tra gli indici 0 e 4 è l’indice 2, che contiene il valore 10.'],
  ['Complessità', 'Qual è il caso peggiore della ricerca binaria?', ['O(n)', 'O(log n)', 'O(1)', 'O(n log n)'], 1, 'Il numero di elementi si dimezza a ogni confronto, quindi il numero di passi cresce in modo logaritmico.'],
  ['Ricerca lineare', 'Su una lista di quattro elementi con il valore in fondo, quanti confronti servono?', ['1', '2', '3', '4'], 3, 'La ricerca lineare raggiunge l’ultimo elemento soltanto dopo aver controllato i tre precedenti.'],
  ['Ricerca binaria', 'Se il centro vale meno del valore cercato, come cambia il limite sinistro?', ['Diventa centro + 1', 'Diventa centro − 1', 'Ritorna a zero', 'Rimane sempre fisso'], 0, 'Il centro e tutta la parte a sinistra possono essere scartati.'],
  ['Complessità', 'Nel caso migliore la ricerca lineare usa un solo confronto.', ['Vero', 'Falso'], 0, 'Se la prima posizione contiene il valore cercato, il controllo termina subito.'],
  ['Ricerca lineare', 'Cosa succede se la lista è vuota?', ['Il primo valore vale zero', 'Si restituisce −1', 'Si usa l’indice 1', 'Si forza una corrispondenza'], 1, 'Con una lista vuota non ci sono elementi da verificare.'],
  ['Complessità', 'Raddoppiando n, come cresce il numero di confronti nel caso peggiore della ricerca binaria?', ['Circa un confronto in più', 'Si dimezza', 'Raddoppia', 'Aumenta di n'], 0, 'Il logaritmo in base due di 2n vale 1 + log₂(n).']
]

export function demoOutput(kind, count, focus) {
  const chosen = focus.length ? groups.filter(group => focus.includes(group.title)) : groups
  const title = focus.length === 1 ? focus[0] : 'Algoritmi di ricerca'
  const intro = 'I concetti essenziali per trovare un valore in una sequenza di dati.'
  if (kind === 'summary') return { title, intro, sections: chosen.map(({ slide, ...section }) => ({ subsections: [], ...section })) }
  if (kind === 'slides') return { title, slides: [
    { title, points: chosen.map(group => group.title), takeaway: 'Studia la strategia, poi prova con un esempio.' },
    ...chosen.map(group => group.slide)
  ] }
  const rows = focus.length ? quizRows.filter(([topic]) => focus.includes(topic)) : quizRows
  if (rows.length < count) throw new Error('L’esempio ha 5 domande per argomento. Riduci il numero o seleziona più argomenti.')
  return { title, questions: rows.slice(0, count).map(([topic, prompt, options, answer, explanation]) =>
    ({ type: options.length === 2 ? 'boolean' : 'multiple', topic, prompt, options, answer, explanation })) }
}
