import { hostedHandler } from '../server/hosted.js'
import { runLibrary } from '../server/library.js'

export async function POST(request) {
  return hostedHandler(request, runLibrary, 3500000)
}
