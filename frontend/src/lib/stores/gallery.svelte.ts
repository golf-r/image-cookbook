import type { GalleryItem } from '../../types/api';

export const gallery: { images: GalleryItem[]; summary: string } = $state({ images: [], summary: '' });

export function setGallery(next: { images: GalleryItem[]; summary: string }) {
  gallery.images = next.images;
  gallery.summary = next.summary;
}
