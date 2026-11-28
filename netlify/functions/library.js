import { hostedHandler } from '../../server/hosted.js'
import { runLibrary } from '../../server/library.js'

export const config = { path: '/api/library' }

export default function handler(request) {
  return hostedHandler(request, runLibrary, 3500000)
}
