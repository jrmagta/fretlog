import { api } from './client';
import type {
  Session, SessionsPage, Stats,
  CreateSessionInput, UpdateSessionInput,
} from './types';

export const sessionsApi = {
  list: (limit = 20, offset = 0) =>
    api.get<SessionsPage>(`/sessions?limit=${limit}&offset=${offset}`),

  get: (id: number) =>
    api.get<Session>(`/sessions/${id}`),

  stats: (today: string) =>
    api.get<Stats>(`/sessions/stats?today=${today}`),

  create: (input: CreateSessionInput) =>
    api.post<Session>('/sessions', input),

  update: (id: number, input: UpdateSessionInput) =>
    api.put<Session>(`/sessions/${id}`, input),

  delete: (id: number) =>
    api.delete(`/sessions/${id}`),
};
