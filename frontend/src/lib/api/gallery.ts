import { api } from './client';
import { setGallery } from '../stores/gallery.svelte';
import type { GalleryItem } from '../../types/api';

interface GalleryResponse {
  images: string[];
  items?: GalleryItem[];
  summary: string;
  count: number;
}

export async function refreshGallery(outDir: string) {
  const data = await api<GalleryResponse>(
    `/api/gallery?out_dir=${encodeURIComponent(outDir)}`
  );
  const images: GalleryItem[] = data.items
    ? data.items
    : data.images.map((url) => ({ url, name: url.split('?')[0].split('/').pop() || '' }));
  setGallery({ images, summary: data.summary });
}
