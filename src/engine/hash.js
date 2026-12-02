/**
 * Computes SHA-256 hex digest locally via Web Crypto API.
 * @param {File|Blob|ArrayBuffer|Uint8Array} input
 * @returns {Promise<string>}
 */
export async function computeFileSha256(input) {
  let buffer;
  if (input instanceof ArrayBuffer) {
    buffer = input;
  } else if (ArrayBuffer.isView(input)) {
    buffer = input.buffer;
  } else if (input && typeof input.arrayBuffer === 'function') {
    buffer = await input.arrayBuffer();
  } else {
    throw new Error('Unsupported input type for SHA-256 computation');
  }

  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}
