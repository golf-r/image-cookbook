// @vitest-environment happy-dom
//
// Unit tests for the ProviderSummaryCard component.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/svelte';

import ProviderSummaryCard from '../../src/lib/components/ProviderSummaryCard.svelte';
import { settings, resetSettings, MODEL_PRESETS } from '../../src/lib/stores/settings.svelte';

beforeEach(() => {
  resetSettings();
  settings.apiKey = '';
  settings.MiniMaxApiKey = '';
});

afterEach(() => {
  cleanup();
});

describe('ProviderSummaryCard — row rendering', () => {
  it('renders one row per preset (two by default)', () => {
    render(ProviderSummaryCard);
    expect(MODEL_PRESETS.length).toBe(2);
    expect(screen.getByText('gpt-image-2')).toBeTruthy();
    expect(screen.getByText('MiniMax image')).toBeTruthy();
  });

  it('renders the provider tag, endpoint (mono) and masked-key text on each row', () => {
    settings.apiKey = 'sk-abcdefghij';
    render(ProviderSummaryCard);

    expect(screen.getAllByText('openai-compatible').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('MiniMax')).toBeTruthy();
    expect(screen.getAllByText(/images\/generations/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('sk-…ij').length).toBeGreaterThan(0);
  });
});

describe('ProviderSummaryCard — active row', () => {
  it('marks the row matching settings.model with aria-current="true"', () => {
    settings.model = 'gpt-image-2';
    render(ProviderSummaryCard);

    const activeRow = screen.getByRole('button', { name: /选择 gpt-image-2/ });
    expect(activeRow.getAttribute('aria-current')).toBe('true');

    const MiniMaxRow = screen.getByRole('button', { name: /选择 MiniMax image/ });
    expect(MiniMaxRow.getAttribute('aria-current')).toBeNull();
  });

  it('switching settings.model updates the active row', async () => {
    settings.model = 'gpt-image-2';
    render(ProviderSummaryCard);
    expect(screen.getByRole('button', { name: /选择 gpt-image-2/ }).getAttribute('aria-current')).toBe('true');

    settings.model = 'MiniMax image';
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /选择 MiniMax image/ }).getAttribute('aria-current')).toBe('true');
    });
  });
});

describe('ProviderSummaryCard — missing-key CTA', () => {
  it('shows the amber CTA for the MiniMax row when no key is configured', () => {
    settings.MiniMaxApiKey = '';
    settings.apiKey = '';
    render(ProviderSummaryCard);

    const cta = screen.getByRole('button', { name: /前往设置填入 MiniMax image 密钥/ });
    expect(cta).toBeTruthy();
  });

  it('shows the CTA on the openai-compatible row when apiKey is empty', () => {
    settings.apiKey = '';
    settings.MiniMaxApiKey = '';
    render(ProviderSummaryCard);

    const ctas = screen.getAllByRole('button', { name: /前往设置填入/ });
    expect(ctas.length).toBeGreaterThanOrEqual(2);
  });

  it('clicking the MiniMax CTA fires onNeedApiKey with "MiniMax"', async () => {
    settings.apiKey = '';
    settings.MiniMaxApiKey = '';
    const onNeedApiKey = vi.fn();
    render(ProviderSummaryCard, { props: { onNeedApiKey } });

    const cta = screen.getByRole('button', { name: /前往设置填入 MiniMax image 密钥/ });
    await fireEvent.click(cta);

    expect(onNeedApiKey).toHaveBeenCalledWith('MiniMax');
  });

  it('clicking the openai-compatible CTA fires onNeedApiKey with "openai-compatible"', async () => {
    settings.apiKey = '';
    settings.MiniMaxApiKey = 'sk-mm-set';
    const onNeedApiKey = vi.fn();
    render(ProviderSummaryCard, { props: { onNeedApiKey } });

    const cta = screen.getByRole('button', { name: /前往设置填入 gpt-image-2 密钥/ });
    await fireEvent.click(cta);

    expect(onNeedApiKey).toHaveBeenCalledWith('openai-compatible');
  });
});

describe('ProviderSummaryCard — row activation', () => {
  it('clicking a row body (outside the CTA) updates settings.model', async () => {
    settings.apiKey = 'sk-abcdefghij';
    settings.MiniMaxApiKey = '';
    render(ProviderSummaryCard);

    const gptRow = screen.getByRole('button', { name: /选择 gpt-image-2/ });
    await fireEvent.click(gptRow);

    expect(settings.model).toBe('gpt-image-2');
  });
});

describe('ProviderSummaryCard — reactivity', () => {
  it('reflects changes to settings.apiKey in the masked-key display', async () => {
    settings.apiKey = '';
    render(ProviderSummaryCard);

    expect(screen.getAllByText('未设置').length).toBeGreaterThan(0);

    settings.apiKey = 'sk-abcdefghij';

    await waitFor(() => {
      expect(screen.getAllByText('sk-…ij').length).toBeGreaterThan(0);
    });
  });

  it('reflects settings.MiniMaxApiKey in the MiniMax row masked-key display', async () => {
    settings.MiniMaxApiKey = '';
    render(ProviderSummaryCard);

    expect(screen.getByRole('button', { name: /前往设置填入 MiniMax image 密钥/ })).toBeTruthy();

    settings.MiniMaxApiKey = 'sk-mmabcdefghij';

    await waitFor(() => {
      expect(screen.getAllByText('sk-…ij').length).toBeGreaterThan(0);
    });
  });
});