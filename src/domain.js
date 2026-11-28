export const subjects = [
  ['italiano', 'Italiano', 'BookOpen', '#9860d3', 'Letteratura, grammatica e antologia'],
  ['storia', 'Storia', 'Landmark', '#db8543', 'Storia antica, medievale, moderna e contemporanea'],
  ['geografia', 'Geografia', 'Globe2', '#479a8b', 'Geografia fisica, politica ed economica'],
  ['inglese', 'Inglese', 'Languages', '#5d79d5', 'Grammatica, vocabulary, reading e letteratura inglese'],
  ['matematica', 'Matematica', 'Calculator', '#8b64dd', 'Algebra, geometria, equazioni e funzioni'],
  ['fisica', 'Fisica', 'Atom', '#4c94c9', 'Cinematica, forze, misure e laboratorio di fisica'],
  ['chimica', 'Chimica', 'FlaskConical', '#d66c94', 'Reazioni, tavola periodica, stechiometria e laboratorio di chimica'],
  ['scienze', 'Scienze della Terra e Biologia', 'Leaf', '#619950', 'Astronomia, geologia, cellule ed ecosistemi'],
  ['informatica', 'Informatica / IRC', 'Code2', '#6453cf', 'Reti e calcolatori, hardware, software, programmazione e laboratorio PC'],
  ['ttrg', 'TTRG', 'Ruler', '#568b9d', 'Disegno tecnico, CAD, proiezioni ortogonali e assonometrie'],
  ['diritto', 'Diritto ed Economia', 'Scale', '#a47c4f', 'Norme, Costituzione, economia e mercato'],
  ['religione', 'Religione', 'Church', '#b66991', 'IRC cattolica, etica, Bibbia e cultura religiosa'],
  ['motorie', 'Scienze Motorie', 'Dumbbell', '#d37453', 'Educazione fisica, anatomia sportiva e regolamenti']
].map(([id, name, icon, color, description]) => ({ id, name, icon, color, description }))

export const subjectById = Object.fromEntries(subjects.map(subject => [subject.id, subject]))
export const defaults = {
  visionModel: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  textModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
  visionFormat: 'image_url'
}
