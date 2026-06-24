import { ofetch } from 'ofetch';

export const api = ofetch.create({ baseURL: '/', retry: 1, timeout: 30_000 });
