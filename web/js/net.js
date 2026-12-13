// WebSocket link to the brain with auto-reconnect.
// The brain address comes from ?brain=host:port, defaulting to the host that served the page.

export function brainHost() {
  return new URLSearchParams(location.search).get('brain') || location.host;
}

// The brain sends a clock every second, so silence means a dead link (e.g. Wi-Fi power saving
// dropped it without a close). After STALE_MS of silence the socket is abandoned and reopened;
// the brain answers every hello with the full current state.
const STALE_MS = 5000;

export function connect(role, onMessage, onStatus = () => {}) {
  let ws;
  let closed = false;
  let lastMessage = 0;
  let retry;

  function open() {
    clearTimeout(retry);
    const sock = new WebSocket(`ws://${brainHost()}/ws`);
    ws = sock;
    lastMessage = Date.now();
    sock.onopen = () => {
      sock.send(JSON.stringify({ type: 'hello', role }));
      onStatus(true);
    };
    sock.onmessage = (e) => {
      lastMessage = Date.now();
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      try { onMessage(msg); } catch (err) { console.error('message handler failed', msg.type, err); }
    };
    sock.onclose = () => {
      if (sock !== ws) return; // an abandoned socket finally closing
      onStatus(false);
      if (!closed) retry = setTimeout(open, 1000);
    };
    sock.onerror = () => sock.close();
  }
  open();

  setInterval(() => {
    if (closed || Date.now() - lastMessage < STALE_MS) return;
    const dead = ws;
    onStatus(false);
    open(); // replace first, so the dead socket's late onclose is ignored
    try { dead.close(); } catch {}
  }, 1000);

  return {
    send(msg) {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    },
    close() {
      closed = true;
      ws.close();
    },
  };
}
