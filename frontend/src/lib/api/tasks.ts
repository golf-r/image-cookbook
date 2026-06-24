import { api } from './client';
import type { GenerateRequest, GenerateSingleRequest } from '../../types/api';

export async function validatePrompts(payload: { prompts_path: string; start: number; limit: string | null }) {
  return api<{ valid: boolean; message: string; total: number; selected: number }>(
    '/api/validate',
    { method: 'POST', body: payload }
  );
}

export async function submitGenerate(payload: GenerateRequest) {
  return api<{ task_id: string; status: string }>('/api/generate', { method: 'POST', body: payload });
}

export async function submitGenerateSingle(payload: GenerateSingleRequest) {
  return api<{ task_id: string; status: string }>('/api/generate-single', { method: 'POST', body: payload });
}

export async function fetchTask(taskId: string) {
  return api<{ status: string; progress: string; results: any[]; summary: string }>(`/api/tasks/${taskId}`);
}
