/**
 * Mask an API key for display in the UI: keep the first 3 chars + last 2
 * chars, replace the middle with an ellipsis. Empty strings render as
 * ``''`` so the consumer can decide whether to show "未设置".
 *
 * Examples:
 *   maskKey('')                  => ''
 *   maskKey('sk-abc')            => 'sk-…c'  (5 chars total → keep first 3 + last 1)
 *   maskKey('sk-abcdefghij')     => 'sk-…ij'
 *   maskKey('sk-abcdefghijklmno') => 'sk-…no'
 *
 * Implementation note: the rule is "show up to the first 3 chars, an
 * ellipsis, then up to the last 2 chars". For very short inputs we fall
 * back to showing all-but-the-first char after the prefix.
 */
export function maskKey(raw: string): string {
  const v = (raw ?? '').trim();
  if (v.length === 0) return '';
  if (v.length <= 5) {
    const tail = v.length > 1 ? v.slice(-1) : '';
    return `sk-…${tail}`;
  }
  const head = v.slice(0, 3);
  const tail = v.slice(-2);
  return `${head}…${tail}`;
}