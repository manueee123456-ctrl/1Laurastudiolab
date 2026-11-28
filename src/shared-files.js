// Keep each upload far below the HTTP request and response limits.
export const chunkSize = 384 * 1024
export const maxFileSize = 30 * 1024 * 1024
