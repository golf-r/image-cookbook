export type WsMessage =
  | { type: 'snapshot'; status: string; progress: string; results: any[]; summary: string }
  | { type: 'progress'; completed: number; total: number; current_id: string | null }
  | { type: 'log'; line: string }
  | { type: 'done'; summary: string; results?: any[] }
  | { type: 'error'; message: string };

export interface WsHandlers {
  onMessage: (msg: WsMessage) => void;
  onOpen?: () => void;
  onClose?: () => void;
}

export function openTaskSocket(taskId: string, handlers: WsHandlers): () => void {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const url = `${proto}://${location.host}/ws/tasks/${taskId}`;
  let ws: WebSocket | null = null;
  let stopped = false;
  let backoff = 1000;

  function connect() {
    if (stopped) return;
    ws = new WebSocket(url);
    ws.onopen = () => { backoff = 1000; handlers.onOpen?.(); };
    ws.onmessage = (ev) => {
      try { handlers.onMessage(JSON.parse(ev.data)); } catch { /* ignore */ }
    };
    ws.onclose = () => {
      handlers.onClose?.();
      if (stopped) return;
      setTimeout(connect, backoff);
      backoff = Math.min(backoff * 2, 30_000);
    };
    ws.onerror = () => ws?.close();
  }
  connect();

  return () => { stopped = true; ws?.close(); };
}
