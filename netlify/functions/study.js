import { hostedHandler } from '../../server/hosted.js'

export const config = { path: '/api/study' }
export default function handler(request) {
  return hostedHandler(request)
}
