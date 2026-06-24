import { render, screen } from '@testing-library/svelte';
import StatusBar from '../../src/lib/components/StatusBar.svelte';

it('shows progress counter when running', () => {
  render(StatusBar, {
    props: { status: 'running', completed: 12, total: 50, startedAt: Date.now() - 60_000 },
  });
  // New bar shows "12/50 · 24%" as a single inline string
  expect(screen.getByText(/12\/50/)).toBeTruthy();
});

it('shows rose text on failed', () => {
  render(StatusBar, { props: { status: 'failed', completed: 0, total: 50 } });
  const el = screen.getByRole('status');
  // The status label span carries the rose text class.
  const label = el.querySelector('span.font-medium');
  expect(label?.className ?? '').toContain('text-rose-500');
});
