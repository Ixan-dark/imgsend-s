// ===== imageCompressorExpo.js =====
import * as ImageManipulator from 'expo-image-manipulator';

/**
 * Compress an image using Expo Image Manipulator
 * @param {string} uri - the original image URI
 * @param {number} quality - 0 .. 1 compression
 * @param {number} maxWidth - maximum width (default 800)
 * @returns {object} { uri, base64 }
 */
export async function compressImageExpo(uri, quality = 0.5, maxWidth = 800) {
  try {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: maxWidth } }],
      {
        compress: quality,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      }
    );

    return result; // { uri, base64, width, height }
  } catch (e) {
    console.error("Compression error:", e);
    return null;
  }
}