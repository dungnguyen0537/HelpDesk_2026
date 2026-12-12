import { isBackendSession } from '../api/axiosClient';

const BROADCAST_CHANNEL_NAME = 'helpdesk_ticket_realtime_v1';

let sharedChannel = null;
function getBroadcastChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    } catch {
      sharedChannel = null;
    }
  }
  return sharedChannel;
}

export function publishCrossTabTicketEvent(payload) {
  const ch = getBroadcastChannel();
  if (!ch || !payload) return;
  try {
    ch.postMessage(payload);
  } catch {
    // Ignore serialization errors
  }
}

function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL || '/api';
  return configured.replace(/\/$/, '');
}

function resolveWebSocketUrl() {
  if (typeof window === 'undefined') return '';
  const apiBase = resolveApiBaseUrl();
  if (/^https?:\/\//i.test(apiBase)) {
    const parsed = new URL(apiBase);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}${parsed.pathname}/ws/tickets`;
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}${apiBase}/ws/tickets`;
}

/**
 * Connects a ticket detail view to 3 complementary realtime transports:
 * 1. BroadcastChannel (instant < 5ms same-browser multi-tab sync, works even offline)
 * 2. Native WebSocket (/api/ws/tickets with JWT SUBSCRIBE handshake)
 * 3. Authenticated Fetch SSE (/api/tickets/:id/stream with X-Accel-Buffering: no)
 *    + lightweight 3s silent delta fallback when neither WS nor SSE stream is open.
 */
export function connectTicketRealtime({
  ticketId,
  backendId,
  onEvent,
  onSyncFallback,
  onConnectionState,
}) {
  let disposed = false;
  let ws = null;
  let wsPingTimer = null;
  let wsReconnectTimer = null;
  let sseAbortCtrl = null;
  let sseReconnectTimer = null;
  let fallbackInterval = null;

  let wsLive = false;
  let sseLive = false;
  let wsConsecutiveFailures = 0;

  const emitConnectionState = () => {
    if (disposed || typeof onConnectionState !== 'function') return;
    if (wsLive) {
      onConnectionState('WS');
    } else if (sseLive) {
      onConnectionState('SSE');
    } else if (isBackendSession() && backendId) {
      onConnectionState('POLL');
    } else {
      onConnectionState('LOCAL');
    }
  };

  // 1. Same-browser multi-tab BroadcastChannel listener
  let tabChannel = null;
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    try {
      tabChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      tabChannel.onmessage = (ev) => {
        if (disposed || !ev?.data) return;
        const msg = ev.data;
        const matchesTicket =
          String(msg.ticketId) === String(ticketId) ||
          (backendId && msg.backendId && String(msg.backendId) === String(backendId));
        if (matchesTicket && typeof onEvent === 'function') {
          onEvent(msg);
        }
      };
    } catch {
      tabChannel = null;
    }
  }

  // 2. Native WebSocket connection (Backend PostgreSQL session)
  const startWebSocket = () => {
    if (disposed || !backendId || !isBackendSession() || typeof WebSocket === 'undefined') {
      return;
    }
    const token = localStorage.getItem('helpdesk_token');
    if (!token) return;

    const wsUrl = resolveWebSocketUrl();
    if (!wsUrl) return;

    try {
      ws = new WebSocket(wsUrl);
    } catch {
      return;
    }

    ws.onopen = () => {
      if (disposed || !ws) return;
      try {
        ws.send(
          JSON.stringify({
            type: 'SUBSCRIBE',
            token,
            ticketId: Number(backendId),
          })
        );
      } catch {
        // Handled by onclose
      }
      wsPingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'PING' }));
          } catch {}
        }
      }, 25000);
    };

    ws.onmessage = (ev) => {
      if (disposed || !ev?.data) return;
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed.eventType === 'CONNECTED') {
          wsLive = true;
          wsConsecutiveFailures = 0;
          emitConnectionState();
          return;
        }
        if (parsed.eventType === 'PONG') {
          return;
        }
        if (typeof onEvent === 'function') {
          onEvent(parsed);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => {
      wsLive = false;
      wsConsecutiveFailures += 1;
      if (wsPingTimer) {
        clearInterval(wsPingTimer);
        wsPingTimer = null;
      }
      emitConnectionState();
      if (!disposed && isBackendSession()) {
        // Back off WebSocket retries gracefully when SSE stream is already active
        const retryDelay = sseLive
          ? Math.min(45000, 5000 * Math.pow(2, Math.min(wsConsecutiveFailures, 3)))
          : Math.min(15000, 3500 * Math.min(wsConsecutiveFailures, 4));
        wsReconnectTimer = setTimeout(startWebSocket, retryDelay);
      }
    };

    ws.onerror = () => {
      try {
        ws?.close();
      } catch {}
    };
  };

  // 3. Authenticated Fetch SSE stream (passes cleanly through aaPanel/Nginx HTTP/1.1 & HTTP/2)
  const startSseStream = async () => {
    if (disposed || !backendId || !isBackendSession() || typeof fetch === 'undefined') {
      return;
    }
    const token = localStorage.getItem('helpdesk_token');
    if (!token) return;

    sseAbortCtrl = new AbortController();
    const streamUrl = `${resolveApiBaseUrl()}/tickets/${backendId}/stream`;

    try {
      const res = await fetch(streamUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
        signal: sseAbortCtrl.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`SSE HTTP ${res.status}`);
      }

      sseLive = true;
      emitConnectionState();

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (!disposed) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let boundaryIdx;
        while ((boundaryIdx = buffer.indexOf('\n\n')) !== -1) {
          const rawBlock = buffer.slice(0, boundaryIdx);
          buffer = buffer.slice(boundaryIdx + 2);

          const dataLines = rawBlock
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trim());

          if (dataLines.length > 0) {
            const jsonStr = dataLines.join('\n');
            try {
              const parsed = JSON.parse(jsonStr);
              if (parsed.eventType && parsed.eventType !== 'CONNECTED' && typeof onEvent === 'function') {
                onEvent(parsed);
              }
            } catch {
              // Ignore partial/non-JSON comment block
            }
          }
        }
      }
    } catch {
      // Stream ended or proxy rejected long-lived connection
    } finally {
      sseLive = false;
      emitConnectionState();
      if (!disposed && isBackendSession()) {
        sseReconnectTimer = setTimeout(startSseStream, 4000);
      }
    }
  };

  // 4. Silent single-ticket delta check (4s when neither WS nor SSE is live, 16s gentle reconciliation otherwise)
  if (backendId && isBackendSession() && typeof onSyncFallback === 'function') {
    let tickCount = 0;
    fallbackInterval = setInterval(() => {
      if (disposed) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      tickCount += 1;
      if (!wsLive && !sseLive) {
        onSyncFallback();
      } else if (tickCount % 4 === 0) {
        onSyncFallback();
      }
    }, 4000);
  }

  emitConnectionState();
  startWebSocket();
  startSseStream();

  return {
    disconnect: () => {
      disposed = true;
      if (wsPingTimer) clearInterval(wsPingTimer);
      if (wsReconnectTimer) clearTimeout(wsReconnectTimer);
      if (sseReconnectTimer) clearTimeout(sseReconnectTimer);
      if (fallbackInterval) clearInterval(fallbackInterval);
      try {
        sseAbortCtrl?.abort();
      } catch {}
      try {
        ws?.close();
      } catch {}
      try {
        tabChannel?.close();
      } catch {}
    },
  };
}
