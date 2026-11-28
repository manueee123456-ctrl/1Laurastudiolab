import { hostedHandler } from '../server/hosted.js'

export async function POST(request) {
  return hostedHandler(request)
}
