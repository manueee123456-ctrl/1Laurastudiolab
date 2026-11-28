import { createHash, timingSafeEqual } from 'node:crypto'

const digest = value => createHash('sha256').update(value).digest()

export function classAccessError(value, env) {
  const expected = env.CLASS_ACCESS_CODE?.trim()
  if (!expected) return [503, { error: 'Il gestore deve impostare il codice classe del sito.' }]
  if (!value || !timingSafeEqual(digest(value), digest(expected))) {
    return [401, { error: 'Il codice classe non è corretto.' }]
  }
  return null
}
