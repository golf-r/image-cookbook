// @vitest-environment happy-dom
//
// Unit tests for PromptPanel — the drop-zone + sample-loader + parse
// surface used in batch mode (R6 redesign).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import PromptPanel from '../../src/lib/components/PromptPanel.svelte';
import { prompts, clearPrompts } from '../../src/lib/stores/prompts.svelte';

beforeEach(() => {
  clearPrompts();
  // Reset the global fetch between tests so we can swap implementations.
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
});

function mockParseResponse(total: number, sample: Array<{ id: string; filename: string; prompt_preview: string }>) {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ total, sample }),
  } as Response));
}

describe('PromptPanel — sample loader', () => {
  it('"Load sample" button is visible in the empty state', () => {
    const { getByRole } = render(PromptPanel);
    expect(getByRole('button', { name: '载入示例 prompts.json' })).toBeTruthy();
  });

  it('clicking "Load sample" calls /api/prompts/parse and populates the store', async () => {
    const fetchMock = mockParseResponse(3, [
      { id: '001', filename: 'portrait.png', prompt_preview: 'a soft-focus portrait…' },
      { id: '002', filename: 'scene.png',    prompt_preview: 'a rainy city street…' },
      { id: '003', filename: 'product.png',  prompt_preview: 'a luxury bottle…' },
    ]);
    vi.stubGlobal('fetch', fetchMock);

    const { getByRole } = render(PromptPanel);
    await fireEvent.click(getByRole('button', { name: '载入示例 prompts.json' }));

    await waitFor(() => {
      expect(prompts.total).toBe(3);
      expect(prompts.fileName).toBe('prompts.sample.json');
      expect(prompts.sample.map((s) => s.id)).toEqual(['001', '002', '003']);
    });

    // Confirmed that the actual sample JSON was sent to the server (so
    // server-side validation would catch malformed samples, same as a
    // real upload).
    const firstCall = fetchMock.mock.calls[0] as unknown as [unknown, RequestInit];
    const body = JSON.parse(String(firstCall[1].body));
    const items = JSON.parse(body.text).items;
    expect(items).toHaveLength(3);
    expect(items[0].id).toBe('001');
  });

  it('surfaces a parse error if the server returns a non-OK status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ detail: 'items must not be empty' }),
    } as Response)));

    const { getByRole } = render(PromptPanel);
    await fireEvent.click(getByRole('button', { name: '载入示例 prompts.json' }));

    await waitFor(() => {
      expect(prompts.error).toBe('items must not be empty');
    });
  });

  it('disables the sample button while a parse is in flight, and shows the parsed state after', async () => {
    let resolveParse: (r: Response) => void = () => {};
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((res) => { resolveParse = res; })));

    const { getByRole, queryByRole } = render(PromptPanel);
    const btn = getByRole('button', { name: '载入示例 prompts.json' }) as HTMLButtonElement;
    await fireEvent.click(btn);

    // While the fetch is pending, the button is disabled and the drop zone
    // shows a loading spinner. Re-query (instead of reusing `btn`) so the
    // assertion is on a live element.
    const liveBtn = getByRole('button', { name: '载入示例 prompts.json' }) as HTMLButtonElement;
    expect(liveBtn.disabled).toBe(true);

    // Resolve so afterEach's cleanup doesn't hang. Once setPrompts sets
    // fileName, the button is unmounted (the whole empty-state block is
    // replaced by the parsed-state card) — we assert THAT instead of
    // trying to re-read .disabled on a detached element.
    resolveParse({ ok: true, status: 200, json: async () => ({ total: 0, sample: [] }) } as Response);
    await waitFor(() => {
      expect(queryByRole('button', { name: '载入示例 prompts.json' })).toBeNull();
    });
  });
});
