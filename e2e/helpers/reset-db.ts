const BACKEND_URL = 'http://localhost:3001';

export async function resetDb(): Promise<void> {
  const res = await fetch(`${BACKEND_URL}/api/test/reset`, { method: 'POST' });
  if (res.status !== 204) {
    throw new Error(`Reset failed: ${res.status} ${await res.text()}`);
  }
}
