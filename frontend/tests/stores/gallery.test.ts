import { describe, it, expect, beforeEach } from 'vitest';
import { gallery, setGallery } from '../../src/lib/stores/gallery.svelte';

describe('gallery store', () => {
  beforeEach(() => setGallery({ images: [], summary: '' }));

  it('replaces state on setGallery', () => {
    setGallery({ images: [{ url: '/api/images/001.png?out_dir=out', name: '001.png' }], summary: '总数: 1' });
    expect(gallery.images).toHaveLength(1);
    expect(gallery.summary).toBe('总数: 1');
  });
});
