// ===== smsChunker.js =====
export const SMS_CHUNK_SIZE = 140; // safe for SMS

/**
 * Splits a Base64 string into SMS-safe chunks with messageId and CRC
 * @param {string} base64String - full base64 image string
 * @param {string} messageId - unique identifier for this message
 * @param {string} crc - CRC32 checksum for verification
 * @returns {Array<string>} - formatted SMS messages
 */
export function chunkEncodedData(base64String, messageId, crc) {
  const chunks = [];
  const totalChunks = Math.ceil(base64String.length / SMS_CHUNK_SIZE);

  for (let i = 0; i < totalChunks; i++) {
    const start = i * SMS_CHUNK_SIZE;
    const end = start + SMS_CHUNK_SIZE;
    const data = base64String.slice(start, end);

    // Format: IMG|messageId|index|total|data
    chunks.push(`IMG|${messageId}|${i}|${totalChunks}|${data}`);
  }

  // Add final CRC verification message
  chunks.push(`IMG|${messageId}|CRC|${crc}`);

  return chunks;
}

/**
 * Parse an incoming SMS chunk
 * @param {string} smsBody - the SMS message body
 * @returns {object|null} - parsed chunk or null if invalid
 */
export function parseSmsChunk(smsBody) {
  const parts = smsBody.split('|');
  
  if (parts[0] !== 'IMG') {
    return null; // Not our format
  }

  const messageId = parts[1];

  if (parts[2] === 'CRC') {
    return {
      type: 'CRC',
      messageId,
      crc: parts[3]
    };
  }

  return {
    type: 'DATA',
    messageId,
    index: parseInt(parts[2], 10),
    total: parseInt(parts[3], 10),
    data: parts[4]
  };
}