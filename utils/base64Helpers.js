// ===== base64Helpers.js =====
/**
 * Convert base64 string to data URI
 * @param {string} base64 - base64 encoded string
 * @param {string} mime - MIME type (default: image/jpeg)
 * @returns {string} - data URI
 */
export function toDataUri(base64, mime = 'image/jpeg') {
  return `data:${mime};base64,${base64}`;
}