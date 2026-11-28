import { del, get, set } from 'idb-keyval'

export async function cloudRequest(action, payload = {}) {
  const response = await fetch('/api/library', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(22000)
  }).catch(() => { throw new Error('Connessione alla libreria cloud interrotta.') })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'Libreria cloud non disponibile.')
  return result
}

async function originalPrefix(code) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  const owner = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  return 'studiolab:cloud-original:' + owner + ':'
}

export async function cloudMaterials(code) {
  const all = []
  let after
  do {
    const { materials, next } = await cloudRequest('list', { code, after })
    all.push(...materials)
    after = next
  } while (after)
  const prefix = await originalPrefix(code)
  return Promise.all(all.map(async file => ({ ...file, source: await get(prefix + file.id).catch(() => undefined) })))
}

export async function addCloudMaterial(code, file) {
  const { source, ...material } = file
  await cloudRequest('add', { code, material: { ...material, size: source.size } })
  // The cloud backup is already committed if this device cannot retain the original.
  await set(await originalPrefix(code) + file.id, source).catch(() => {})
}

export async function deleteCloudMaterial(code, id) {
  await cloudRequest('delete', { code, id })
  await del(await originalPrefix(code) + id).catch(() => {})
}

export async function cloudText(code, file) {
  if (!code || file.text) return file
  const { text } = await cloudRequest('read', { code, id: file.id })
  return { ...file, text }
}

export async function hydrateMaterials(code, files) {
  if (!code) return files
  const hydrated = []
  for (let index = 0; index < files.length; index += 4) {
    hydrated.push(...await Promise.all(files.slice(index, index + 4).map(file => cloudText(code, file))))
  }
  return hydrated
}
