import { api } from './client';
import type { PromptTemplate } from '../../types/api';

export async function fetchPromptTemplates() {
  return api<{ items: PromptTemplate[]; categories: string[] }>('/api/prompt-templates');
}