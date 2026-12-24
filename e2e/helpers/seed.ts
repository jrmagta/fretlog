const BACKEND_URL = 'http://localhost:3001';

async function post(path: string, input: object): Promise<{ id: number }> {
  const res = await fetch(`${BACKEND_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(`POST ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

export function createSession(input: {
  date: string;
  duration_minutes: number;
  notes?: string;
  reference_url?: string;
}) {
  return post('/api/sessions', input);
}

export function createSong(input: { title: string; artist?: string }) {
  return post('/api/songs', input);
}

export function createTechnique(input: { name: string; category?: string }) {
  return post('/api/techniques', input);
}

export function createTab(songId: number, input: { name: string; content?: string; url?: string }) {
  return post(`/api/songs/${songId}/tabs`, input);
}
