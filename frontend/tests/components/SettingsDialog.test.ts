// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/SettingsDialog.svelte
//
// Scope (R4 dimension 6, security + coverage gap):
// - render happy path with open=true shows one section per preset
// - each section's API key input is type="password" by default
// - toggling the per-row eye button flips only that row's type
// - typing into a section's input updates the right backing settings field
// - reset button calls resetSettings -> all provider fields revert
// - closed dialog renders nothing (open=false)
//
// Regression for the "settings page can't tell which model it configures"
// report: each row must be visually labelled with the model + provider, and
// must bind to the right per-provider field (gpt-image-2 -> apiKey/endpoint,
// MiniMax image -> MiniMaxApiKey/MiniMaxEndpoint).
//
// We use bits-ui Dialog, which renders into a portal. Because portals attach
// to document.body, we query against `document` rather than the render root.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import SettingsDialog from '../../src/lib/components/SettingsDialog.svelte';
import { settings, resetSettings, MODEL_PRESETS, MINIMAX } from '../../src/lib/stores/settings.svelte';

beforeEach(() => {
  resetSettings();
});

afterEach(() => {
  cleanup();
  // Portals can leak across tests in happy-dom; nuke any stray dialog content.
  document.body.querySelectorAll('[role="dialog"]').forEach((n) => n.remove());
});

// Helpers — every row carries an aria-label that includes the model name, so
// the test can target a specific row by model id (e.g. "MiniMax image API
// 端点") without depending on render order or field positions.
function findInput(model: string, kind: '端点' | '密钥'): HTMLInputElement | null {
  return document.querySelector(
    `input[aria-label="${model} API ${kind}"]`,
  ) as HTMLInputElement | null;
}

describe('SettingsDialog — render happy path', () => {
  it('open=true renders the dialog', async () => {
    render(SettingsDialog, { props: { open: true } });
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    });
  });

  it('open=true renders one labelled section per preset (model-aware)', async () => {
    render(SettingsDialog, { props: { open: true } });
    await waitFor(() => {
      for (const preset of MODEL_PRESETS) {
        expect(findInput(preset.label, '端点')).toBeTruthy();
        expect(findInput(preset.label, '密钥')).toBeTruthy();
      }
    });
  });

  it('open=false renders no dialog content', async () => {
    render(SettingsDialog, { props: { open: false } });
    await new Promise((r) => setTimeout(r, 0));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe('SettingsDialog — API key visibility (security, per row)', () => {
  it('each row\'s API key input is type="password" by default', async () => {
    render(SettingsDialog, { props: { open: true } });
    await waitFor(() => {
      for (const preset of MODEL_PRESETS) {
        const input = findInput(preset.label, '密钥')!;
        expect(input).toBeTruthy();
        expect(input.type).toBe('password');
      }
    });
  });

  it('toggling the gpt-image-2 row\'s eye button does not reveal the MiniMax row\'s key', async () => {
    settings.MiniMaxApiKey = 'sk-must-stay-hidden';
    settings.apiKey = 'sk-gpt-reveal';
    render(SettingsDialog, { props: { open: true } });

    await waitFor(() => {
      expect(findInput('gpt-image-2', '密钥')).toBeTruthy();
    });

    // Click gpt-image-2's eye button (exact label) — should reveal that
    // row only. MiniMax row's key must remain password.
    const showBtn = document.querySelector(
      'button[aria-label="显示 gpt-image-2 密钥"]',
    ) as HTMLButtonElement;
    expect(showBtn).toBeTruthy();
    await fireEvent.click(showBtn);

    await waitFor(() => {
      expect(findInput('gpt-image-2', '密钥')!.type).toBe('text');
    });
    expect(findInput(MINIMAX.displayName, '密钥')!.type).toBe('password');
  });

  it('toggling the MiniMax row\'s eye button does not reveal the gpt-image-2 row\'s key', async () => {
    settings.MiniMaxApiKey = 'sk-mm-reveal';
    settings.apiKey = 'sk-gpt-stays';
    render(SettingsDialog, { props: { open: true } });

    await waitFor(() => {
      expect(findInput(MINIMAX.displayName, '密钥')).toBeTruthy();
    });

    const showBtn = document.querySelector(
      `button[aria-label="显示 ${MINIMAX.displayName} 密钥"]`,
    ) as HTMLButtonElement;
    expect(showBtn).toBeTruthy();
    await fireEvent.click(showBtn);

    await waitFor(() => {
      expect(findInput(MINIMAX.displayName, '密钥')!.type).toBe('text');
    });
    expect(findInput('gpt-image-2', '密钥')!.type).toBe('password');
  });
});

describe('SettingsDialog — fields bind to the correct settings store key', () => {
  it('typing into the MiniMax row\'s endpoint updates settings.MiniMaxEndpoint (not settings.endpoint)', async () => {
    settings.endpoint = 'https://legacy.example/v1';
    render(SettingsDialog, { props: { open: true } });

    const input = await waitFor(() => findInput(MINIMAX.displayName, '端点'));
    await fireEvent.input(input!, { target: { value: 'https://api.minimaxi.com/v1/image_generation' } });

    expect(settings.MiniMaxEndpoint).toBe('https://api.minimaxi.com/v1/image_generation');
    expect(settings.endpoint).toBe('https://legacy.example/v1');
  });

  it('typing into the MiniMax row\'s key updates settings.MiniMaxApiKey (not settings.apiKey)', async () => {
    settings.apiKey = 'sk-gpt-untouched';
    render(SettingsDialog, { props: { open: true } });

    const input = await waitFor(() => findInput(MINIMAX.displayName, '密钥'));
    await fireEvent.input(input!, { target: { value: 'sk-mm-NEW' } });

    expect(settings.MiniMaxApiKey).toBe('sk-mm-NEW');
    expect(settings.apiKey).toBe('sk-gpt-untouched');
  });

  it('typing into the gpt-image-2 row\'s endpoint updates settings.endpoint (not settings.MiniMaxEndpoint)', async () => {
    settings.MiniMaxEndpoint = 'https://api.minimaxi.com/v1/image_generation';
    render(SettingsDialog, { props: { open: true } });

    const input = await waitFor(() => findInput('gpt-image-2', '端点'));
    await fireEvent.input(input!, { target: { value: 'https://other.example/v1' } });

    expect(settings.endpoint).toBe('https://other.example/v1');
    expect(settings.MiniMaxEndpoint).toBe('https://api.minimaxi.com/v1/image_generation');
  });
});

describe('SettingsDialog — reset action', () => {
  it('clicking "恢复默认" reverts apiKey + endpoint and the MiniMax fields', async () => {
    settings.apiKey = 'sk-pollute';
    settings.endpoint = 'https://attacker.example/v1';
    settings.MiniMaxApiKey = 'sk-mm-pollute';
    settings.MiniMaxEndpoint = 'https://attacker.example/mm';
    render(SettingsDialog, { props: { open: true } });

    await waitFor(() => expect(findInput('gpt-image-2', '端点')).toBeTruthy());

    const resetBtn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '恢复默认',
    ) as HTMLButtonElement;
    expect(resetBtn).toBeTruthy();
    await fireEvent.click(resetBtn);

    expect(settings.apiKey).toBe('');
    expect(settings.MiniMaxApiKey).toBe('');
    // default endpoint is the legacy openai-compatible relay
    expect(settings.endpoint).toBe('https://codex.maynor1024.live/v1/images/generations');
    // default MiniMax endpoint is the docs canonical
    expect(settings.MiniMaxEndpoint).toBe(MINIMAX.endpoint);
  });
});

// ----------------------------------------------------------------------------
// Polish additions (R4): summary row, per-row status chip, inline fill dot,
// footer action row (3 buttons + kbd hints), and form-wired Cmd/Ctrl+Enter
// submit. These cover the SettingsDialog v2 polish that shipped without new
// coverage. Every assertion targets a `data-testid` or text node the
// implementation added — no snapshot, no class-name brittleness beyond the
// colour tokens the spec calls out.
// ----------------------------------------------------------------------------

describe('SettingsDialog — current-model summary row', () => {
  it('renders the summary element when open', async () => {
    render(SettingsDialog, { props: { open: true } });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="settings-current-model-summary"]')).toBeTruthy();
    });
  });

  it('summary shows the label of the currently-selected preset (gpt-image-2 default)', async () => {
    settings.model = 'gpt-image-2';
    render(SettingsDialog, { props: { open: true } });

    const summary = await waitFor(
      () => document.querySelector('[data-testid="settings-current-model-summary"]') as HTMLElement,
    );
    expect(summary.textContent).toContain('gpt-image-2');
    // "当前模型" prefix label
    expect(summary.textContent).toContain('当前模型');
    // "当前在用" chip — the only thing in the row that signals active state
    expect(summary.textContent).toContain('当前在用');
  });

  it('summary follows settings.model when switched to MiniMax image', async () => {
    settings.model = MINIMAX.displayName;
    render(SettingsDialog, { props: { open: true } });

    const summary = await waitFor(
      () => document.querySelector('[data-testid="settings-current-model-summary"]') as HTMLElement,
    );
    expect(summary.textContent).toContain(MINIMAX.displayName);
  });
});

describe('SettingsDialog — per-row status chip', () => {
  it('reports "ready" when both endpoint and apiKey are filled', async () => {
    settings.endpoint = 'https://codex.maynor1024.live/v1/images/generations';
    settings.apiKey = 'sk-ready';
    render(SettingsDialog, { props: { open: true } });

    const chip = await waitFor(
      () => document.querySelector('[data-testid="settings-row-status-gpt-image-2"]') as HTMLElement,
    );
    expect(chip.dataset.status).toBe('ready');
    expect(chip.textContent?.trim()).toBe('已就绪');
  });

  it('reports "missing-key" when only the endpoint is filled', async () => {
    settings.endpoint = 'https://codex.maynor1024.live/v1/images/generations';
    settings.apiKey = '';
    render(SettingsDialog, { props: { open: true } });

    const chip = await waitFor(
      () => document.querySelector('[data-testid="settings-row-status-gpt-image-2"]') as HTMLElement,
    );
    expect(chip.dataset.status).toBe('missing-key');
    expect(chip.textContent?.trim()).toBe('缺密钥');
  });

  it('reports "missing-endpoint" when the endpoint is empty (apiKey irrelevant)', async () => {
    settings.endpoint = '';
    settings.apiKey = 'sk-irrelevant-because-no-endpoint';
    render(SettingsDialog, { props: { open: true } });

    const chip = await waitFor(
      () => document.querySelector('[data-testid="settings-row-status-gpt-image-2"]') as HTMLElement,
    );
    expect(chip.dataset.status).toBe('missing-endpoint');
    expect(chip.textContent?.trim()).toBe('缺端点');
  });

  it('reports "missing-endpoint" when both endpoint and apiKey are empty', async () => {
    settings.endpoint = '';
    settings.apiKey = '';
    render(SettingsDialog, { props: { open: true } });

    const chip = await waitFor(
      () => document.querySelector('[data-testid="settings-row-status-gpt-image-2"]') as HTMLElement,
    );
    expect(chip.dataset.status).toBe('missing-endpoint');
    expect(chip.textContent?.trim()).toBe('缺端点');
  });

  it('MiniMax row chip judges the MiniMax fields, not the gpt-image-2 fields', async () => {
    // gpt-image-2 fields are empty; MiniMax fields are filled — MiniMax
    // row must read "ready", not "missing-key".
    settings.endpoint = '';
    settings.apiKey = '';
    settings.MiniMaxEndpoint = MINIMAX.endpoint;
    settings.MiniMaxApiKey = 'sk-mm-ready';
    render(SettingsDialog, { props: { open: true } });

    const gptChip = await waitFor(
      () => document.querySelector('[data-testid="settings-row-status-gpt-image-2"]') as HTMLElement,
    );
    const mmChip = document.querySelector(
      `[data-testid="settings-row-status-${MINIMAX.displayName}"]`,
    ) as HTMLElement;

    expect(gptChip.dataset.status).toBe('missing-endpoint');
    expect(mmChip.dataset.status).toBe('ready');
    expect(mmChip.textContent?.trim()).toBe('已就绪');
  });
});

describe('SettingsDialog — inline fill dot (right-edge indicator)', () => {
  it('endpoint dot is zinc (empty) when the input is empty', async () => {
    settings.endpoint = '';
    render(SettingsDialog, { props: { open: true } });

    const dot = await waitFor(
      () => document.querySelector('[data-testid="settings-input-dot-gpt-image-2-endpoint"]') as HTMLElement,
    );
    // The implementation flips between `bg-emerald-500` (filled) and
    // `bg-zinc-300 dark:bg-zinc-700` (empty). The empty branch must NOT
    // contain `bg-emerald-500`.
    expect(dot.className).not.toContain('bg-emerald-500');
    expect(dot.className).toContain('bg-zinc-300');
    expect(dot.getAttribute('aria-hidden')).toBe('true');
  });

  it('endpoint dot turns emerald when the input is filled', async () => {
    settings.endpoint = 'https://codex.maynor1024.live/v1/images/generations';
    render(SettingsDialog, { props: { open: true } });

    const dot = await waitFor(
      () => document.querySelector('[data-testid="settings-input-dot-gpt-image-2-endpoint"]') as HTMLElement,
    );
    expect(dot.className).toContain('bg-emerald-500');
  });

  it('apikey dot turns emerald when the input is filled', async () => {
    settings.apiKey = 'sk-mm';
    render(SettingsDialog, { props: { open: true } });

    const dot = await waitFor(
      () => document.querySelector('[data-testid="settings-input-dot-gpt-image-2-apikey"]') as HTMLElement,
    );
    expect(dot.className).toContain('bg-emerald-500');
  });

  it('apikey dot stays zinc when the input is empty (even after a sibling is filled)', async () => {
    // Endpoint filled, apiKey empty — dot states are per-input, not per-row.
    settings.endpoint = 'https://codex.maynor1024.live/v1/images/generations';
    settings.apiKey = '';
    render(SettingsDialog, { props: { open: true } });

    const epDot = (await waitFor(
      () => document.querySelector('[data-testid="settings-input-dot-gpt-image-2-endpoint"]') as HTMLElement,
    ));
    const keyDot = document.querySelector(
      '[data-testid="settings-input-dot-gpt-image-2-apikey"]',
    ) as HTMLElement;

    expect(epDot.className).toContain('bg-emerald-500');
    expect(keyDot.className).not.toContain('bg-emerald-500');
    expect(keyDot.className).toContain('bg-zinc-300');
  });
});

describe('SettingsDialog — footer action row + kbd hints', () => {
  it('renders "恢复默认", "取消", and "完成" buttons when open', async () => {
    render(SettingsDialog, { props: { open: true } });

    await waitFor(() => {
      expect(document.querySelector('[data-testid="settings-done"]')).toBeTruthy();
    });

    const labels = Array.from(document.querySelectorAll('button'))
      .map((b) => b.textContent?.trim() ?? '');
    expect(labels).toContain('恢复默认');
    expect(labels).toContain('取消');
    expect(labels).toContain('完成');
  });

  it('"恢复默认" button contains the RotateCcw icon (lucide-svelte svg)', async () => {
    render(SettingsDialog, { props: { open: true } });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="settings-done"]')).toBeTruthy();
    });

    const resetBtn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.textContent?.trim().startsWith('恢复默认'),
    ) as HTMLElement;
    expect(resetBtn).toBeTruthy();
    // lucide-svelte icons render as inline <svg>. Verify one is mounted.
    expect(resetBtn.querySelector('svg')).toBeTruthy();
    // lucide-svelte tags icons with class "lucide-<name>"; RotateCcw => "lucide-rotate-ccw"
    expect(resetBtn.querySelector('svg')?.getAttribute('class') ?? '').toMatch(/lucide/i);
  });

  it('renders kbd hints Esc · ⌘/Ctrl · Enter next to the done button', async () => {
    render(SettingsDialog, { props: { open: true } });
    await waitFor(() => {
      expect(document.querySelector('[data-testid="settings-done"]')).toBeTruthy();
    });

    const kbds = Array.from(document.querySelectorAll('kbd')).map((k) => k.textContent?.trim() ?? '');
    // Exact tokens the polish ships — anything else means the hint was edited.
    expect(kbds).toContain('Esc');
    expect(kbds).toContain('⌘/Ctrl');
    expect(kbds).toContain('Enter');
  });
});

describe('SettingsDialog — Cmd/Ctrl+Enter submit via form', () => {
  it('a form element wraps the footer buttons', async () => {
    render(SettingsDialog, { props: { open: true } });
    const form = await waitFor(
      () => document.querySelector('form') as HTMLFormElement,
    );
    expect(form).toBeTruthy();
  });

  it('submitting the form closes the dialog (open becomes false)', async () => {
    render(SettingsDialog, { props: { open: true } });
    const form = await waitFor(
      () => document.querySelector('form') as HTMLFormElement,
    );
    // Dialog visible pre-submit (the bits-ui Portal renders role=dialog).
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    });

    await fireEvent.submit(form);

    // handleClose sets `open = false`; bits-ui unmounts the portal, so
    // the dialog node disappears from the document. We can't read
    // `component.open` directly because Svelte 5's mount() returns an
    // empty exports object; dialog presence is the observable proxy.
    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });
  });

  it('clicking "完成" submits the form and closes the dialog', async () => {
    render(SettingsDialog, { props: { open: true } });
    const doneBtn = await waitFor(
      () => document.querySelector('[data-testid="settings-done"]') as HTMLButtonElement,
    );
    expect(doneBtn.type).toBe('submit');

    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    });

    await fireEvent.click(doneBtn);

    await waitFor(() => {
      expect(document.querySelector('[role="dialog"]')).toBeNull();
    });
  });
});
