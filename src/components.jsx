import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Download, KeyRound, LoaderCircle, RotateCcw, X } from 'lucide-react'
import { defaults } from './domain.js'

export function Modal({ title, onClose, children }) {
  const element = useRef(null)
  useEffect(() => {
    const dialog = element.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={element} aria-label={title} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="dialog-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Chiudi"><X size={20}/></button></div>
    {children}
  </dialog>
}

export function Settings({ config, onSave, onClose }) {
  const [draft, setDraft] = useState(config)
  const field = (key, label, placeholder, secret = false) => <label className="field">
    <span>{label}</span>
    <input type={secret ? 'password' : 'text'} value={draft[key] || ''} placeholder={placeholder}
      maxLength={secret ? (key === 'accessCode' ? 256 : 512) : 150} autoComplete="off" spellCheck={false}
      onChange={event => setDraft({ ...draft, [key]: event.target.value })}/>
  </label>
  return <Modal title="Impostazioni NVIDIA" onClose={onClose}>
    <form className="settings-form" onSubmit={event => { event.preventDefault(); onSave(draft) }}>
      <p className="secondary"><KeyRound size={15}/> Per usare l’IA della classe, inserisci il codice ricevuto dal gestore. Puoi anche usare chiavi NVIDIA personali.</p>
      {field('accessCode', 'Codice classe', 'Inserisci il codice della classe', true)}
      <div className="field-grid">
        {field('visionKey', 'Chiave Vision', 'nvapi-…', true)}
        {field('textKey', 'Chiave testo', 'nvapi-…', true)}
      </div>
      <details>
        <summary>Modelli e formato Vision</summary>
        {field('visionModel', 'Modello Vision', defaults.visionModel)}
        {field('textModel', 'Modello testo', defaults.textModel)}
        <label className="field"><span>Formato immagine</span><select aria-label="Formato immagine" value={draft.visionFormat || ''} onChange={event => setDraft({ ...draft, visionFormat: event.target.value })}>
          <option value="">Predefinito del server</option><option value="image_url">URL immagine (image_url)</option><option value="inline">Immagine incorporata (HTML)</option>
        </select></label>
        <small>Questi valori si applicano quando usi chiavi personali. Il gestore configura i modelli condivisi sul server.</small>
      </details>
      <label className="check-line"><input type="checkbox" checked={Boolean(draft.remember)} onChange={event => setDraft({ ...draft, remember: event.target.checked })}/> Ricorda le credenziali su questo dispositivo</label>
      <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Annulla</button><button className="button primary" type="submit">Salva impostazioni</button></div>
    </form>
  </Modal>
}

function Formula({ tex }) {
  const ref = useRef(null)
  useEffect(() => {
    let current = true
    Promise.all([import('katex'), import('katex/contrib/mhchem'), import('katex/dist/katex.min.css')]).then(([{ default: katex }]) => {
      if (current && ref.current) katex.render(tex, ref.current, {
        displayMode: true, throwOnError: false, strict: 'ignore', trust: false, maxExpand: 150, maxSize: 30
      })
    }).catch(() => {})
    return () => { current = false }
  }, [tex])
  return <div className="formula" ref={ref}>{tex}</div>
}

function StudyBlock({ block }) {
  if (block.type === 'definition') return <p><strong>{block.term}</strong> · {block.text}</p>
  if (block.type === 'point') return <p className="study-point">{block.text}</p>
  if (block.type === 'formula') return <div><Formula tex={block.tex}/>{block.text && <p className="secondary">{block.text}</p>}</div>
  if (block.type === 'code') return <div className="code-block">{block.language && <div>{block.language}</div>}<pre><code>{block.code}</code></pre></div>
  return <p>{block.text}</p>
}

function Summary({ data }) {
  return <article className="summary-output">
    <p className="summary-intro">{data.intro}</p>
    {data.sections.map((section, index) => <section key={index}>
      <h3>{index + 1}. {section.title}</h3>
      {section.blocks.map((block, blockIndex) => <StudyBlock key={blockIndex} block={block}/>)}
      {section.subsections.map((sub, subIndex) => <section className="subsection" key={subIndex}>
        <h4>{sub.title}</h4>
        {sub.blocks.map((block, blockIndex) => <StudyBlock key={blockIndex} block={block}/>)}
      </section>)}
    </section>)}
  </article>
}

function Slideshow({ data, subject }) {
  const [index, setIndex] = useState(0)
  const slide = data.slides[index]
  return <>
    <section className="slide-frame" aria-live="polite" onKeyDown={event => {
      if (event.key === 'ArrowLeft') setIndex(value => Math.max(0, value - 1))
      if (event.key === 'ArrowRight') setIndex(value => Math.min(data.slides.length - 1, value + 1))
    }} tabIndex={0} aria-label="Carosello delle slide">
      <span className="detail-label">{subject}</span>
      <h3>{slide.title}</h3>
      <ul>{slide.points.map((point, number) => <li key={number}>{point}</li>)}</ul>
      <div className="takeaway"><strong>Da ricordare</strong><p>{slide.takeaway}</p></div>
    </section>
    <div className="slide-controls">
      <button className="button" onClick={() => setIndex(index - 1)} disabled={!index}><ArrowLeft size={16}/> Indietro</button>
      <span>Slide {index + 1} / {data.slides.length}</span>
      <button className="button" onClick={() => setIndex(index + 1)} disabled={index === data.slides.length - 1}>Avanti <ArrowRight size={16}/></button>
    </div>
  </>
}

function Quiz({ data }) {
  const [answers, setAnswers] = useState([])
  const [index, setIndex] = useState(0)
  const question = data.questions[index]
  const answer = answers[index]
  const total = data.questions.length
  const questionHeading = useRef(null)
  const started = useRef(false)
  useEffect(() => {
    if (started.current) questionHeading.current?.focus()
    started.current = true
  }, [index])
  if (!question) {
    const misses = new Map()
    data.questions.forEach((item, number) => {
      if (answers[number] !== item.answer) misses.set(item.topic, (misses.get(item.topic) || 0) + 1)
    })
    const score = answers.filter((choice, number) => choice === data.questions[number].answer).length
    return <div className="quiz-result">
      <div className="quiz-score">{score}<span> / {total}</span></div>
      <h3 ref={questionHeading} tabIndex={-1}>Quiz completato</h3>
      {misses.size ? <><p>Argomenti da ripassare</p><ul>{[...misses.entries()].sort((a, b) => b[1] - a[1]).map(([topic, count]) =>
        <li key={topic}>{topic} · {count} {count === 1 ? 'errore' : 'errori'}</li>)}</ul></> : <p>Hai risposto correttamente a tutte le domande.</p>}
      <button className="button primary" onClick={() => { setAnswers([]); setIndex(0) }}><RotateCcw size={16}/> Rifai il quiz</button>
    </div>
  }
  return <div className="quiz">
    <div className="quiz-status"><span>Domanda {index + 1} di {total}</span><span>{question.topic}</span></div>
    <progress value={answers.length} max={total} aria-label="Domande completate"/>
    <h3 ref={questionHeading} tabIndex={-1}>{question.prompt}</h3>
    <div className="quiz-options">{question.options.map((option, optionIndex) => {
      const correct = answer !== undefined && optionIndex === question.answer
      const wrong = answer === optionIndex && !correct
      return <button className={'quiz-option' + (correct ? ' correct' : wrong ? ' wrong' : '')} key={optionIndex}
        disabled={answer !== undefined} onClick={() => setAnswers(previous => previous.length === index ? [...previous, optionIndex] : previous)}>
        <span>{String.fromCharCode(65 + optionIndex)}</span>{option}{correct && <Check size={18} className="option-icon"/>}{wrong && <X size={18} className="option-icon"/>}
      </button>
    })}</div>
    {answer !== undefined && <div className={'quiz-feedback ' + (answer === question.answer ? 'positive' : 'negative')} role="status">
      <strong>{answer === question.answer ? 'Risposta corretta' : 'Risposta corretta: ' + question.options[question.answer]}</strong><p>{question.explanation}</p>
      <button className="button primary" onClick={() => setIndex(index + 1)}>{index === total - 1 ? 'Vedi il punteggio' : 'Prossima domanda'} <ArrowRight size={16}/></button>
    </div>}
  </div>
}

export function Result({ result, onClose, subject, anchor }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function download() {
    setPending(true)
    setError('')
    try {
      const { exportPdf, exportSlides } = await import('./export.js')
      if (result.kind === 'summary') await exportPdf(result.data, subject)
      else await exportSlides(result.data, subject)
    } catch {
      setError('Impossibile creare il file. Riprova.')
    } finally { setPending(false) }
  }
  const label = { summary: 'Schema riassuntivo', slides: 'Presentazione', quiz: 'Quiz interattivo' }[result.kind]
  return <section className="result panel" ref={anchor} tabIndex={-1} aria-label={label}>
    <div className="result-header">
      <div><span className="detail-label">{label}</span><h2>{result.data.title}</h2></div>
      <div className="result-actions">
        {result.kind !== 'quiz' && <button className="button primary" onClick={download} disabled={pending}>{pending ? <LoaderCircle className="spin" size={17}/> : <Download size={17}/>} Scarica {result.kind === 'summary' ? 'PDF' : 'PPTX'}</button>}
        <button className="icon-button" onClick={onClose} aria-label="Chiudi il risultato"><X size={19}/></button>
      </div>
    </div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {result.kind === 'summary' && <Summary data={result.data}/>}
    {result.kind === 'slides' && <Slideshow data={result.data} subject={subject}/>}
    {result.kind === 'quiz' && <Quiz data={result.data}/>}
  </section>
}

export function CloudSettings({ connected, currentCode, onClose, onConnect, onCreate, onRefresh, onDisconnect, onCopyLocal, pending, error }) {
  const [entered, setEntered] = useState('')
  const [visible, setVisible] = useState(false)
  return <Modal title="Libreria cloud" onClose={pending ? () => {} : onClose}>
    {connected ? <div className="settings-form">
      <p className="secondary">Conserva il tuo codice personale. Puoi usarlo per aprire gli stessi materiali su un altro dispositivo.</p>
      <label className="field"><span>Codice personale</span><input type={visible ? 'text' : 'password'} readOnly value={currentCode} onFocus={event => event.target.select()}/></label>
      <label className="check-line"><input type="checkbox" checked={visible} onChange={event => setVisible(event.target.checked)}/> Mostra il codice personale</label>
      <p className="secondary">Turso salva il testo estratto e la materia. Gli originali restano sul dispositivo che li ha caricati.</p>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="button" disabled={pending} onClick={onCopyLocal}>Copia materiali locali</button>
        <button className="button" disabled={pending} onClick={onRefresh}>Aggiorna libreria</button>
        <button className="button" disabled={pending} onClick={onDisconnect}>Torna alla libreria locale</button>
      </div>
    </div> : <form className="settings-form" onSubmit={event => { event.preventDefault(); onConnect(entered.trim()) }}>
      <p className="secondary">Crea una libreria personale con il codice classe che hai salvato nelle Impostazioni. Per aprirla su un altro dispositivo ti basterà il tuo codice personale.</p>
      <label className="field"><span>Codice personale</span><input type="password" value={entered} onChange={event => setEntered(event.target.value)} maxLength={55} autoComplete="off" spellCheck={false}/></label>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="button" disabled={pending} onClick={onCreate}>Crea libreria</button>
        <button type="submit" className="button primary" disabled={pending || entered.trim().length !== 43}>Apri libreria</button>
      </div>
    </form>}
    {pending && <p className="notice" role="status"><LoaderCircle className="spin" size={17}/> Operazione in corso…</p>}
  </Modal>
}
