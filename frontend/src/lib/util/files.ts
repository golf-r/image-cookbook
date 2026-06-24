// Shared file / format utilities. Centralized so we don't reinvent them
// per-component and to handle the "btoa of a multi-MB buffer" case where
// spreading the Uint8Array into String.fromCharCode blows the JS call stack.

/**
 * Convert an ArrayBuffer (or Uint8Array) to a base64 string in a way that
 * doesn't blow the call stack for large buffers. Uses FileReader when
 * available, falling back to a chunked String.fromCharCode path.
 */
export function arrayBufferToBase64(buf: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);

  // Prefer FileReader — it's offloaded to a browser-native path that's safe
  // for arbitrary sizes and doesn't materialize the whole string in JS.
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      // Copy into a fresh ArrayBuffer so the Blob constructor's strict
      // BlobPart typing (ArrayBufferView<ArrayBuffer>) is satisfied across
      // TypeScript lib versions.
      const copy = new Uint8Array(bytes);
      const blob = new Blob([copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength)]);
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        // result looks like "data:image/png;base64,XXXX" — strip the prefix
        const comma = result.indexOf(',');
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  // Fallback: chunked encoding. 0x8000 chunks keeps each fromCharCode call
  // well under the argument limit while still being reasonably fast.
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return Promise.resolve(btoa(binary));
}

export function fmtBytes(n?: number | null): string {
  if (!n) return '';
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}KB`;
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}

export function fmtTimeShort(ms?: number | null): string {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fmtTime(ms?: number | null): string {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}