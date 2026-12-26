// Sent with a new session, and sent again when retrying, so that the server saves it once.
// Not crypto.randomUUID, which browsers leave out over plain HTTP on hosts other than localhost.
export function newRetryKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
