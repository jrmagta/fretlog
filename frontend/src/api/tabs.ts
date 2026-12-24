import { api } from './client';
import type { Tab, TabInput } from './types';

export const tabsApi = {
  list: (songId: number) =>
    api.get<Tab[]>(`/songs/${songId}/tabs`),

  create: (songId: number, input: TabInput) =>
    api.post<Tab>(`/songs/${songId}/tabs`, input),

  update: (songId: number, id: number, input: TabInput) =>
    api.put<Tab>(`/songs/${songId}/tabs/${id}`, input),

  delete: (songId: number, id: number) =>
    api.delete(`/songs/${songId}/tabs/${id}`),
};
