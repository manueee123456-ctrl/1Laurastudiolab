import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine, ArrowRight, Atom, BookOpen, BookOpenCheck, Calculator, Check, Church, CircleAlert, CircleHelp, Code2,
  Dumbbell, FileImage, FileText, FlaskConical, FolderOpen, Globe2, House, Landmark, Languages, Layers3, LayoutDashboard,
  Leaf, LoaderCircle, Moon, PanelLeftClose, PanelLeftOpen, Presentation, Ruler, Scale, LogOut, RefreshCw, KeyRound, Sparkles, Sun, UploadCloud, X
} from 'lucide-react'
import { subjects, subjectById } from './domain.js'
import { Modal, Result } from './components.jsx'
import { downloadOriginal, generateStudy } from './study-client.js'
import { addCloudMaterial, cloudMaterials, cloudRequest, cloudText, deleteCloudMaterial, downloadCloudOriginal, hydrateMaterials } from './cloud.js'

const icons = { Atom, BookOpen, Calculator, Church, Code2, Dumbbell, FlaskConical, Globe2, Landmark, Languages, Leaf, Ruler, Scale }
const formats = '.jpg,.jpeg,.png,.webp,.pdf,.txt,.docx,.pptx'
const generators = [
  { kind: 'summary', title: 'Documento di studio', description: 'Definizioni, formule e concetti chiave.', icon: FileText, tone: 'purple' },
  { kind: 'slides', title: 'Presentazione', description: 'Ripassa con slide da sfogliare.', icon: Presentation, tone: 'blue' },
  { kind: 'quiz', title: 'Quiz', description: 'Mettiti alla prova e scopri cosa ripassare.', icon: CircleHelp, tone: 'peach' }
]
const sortMaterials = files => [...files].sort((a, b) => b.date - a.date)
const materialCount = count => count === 1 ? '1 materiale' : count + ' materiali'
function local(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
function putLocal(key, value) {
  if (value === undefined) localStorage.removeItem(key)
  else localStorage.setItem(key, JSON.stringify(value))
}
function fileSize(bytes) {
  if (!bytes) return '—'
  return bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1024 / 1024).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' MB'
}

function SubjectSymbol({ subject, size = 17 }) {
  const Icon = subject ? icons[subject.icon] : LayoutDashboard
  return <span className="subject-symbol" style={subject ? { '--subject-color': subject.color } : undefined}><Icon size={size}/></span>
}

function Logo() {
  return <span className="brand"><span className="brand-icon"><BookOpenCheck size={21} strokeWidth={2.2}/></span><span>Studio<span>Lab</span></span></span>
}

function Sidebar({ current, materials, navigate, mobile, disabled }) {
  return <aside className={'sidebar' + (mobile ? ' mobile-open' : '')} id="subject-navigation">
    <div className="sidebar-brand"><Logo/></div>
    <nav aria-label="Materie">
      <button disabled={disabled} className={'nav-item home-nav' + (current === 'home' ? ' selected' : '')} aria-current={current === 'home' ? 'page' : undefined} onClick={() => navigate('home')}>
        <House size={17}/><span>Panoramica</span>
      </button>
      <div className="nav-caption">Materie</div>
      {subjects.map(item => {
        const count = materials.filter(file => file.subject === item.id).length
        return <button disabled={disabled} key={item.id} aria-current={current === item.id ? 'page' : undefined} onClick={() => navigate(item.id)}
          className={'nav-item' + (current === item.id ? ' selected' : '')}>
          <SubjectSymbol subject={item} size={15}/><span>{item.name}</span><small>{count}</small>
        </button>
      })}
    </nav>
    <div className="sidebar-footer"><Layers3 size={15}/> {materials.length === 1 ? '1 materiale archiviato' : materials.length + ' materiali archiviati'}</div>
  </aside>
}

function Upload({ onFiles, busy, inputRef }) {
  const [drag, setDrag] = useState(false)
  const depth = useRef(0)
  const fileDrag = event => Array.from(event.dataTransfer.types).includes('Files')
  return <div className={'upload' + (drag ? ' dragging' : '')}
    onDragEnter={event => { if (fileDrag(event)) { event.preventDefault(); depth.current++; if (!busy) setDrag(true) } }}
    onDragOver={event => { if (fileDrag(event)) { event.preventDefault(); event.dataTransfer.dropEffect = busy ? 'none' : 'copy' } }}
    onDragLeave={event => { if (!depth.current) return; event.preventDefault(); depth.current--; if (!depth.current) setDrag(false) }}
    onDrop={event => { event.preventDefault(); depth.current = 0; setDrag(false); if (!busy) onFiles([...event.dataTransfer.files]) }}>
    <input type="file" accept={formats} multiple ref={inputRef} hidden onChange={event => {
      const files = [...event.target.files]
      event.target.value = ''
      onFiles(files)
    }}/>
    <span className="upload-icon"><UploadCloud size={29} strokeWidth={1.7}/></span>
    <h2>Carica i tuoi materiali</h2>
    <p>Trascina qui foto, documenti e presentazioni</p>
    <button className="button primary" onClick={() => inputRef.current?.click()} disabled={busy}><UploadCloud size={17}/> Scegli file</button>
    <small>JPG, PNG, WebP, PDF, DOCX, TXT, PPTX · max 30 MB per file</small>
  </div>
}

function JobQueue({ jobs, active, onRetry, onChoose, onDismiss }) {
  if (!jobs.length) return null
  return <section className="job-queue panel" aria-label="Stato importazione">
    <div className="section-row"><h2>Importazione</h2>{!active && jobs.some(job => job.status !== 'choose') && <button className="icon-button" onClick={onDismiss} aria-label="Chiudi il riepilogo"><X size={18}/></button>}</div>
    <ul aria-live="polite">{jobs.map(job => <li key={job.id} className={'job-row ' + job.status}>
      {job.status === 'running' ? <LoaderCircle className="spin" size={17}/> : job.status === 'done' ? <Check size={17}/> : job.status === 'error' ? <CircleAlert size={17}/> : <FileText size={17}/>}
      <div><strong>{job.file.name}</strong><p>{job.message}</p>
        {job.status === 'choose' && <label className="field job-subject">Materia per {job.file.name}
          <select value="" disabled={active} onChange={event => onChoose(job, event.target.value)}>
            <option value="" disabled>Scegli la materia per salvare</option>
            {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}</div>
      {job.status === 'error' && <button className="button small" disabled={active} onClick={() => onRetry(job)}>Riprova</button>}
    </li>)}</ul>
  </section>
}

function MaterialList({ files, subject, selection, onSelect, openFile, blocked }) {
  return <section className="materials" aria-label="Materiali">
    <div className="section-row"><div><h2>{subject ? 'Materiali della materia' : 'Materiali della classe'}</h2><p className="secondary">{materialCount(files.length)}</p></div>
      {subject && files.length > 0 && <button className="button small" disabled={blocked} onClick={() => onSelect(selection.size === files.length ? new Set() : new Set(files.map(file => file.id)))}>
        {selection.size === files.length ? 'Deseleziona tutti' : 'Seleziona tutti'}
      </button>}
    </div>
    {!files.length ? <div className="empty panel">
        <span className="empty-icon"><FolderOpen size={26} strokeWidth={1.7}/></span>
        <h3>{subject ? 'Questa materia è ancora vuota' : 'La libreria della classe è ancora vuota'}</h3>
        <p>Carica un file. StudioLab individuerà la materia e lo archivierà.</p>

      </div> :
      <ul className="files panel">{files.map(file => {
        const item = subjectById[file.subject]
        const Type = ['jpg', 'jpeg', 'png', 'webp'].includes(file.ext) ? FileImage : file.ext === 'pptx' ? Presentation : FileText
        return <li key={file.id} className="file-row">
          {subject && <input type="checkbox" checked={selection.has(file.id)} aria-label={'Seleziona ' + file.name} disabled={blocked} onChange={event => {
            const next = new Set(selection)
            if (event.target.checked) next.add(file.id)
            else next.delete(file.id)
            onSelect(next)
          }}/>}
          <button className="file-open" onClick={() => openFile(file)}>
            <span className="file-icon"><Type size={20}/></span>
            <span className="file-content"><strong>{file.title}</strong><small>{file.name} · {fileSize(file.source?.size ?? file.size)}</small></span>
          </button>
          {!subject && <span className="subject-tag"><SubjectSymbol subject={item} size={13}/>{item?.name}</span>}
          {file.review && <span className="review-tag"><CircleAlert size={13}/> Da confermare</span>}
          <button className="icon-button file-arrow" onClick={() => openFile(file)} aria-label={'Apri ' + file.name}><ArrowRight size={17}/></button>
        </li>
      })}</ul>}
  </section>
}

function GeneratorPanel({ files, scope, setScope, selection, focus, setFocus, count, setCount, generate, busy, blocked, error, useLocal }) {
  const inScope = scope === 'all' ? files : files.filter(file => selection.has(file.id))
  const topicsByName = new Map()
  for (const file of inScope) {
    for (const topic of file.topics) {
      const key = topic.toLocaleLowerCase('it')
      if (!topicsByName.has(key)) topicsByName.set(key, topic)
    }
  }
  const topics = [...topicsByName.values()].sort((a, b) => a.localeCompare(b, 'it'))
  const chosen = focus.filter(topic => topics.includes(topic))
  return <section className="study-tools" aria-label="Strumenti di studio">
    <div className="section-heading"><span className="tool-title-icon"><Sparkles size={18}/></span><div><h2>Crea materiale di studio</h2><p className="secondary">Scegli cosa vuoi ripassare.</p></div></div>
    <div className="scope panel">
      <div className="scope-top"><div className="segmented" aria-label="Perimetro dei materiali">
        <button aria-pressed={scope === 'all'} disabled={blocked} onClick={() => setScope('all')}>Tutti i file</button>
        <button aria-pressed={scope === 'selected'} disabled={blocked} onClick={() => setScope('selected')}>File selezionati ({selection.size})</button>
      </div><span className="secondary">{materialCount(inScope.length)}</span></div>
      {topics.length > 0 && <details>
        <summary>Filtra per argomento{chosen.length ? ' (' + chosen.length + ')' : ''}</summary>
        <div className="topic-filter">{topics.map(topic => <label key={topic} className="topic-choice">
          <input type="checkbox" checked={chosen.includes(topic)} disabled={blocked || (chosen.length >= 30 && !chosen.includes(topic))}
            onChange={event => setFocus(event.target.checked ? [...chosen, topic] : chosen.filter(item => item !== topic))}/>{topic}
        </label>)}</div>
      </details>}
    </div>
    <div className="generator-grid">{generators.map(({ kind, title, description, icon: Icon, tone }) => <div className="generator panel" key={kind}>
      <div className={'generator-icon ' + tone}><Icon size={24}/></div>
      <h3>{title}</h3><p>{description}</p>
      {kind === 'quiz' && <label className="quiz-count"><span>Domande</span><select aria-label="Numero di domande" value={count} onChange={event => setCount(Number(event.target.value))} disabled={blocked}>
        {[5, 10, 15].map(number => <option key={number} value={number}>{number}</option>)}
      </select></label>}
      <button className="button generator-button" disabled={!inScope.length || blocked} onClick={() => generate(kind, inScope, chosen)}>
        {busy?.kind === kind ? <LoaderCircle className="spin" size={16}/> : <Sparkles size={16}/>} {busy?.kind === kind ? 'Generazione…' : 'Genera ' + (kind === 'summary' ? 'schema' : kind === 'slides' ? 'slide' : 'quiz')}
      </button>
    </div>)}</div>
    {busy && <p className="notice" role="status"><LoaderCircle className="spin" size={18}/> {busy.message}
      {busy.canUseLocal && <button className="button small" onClick={useLocal}>Usa gli estratti subito</button>}</p>}
    {error && <p className="notice error" role="alert"><CircleAlert size={18}/> {error}</p>}
  </section>
}

function FileDetail({ file, close, move, remove, accessCode }) {
  const [subject, setSubject] = useState(file.subject)
  const [confirm, setConfirm] = useState(false)
  const [text, setText] = useState(file.text || '')
  const [textError, setTextError] = useState('')
  const [downloading, setDownloading] = useState(false)
  useEffect(() => {
    let live = true
    cloudText(accessCode, file).then(value => { if (live) setText(value.text) })
      .catch(failure => { if (live) setTextError(failure.message) })
    return () => { live = false }
  }, [accessCode, file])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function change(callback) {
    setError('')
    setPending(true)
    try { await callback() }
    catch { setError('Impossibile aggiornare la libreria sul dispositivo.'); setPending(false) }
  }
  return <Modal title={file.title} onClose={close}>
    <p className="secondary file-detail-name">{file.name} · {fileSize(file.source?.size ?? file.size)}</p>
    {(file.warning || file.review) && <p className="notice"><CircleAlert size={16}/> {file.warning || file.reason || 'Verifica la materia rilevata.'}</p>}
    <div className="topic-tags">{file.topics.map((topic, index) => <span key={index}>{topic}</span>)}</div>
    <div className="move-box">
      <label className="field"><span>Materia</span><select aria-label="Materia" value={subject} onChange={event => setSubject(event.target.value)}>
        {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <button className="button" disabled={pending || (subject === file.subject && !file.review)} onClick={() => change(() => move(file, subject))}>
        {file.subject === subject ? 'Conferma materia' : 'Sposta file'}
      </button>
    </div>
    <details className="transcription"><summary>Testo estratto</summary><pre>{textError || text || 'Caricamento del testo…'}</pre></details>
    {error && <p className="notice error" role="alert">{error}</p>}
    {confirm && <p className="notice" role="status">Vuoi eliminare questo file per tutta la classe?</p>}
    <div className="dialog-actions">
      <button className="button danger" disabled={pending} onClick={() => confirm ? change(() => remove(file)) : setConfirm(true)}>{confirm ? 'Conferma eliminazione' : 'Elimina'}</button>
      <button className="button primary" disabled={downloading || pending} onClick={async () => {
        setError('')
        setDownloading(true)
        try { downloadOriginal(await downloadCloudOriginal(accessCode, file)) }
        catch (failure) { setError(failure.message) }
        finally { setDownloading(false) }
      }}>{downloading ? <LoaderCircle className="spin" size={17}/> : <ArrowDownToLine size={17}/>} Scarica originale</button>
    </div>
  </Modal>
}

function savedClassCode() {
  try { return sessionStorage.getItem('studiolab-class') || '' } catch { return '' }
}

function ClassEntry({ pending, error, enter }) {
  const [code, setCode] = useState('')
  return <main className="class-entry">
    <section className="panel class-entry-card">
      <Logo/>
      <h1>Accedi allo spazio di studio</h1>
      <p className="secondary">Inserisci il codice classe per aprire la libreria condivisa.</p>
      <form className="settings-form" onSubmit={event => { event.preventDefault(); enter(code.trim()) }}>
        <label className="field">
          <span>Codice classe</span>
          <input type="password" value={code} onChange={event => setCode(event.target.value)} maxLength={256} disabled={pending} required autoFocus autoComplete="off"/>
        </label>
        {error && <p className="notice error" role="alert">{error}</p>}
        <button className="button primary" type="submit" disabled={!code.trim() || pending}>
          {pending ? <LoaderCircle className="spin" size={17}/> : <KeyRound size={17}/>}
          {pending ? 'Verifica in corso…' : 'Entra in StudioLab'}
        </button>
      </form>
    </section>
  </main>
}

export default function App() {
  const [current, setCurrent] = useState('home')
  const [materials, setMaterials] = useState([])

  const [theme, setTheme] = useState(() => local('studiolab-theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const [accessCode, setAccessCode] = useState('')
  const [entryError, setEntryError] = useState('')
  const [entering, setEntering] = useState(() => Boolean(savedClassCode()))
  const [refreshing, setRefreshing] = useState(false)
  const entryLock = useRef(false)
  const [mobile, setMobile] = useState(false)
  const [detail, setDetail] = useState(null)
  const [jobs, setJobs] = useState([])
  const [uploading, setUploading] = useState(false)

  const [scope, setScope] = useState('all')
  const [selection, setSelection] = useState(new Set())
  const [focus, setFocus] = useState([])
  const [count, setCount] = useState(5)
  const [busy, setBusy] = useState(null)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [generationError, setGenerationError] = useState('')
  const inputRef = useRef(null)
  const resultRef = useRef(null)
  const uploadLock = useRef(false)
  const generationLock = useRef(false)
  const generationRequest = useRef(null)
  const subject = subjectById[current]
  const shown = subject ? materials.filter(file => file.subject === current) : materials

  useEffect(() => {
    const saved = savedClassCode()
    if (saved) enterClass(saved)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#151322' : '#f8f7fc'
    try { putLocal('studiolab-theme', theme) } catch { /* private browsing */ }
  }, [theme])
  useEffect(() => {
    if (!result) return
    resultRef.current?.focus({ preventScroll: true })
    resultRef.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }, [result])
  useEffect(() => {
    const preventDrop = event => {
      if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventDrop)
    window.addEventListener('drop', preventDrop)
    return () => { window.removeEventListener('dragover', preventDrop); window.removeEventListener('drop', preventDrop) }
  }, [])

  function navigate(page) {
    setMobile(false)
    if (page === current) return
    setCurrent(page)
    setScope('all')
    setSelection(new Set())
    setFocus([])
    setResult(null)
    setGenerationError('')
    setError('')
    setStatus('')
    window.scrollTo({ top: 0 })
  }
  function selectFiles(ids) {
    setSelection(ids)
    setScope('selected')
    setFocus([])
  }
  async function enterClass(code) {
    if (entryLock.current) return
    entryLock.current = true
    setEntering(true)
    setEntryError('')
    try {
      const files = await cloudMaterials(code)
      try { sessionStorage.setItem('studiolab-class', code) } catch { /* current page can still use the code */ }
      setMaterials(sortMaterials(files))
      setAccessCode(code)
    } catch (failure) {
      if (failure.status === 401) {
        try { sessionStorage.removeItem('studiolab-class') } catch { /* storage unavailable */ }
      }
      setEntryError(failure.message)
    }
    finally { entryLock.current = false; setEntering(false) }
  }

  function leaveClass() {
    try { sessionStorage.removeItem('studiolab-class') } catch { /* storage unavailable */ }
    setEntryError('')
    setAccessCode('')
    setMaterials([])
    setCurrent('home')
    setScope('all')
    setSelection(new Set())
    setFocus([])
    setResult(null)
    setDetail(null)
    setJobs([])
    setStatus('')
    setError('')
    setGenerationError('')
  }

  async function refreshLibrary() {
    setRefreshing(true)
    setError('')
    try {
      const files = await cloudMaterials(accessCode)
      const available = new Set(files.map(file => file.id))
      setMaterials(sortMaterials(files))
      setSelection(previous => new Set([...previous].filter(id => available.has(id))))
      setFocus([])
    } catch (failure) { setError(failure.message) }
    finally { setRefreshing(false) }
  }

  async function processFiles(newJobs, retry = false) {
    if (uploadLock.current || refreshing || !newJobs.length) return
    uploadLock.current = true
    setUploading(true)
    setStatus('')
    const updateJob = (id, update) => setJobs(items => items.map(item => item.id === id ? { ...item, ...update } : item))
    if (retry) updateJob(newJobs[0].id, { status: 'queued', message: 'In coda' })
    else setJobs(items => [...items.filter(item => item.status !== 'done'), ...newJobs])
    try {
      const { importMaterial } = await import('./extract.js')
      for (const job of newJobs) {
        const report = message => updateJob(job.id, { status: 'running', message })
        try {
          const material = job.draft || { ...await importMaterial(job.file, { accessCode }, report), id: job.id }
          if (!material.subject) {
            updateJob(job.id, { status: 'choose', draft: material, message: 'Testo estratto. La classificazione automatica non è disponibile. Scegli la materia per salvare il file.' })
            continue
          }
          updateJob(job.id, { draft: material })
          report('Salvataggio in ' + subjectById[material.subject].name + '…')
          await addCloudMaterial(accessCode, material, report)
          const { source, ...saved } = material
          setMaterials(previous => sortMaterials([...previous.filter(file => file.id !== saved.id), { ...saved, size: source.size }]))
          updateJob(job.id, { status: 'done', draft: undefined, message: 'Salvataggio completato · ' + subjectById[material.subject].name + (material.review ? ' · Da confermare' : '') })
        } catch (failure) {
          updateJob(job.id, { status: 'error', message: failure.message || 'Impossibile leggere il file.' })
        }
      }
    } catch {
      for (const job of newJobs) updateJob(job.id, { status: 'error', message: 'Impossibile caricare gli strumenti di lettura. Riprova.' })
    } finally {
      setUploading(false)
      uploadLock.current = false
    }
  }

  async function generate(kind, inScope, chosen) {
    if (generationLock.current) return
    generationLock.current = true
    setResult(null)
    setGenerationError('')
    setStatus('')
    setBusy({ kind, message: 'Preparazione delle fonti…' })
    try {
      const sources = await hydrateMaterials(accessCode, inScope)
      const controller = new AbortController()
      generationRequest.current = controller
      const report = message => setBusy({ kind, message,
        canUseLocal: kind === 'summary' && !controller.signal.aborted && message !== 'Preparazione dagli appunti sul dispositivo…' })
      const data = await generateStudy({
        materials: sources, subject: current,
        focus: chosen, kind, count, config: { accessCode }, report, signal: controller.signal
      })
      setResult({ kind, data })
    } catch (failure) {
      if (failure.status === 401) {
        leaveClass()
        setEntryError('Inserisci di nuovo il codice classe per accedere ai materiali.')
      } else setGenerationError(failure.message || 'Impossibile generare il contenuto.')
    } finally {
      generationRequest.current = null
      setBusy(null)
      generationLock.current = false
    }
  }

  async function move(file, target) {
    const updated = { ...file, subject: target, review: false, reason: '' }
    await cloudRequest('move', { code: accessCode, id: file.id, subject: target })
    setMaterials(previous => previous.map(item => item.id === file.id ? updated : item))
    setSelection(previous => new Set([...previous].filter(id => id !== file.id)))
    setFocus([])
    setStatus('Materiale archiviato in ' + subjectById[target].name + '.')
    setDetail(null)
  }

  async function remove(file) {
    await deleteCloudMaterial(accessCode, file.id)
    setMaterials(previous => previous.filter(item => item.id !== file.id))
    setSelection(previous => new Set([...previous].filter(id => id !== file.id)))
    setFocus([])
    setDetail(null)
    setStatus('Materiale eliminato.')
  }

  if (!accessCode) return <ClassEntry pending={entering} error={entryError} enter={enterClass}/>
  const working = uploading || Boolean(busy) || refreshing

  return <div className="app-shell">
    {mobile && <button className="sidebar-overlay" aria-label="Chiudi le materie" onClick={() => setMobile(false)}/>}
    <Sidebar current={current} materials={materials} navigate={navigate} mobile={mobile} disabled={Boolean(busy)}/>
    <div className="workspace">
      <header className="topbar">
        <div className="breadcrumb">
          <button aria-expanded={mobile} aria-controls="subject-navigation" className="icon-button menu-toggle" onClick={() => setMobile(!mobile)} aria-label={mobile ? 'Chiudi le materie' : 'Apri le materie'}>{mobile ? <PanelLeftClose size={22}/> : <PanelLeftOpen size={22}/>}</button>
          <span className="crumb-home">Spazio di studio</span><span className="crumb-separator">/</span><strong>{subject?.name || 'Panoramica'}</strong>
        </div>
        <div className="top-actions">
          <button className="button settings-button" disabled={working} onClick={refreshLibrary} aria-label="Aggiorna libreria"><RefreshCw className={refreshing ? 'spin' : undefined} size={17}/><span>Aggiorna</span></button>
          <button className="icon-button theme-button" title={theme === 'dark' ? 'Tema chiaro' : 'Tema scuro'} aria-label={theme === 'dark' ? 'Attiva tema chiaro' : 'Attiva tema scuro'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? <Sun size={19}/> : <Moon size={18}/>}</button>
          <button className="button settings-button" disabled={working} onClick={leaveClass} aria-label="Esci dalla classe"><LogOut size={17}/><span>Esci</span></button>
        </div>
      </header>
      <main className="content">
        <section className="hero">
          <div className="hero-copy">
            {subject ? <><SubjectSymbol subject={subject} size={24}/><h1>{subject.name}</h1><p>{subject.description}</p></> :
              <><h1>Il tuo spazio di studio</h1><p>Carica i materiali, organizzali per materia e crea schemi, slide e quiz con l’IA.</p></>}
          </div>
          <div className="hero-art" aria-hidden="true"><span className="orbit orbit-one"/><span className="orbit orbit-two"/><span className="hero-paper"><BookOpen size={44} strokeWidth={1.4}/></span><Sparkles className="hero-sparkle" size={30} strokeWidth={1.5}/></div>
        </section>
        {status && <p className="notice success" role="status"><Check size={18}/>{status}</p>}
        {error && <p className="notice error" role="alert"><CircleAlert size={18}/>{error}<button className="icon-button" onClick={() => setError('')} aria-label="Chiudi l’errore"><X size={17}/></button></p>}
        <Upload busy={working} inputRef={inputRef} onFiles={files => processFiles(files.map(file => ({
          file, id: crypto.randomUUID(), status: 'queued', message: 'In coda'
        })))}/>
        <JobQueue jobs={jobs} active={working} onRetry={job => processFiles([job], true)} onChoose={(job, subject) => processFiles([{ ...job, draft: { ...job.draft, subject } }], true)}
          onDismiss={() => setJobs(items => items.filter(item => item.status === 'choose'))}/>
        <MaterialList files={shown} subject={subject} selection={selection} onSelect={selectFiles} openFile={setDetail} blocked={working}/>
        {subject && shown.length > 0 && <GeneratorPanel key={current} files={shown} selection={selection} scope={scope}
          setScope={value => { setScope(value); setFocus([]) }} focus={focus} setFocus={setFocus} count={count} setCount={setCount}
          generate={generate} busy={busy} blocked={working} error={generationError} useLocal={() => generationRequest.current?.abort()}/>}
        {result && subject && <Result result={result} subject={subject.name} anchor={resultRef} onClose={() => setResult(null)}/>}
      </main>
    </div>
    {detail && <FileDetail key={detail.id} file={detail} accessCode={accessCode} close={() => setDetail(null)} move={move} remove={remove}/>}
  </div>
}
