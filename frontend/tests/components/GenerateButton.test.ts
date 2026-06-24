// @vitest-environment happy-dom
//
// Unit tests for frontend/src/lib/components/GenerateButton.svelte

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

// --- Mocks (must be hoisted-safe and declared before component import) ------

// Mock the API submitGenerate so we never hit the network.
const submitGenerateMock = vi.fn();
vi.mock('../../src/lib/api/tasks', () => ({
  submitGenerate: (payload: any) => submitGenerateMock(payload),
}));

// Import after the mock so the component uses the mocked module.
import GenerateButton from '../../src/lib/components/GenerateButton.svelte';
import { settings, resetSettings } from '../../src/lib/stores/settings.svelte';
import { prompts, clearPrompts, setPrompts } from '../../src/lib/stores/prompts.svelte';
import { resetTask, currentTask } from '../../src/lib/stores/task.svelte';

beforeEach(() => {
  // Reset all module-level reactive stores to defaults so each test starts
  // from a known state.
  resetSettings();
  clearPrompts();
  resetTask();
  submitGenerateMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('GenerateButton — noKey state', () => {
  it('renders a disabled "开始生成" primary CTA when apiKey is empty', () => {
    // settings.apiKey is empty by default — the primary CTA should still
    // exist (same shape as the happy path) but be disabled, and the hint
    // below should be a clickable button that opens settings.
    render(GenerateButton, { props: {} });
    const cta = screen.getByRole('button', { name: /开始生成/ });
    expect((cta as HTMLButtonElement).disabled).toBe(true);
    // The hint button is the only one with "前往设置" in its accessible name.
    expect(screen.getByRole('button', { name: /前往.*API.*密钥/ })).toBeTruthy();
  });

  it('clicking the noKey hint invokes onNeedKey, NOT onStarted, and does not call submitGenerate', async () => {
    const onNeedKey = vi.fn();
    const onStarted = vi.fn();
    render(GenerateButton, { props: { onNeedKey, onStarted } });

    const hint = screen.getByRole('button', { name: /前往.*API.*密钥/ });
    await fireEvent.click(hint);

    expect(onNeedKey).toHaveBeenCalledTimes(1);
    expect(onStarted).not.toHaveBeenCalled();
    expect(submitGenerateMock).not.toHaveBeenCalled();
  });

  it('clicking the disabled primary CTA does nothing', async () => {
    const onNeedKey = vi.fn();
    const onStarted = vi.fn();
    render(GenerateButton, { props: { onNeedKey, onStarted } });

    const cta = screen.getByRole('button', { name: /开始生成/ });
    // Force-fire even though disabled; the handler is a defensive guard,
    // not a real interaction path.
    await fireEvent.click(cta);

    expect(submitGenerateMock).not.toHaveBeenCalled();
    expect(onStarted).not.toHaveBeenCalled();
    // No key CTA, so onNeedKey shouldn't be auto-fired by the primary.
    expect(onNeedKey).not.toHaveBeenCalled();
  });
});

describe('GenerateButton — noPrompts state', () => {
  it('with key but no prompts, the primary CTA is disabled and the upload hint is shown', () => {
    settings.apiKey = 'sk-test';
    // prompts.total stays at 0
    render(GenerateButton, { props: {} });

    const cta = screen.getByRole('button', { name: /开始生成/ });
    expect((cta as HTMLButtonElement).disabled).toBe(true);
    // The noPrompts hint is plain text, not a button — verify by text content.
    expect(screen.getByText(/先上传\s*prompts\.json/)).toBeTruthy();
  });

  it('clicking the disabled primary CTA does not call submitGenerate', async () => {
    settings.apiKey = 'sk-test';
    const onStarted = vi.fn();
    render(GenerateButton, { props: { onStarted } });

    const cta = screen.getByRole('button', { name: /开始生成/ });
    await fireEvent.click(cta);
    expect(submitGenerateMock).not.toHaveBeenCalled();
    expect(onStarted).not.toHaveBeenCalled();
  });
});

describe('GenerateButton — running state', () => {
  it('when task.status === "running", the button is disabled and shows "生成中"', () => {
    settings.apiKey = 'sk-test';
    setPrompts({ fileName: 'p.json', text: '[]', total: 3 });
    currentTask.status = 'running';

    render(GenerateButton, { props: {} });

    // The running label is "生成中…"
    const btn = screen.getByRole('button', { name: /生成中/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('GenerateButton — happy path', () => {
  it('does not add playful scale/rotate hover motion to the idle Sparkles icon', () => {
    // Commercial polish pass: the CTA can be prominent without the
    // icon doing a marketing-site wiggle on hover. Keep state changes and
    // loader/success/error motion; remove hover scale/rotate from idle.
    settings.apiKey = 'sk-test';
    setPrompts({ fileName: 'prompts.json', text: '[]', total: 1 });
    render(GenerateButton, { props: {} });

    const cta = screen.getByRole('button', { name: /开始生成/ });
    const icon = cta.querySelector('svg');
    expect(icon).not.toBeNull();
    expect(icon!.getAttribute('class') || '').not.toContain('group-hover:scale');
    expect(icon!.getAttribute('class') || '').not.toContain('group-hover:rotate');
  });

  it('with key + prompts, clicking submits and fires onStarted with the returned task id', async () => {
    settings.apiKey = 'sk-test';
    setPrompts({ fileName: 'prompts.json', text: '[{"id":"x"}]', total: 2 });
    submitGenerateMock.mockResolvedValue({ task_id: 'task-42', status: 'queued' });

    const onStarted = vi.fn();
    render(GenerateButton, { props: { onStarted } });

    const btn = screen.getByRole('button', { name: /开始生成/ });
    await fireEvent.click(btn);

    await waitFor(() => {
      expect(submitGenerateMock).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(onStarted).toHaveBeenCalledWith('task-42');
    });

    // Sanity check on the request payload — we forward prompts text + settings.
    // The component now uses resolveRequestParams, so the openai-compatible
    // path returns {apiKey, endpoint, model} as-is.
    const payload = submitGenerateMock.mock.calls[0][0];
    expect(payload.prompts_path).toBe('prompts.json');
    expect(payload.prompts_text).toBe('[{"id":"x"}]');
    expect(payload.api_key).toBe('sk-test');
  });

  it('with MiniMax model selected, MiniMaxApiKey is used and MiniMaxEndpoint is sent', async () => {
    // Switch to a MiniMax preset; MiniMaxApiKey/Endpoint become the
    // resolved source. This locks in the provider-aware fix.
    settings.model = 'MiniMax image';
    settings.MiniMaxApiKey = 'mm-key';
    settings.MiniMaxEndpoint = 'https://api.minimaxi.com/v1/image_generation';
    settings.apiKey = ''; // openai key empty — must not be sent
    setPrompts({ fileName: 'p.json', text: '[]', total: 1 });
    submitGenerateMock.mockResolvedValue({ task_id: 'mm-task', status: 'queued' });

    const onStarted = vi.fn();
    render(GenerateButton, { props: { onStarted } });

    const btn = screen.getByRole('button', { name: /开始生成/ });
    expect((btn as HTMLButtonElement).disabled).toBe(false);

    await fireEvent.click(btn);
    await waitFor(() => {
      expect(submitGenerateMock).toHaveBeenCalledTimes(1);
    });
    const payload = submitGenerateMock.mock.calls[0][0];
    expect(payload.api_key).toBe('mm-key');
    expect(payload.endpoint).toBe('https://api.minimaxi.com/v1/image_generation');
    expect(payload.model).toBe('MiniMax image');
  });
});

/**
 * P0-B coverage: GenerateButton's batch CTA was re-done into a 5-state
 * button. The disabled-reason chip now carries an `id` so the primary
 * CTA can reference it via `aria-describedby`. The running state uses
 * the new `spin-smooth` keyframe (NOT the default `animate-spin`), and
 * the optional onCancel badge is exposed with `aria-keyshortcuts` for
 * future Escape-binding. These tests lock the visible copy + a11y
 * wiring WITHOUT altering the prior noKey / noPrompts contract.
 */
describe('GenerateButton — P0-B disabled chip + running keyframes + cancel a11y', () => {
  it('keeps the "前往设置" hint button and wires the chip via aria-describedby (regression for noKey)', () => {
    // No apiKey set → chip is a real button.
    render(GenerateButton, { props: {} });

    // Prior contract — hint is reachable by its accessible name.
    const hint = screen.getByRole('button', { name: /前往.*API.*密钥/ });
    expect(hint).toBeTruthy();
    expect(hint.id).toBe('generate-cta-reason');

    // Primary CTA must point at the chip so screen readers announce
    // the prerequisite on focus.
    const cta = screen.getByRole('button', { name: /开始生成/ });
    expect(cta.getAttribute('aria-describedby')).toBe('generate-cta-reason');
  });

  it('keeps the "先上传 prompts.json" text and wires the chip via aria-describedby (regression for noPrompts)', () => {
    settings.apiKey = 'sk-test';
    // prompts.total stays at 0 — chip is a passive <span role="status">.
    render(GenerateButton, { props: {} });

    // Prior contract — visible hint text remains in zh-CN.
    expect(screen.getByText(/先上传\s*prompts\.json/)).toBeTruthy();
    const chip = document.getElementById('generate-cta-reason');
    expect(chip).not.toBeNull();
    expect(chip!.tagName.toLowerCase()).toBe('span');
    expect(chip!.getAttribute('role')).toBe('status');

    // Primary CTA points at the chip too.
    const cta = screen.getByRole('button', { name: /开始生成/ });
    expect(cta.getAttribute('aria-describedby')).toBe('generate-cta-reason');
  });

  it('uses spin-smooth for the loader and emits a polite live-region while running (no animate-spin)', () => {
    settings.apiKey = 'sk-test';
    setPrompts({ fileName: 'p.json', text: '[]', total: 3 });
    currentTask.status = 'running';

    render(GenerateButton, { props: {} });

    // The CTA mirrors the running state — label "生成中" with progress.
    const btn = screen.getByRole('button', { name: /生成中/ }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    // Word-boundary match — Loader2 carries spin-smooth, NOT animate-spin.
    expect(btn.querySelector('svg.spin-smooth')).not.toBeNull();
    expect(btn.querySelector('svg.animate-spin')).toBeNull();
    // Polite live-region announces the same label to SR users.
    const liveRegions = btn.querySelectorAll('span.sr-only[aria-live="polite"]');
    expect(liveRegions.length).toBeGreaterThan(0);
    const runningLive = Array.from(liveRegions).find((el) => /生成中/.test(el.textContent || ''));
    expect(runningLive).toBeTruthy();
  });

  it('renders the onCancel badge with aria-keyshortcuts="Escape" when onCancel is provided and a task is running', () => {
    settings.apiKey = 'sk-test';
    setPrompts({ fileName: 'p.json', text: '[]', total: 2 });
    currentTask.status = 'running';

    const onCancel = vi.fn();
    render(GenerateButton, { props: { onCancel } });

    // The cancel control is a button-equivalent span inside the primary CTA.
    const cancelBadge = screen.getByRole('button', { name: /取消/ });
    expect(cancelBadge).toBeTruthy();
    expect(cancelBadge.getAttribute('aria-keyshortcuts')).toBe('Escape');
    // The badge is keyboard-activatable (Enter / Space) even though it's a span.
    expect(cancelBadge.getAttribute('tabindex')).toBe('0');
  });
});
