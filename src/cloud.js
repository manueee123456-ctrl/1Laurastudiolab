import { chunkSize } from './shared-files.js'

export async function cloudRequest(action, payload = {}) {
  const response = await fetch('/api/library', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(22000)
  }).catch(() => { throw new Error('Connessione alla libreria cloud interrotta.') })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    const failure = new Error(result?.error || 'Libreria cloud non disponibile.')
    failure.status = response.status
    throw failure
  }
  return result
}

export async function cloudMaterials(code) {
  const all = []
  let after
  do {
    const { materials, next } = await cloudRequest('list', { code, after })
    all.push(...materials)
    after = next
  } while (after)
  return all
}

function encodeChunk(bytes) {
  const pieces = []
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    pieces.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)))
  }
  return btoa(pieces.join(''))
}

export async function addCloudMaterial(code, file, report) {
  const { source, ...material } = file
  const size = source.size
  const total = Math.ceil(size / chunkSize)
  for (let index = 0; index < total; index += 4) {
    report('Caricamento originale · ' + Math.min(index + 4, total) + '/' + total)
    await Promise.all(Array.from({ length: Math.min(4, total - index) }, async (_, offset) => {
      const part = index + offset
      const bytes = new Uint8Array(await source.slice(part * chunkSize, (part + 1) * chunkSize).arrayBuffer())
      return cloudRequest('uploadChunk', { code, id: file.id, part, payload: encodeChunk(bytes) })
    }))
  }
  await cloudRequest('add', { code, material: { ...material, size } })
}

export async function deleteCloudMaterial(code, id) {
  await cloudRequest('delete', { code, id })
}

export async function downloadCloudOriginal(code, file) {
  const chunks = []
  const total = Math.ceil(file.size / chunkSize)
  for (let index = 0; index < total; index += 4) {
    const batch = await Promise.all(Array.from({ length: Math.min(4, total - index) }, async (_, offset) => {
      const { payload } = await cloudRequest('downloadChunk', { code, id: file.id, part: index + offset })
      return Uint8Array.from(atob(payload), character => character.charCodeAt(0))
    }))
    chunks.push(...batch)
  }
  const source = new Blob(chunks, { type: 'application/octet-stream' })
  if (source.size !== file.size) throw new Error('Il file originale è incompleto. Riprova.')
  return { ...file, source }
}

export async function cloudText(code, file) {
  if (file.text) return file
  const { text } = await cloudRequest('read', { code, id: file.id })
  return { ...file, text }
}

export async function hydrateMaterials(code, files) {
  const hydrated = []
  for (let index = 0; index < files.length; index += 4) {
    hydrated.push(...await Promise.all(files.slice(index, index + 4).map(file => cloudText(code, file))))
  }
  return hydrated
}
