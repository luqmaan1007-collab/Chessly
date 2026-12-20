#!/usr/bin/env bash
set -euo pipefail

APP_DIR="${CHESSLY_FRONTEND_DIR:-$HOME/chess}"
APP_FILE="$APP_DIR/app.js"

if [ ! -f "$APP_FILE" ]; then
  echo "ERROR: $APP_FILE was not found."
  echo "Set CHESSLY_FRONTEND_DIR to the folder containing your app.js."
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
cp "$APP_FILE" "$APP_FILE.backup-live-broadcast-$STAMP"

python3 - "$APP_FILE" <<'PY'
from pathlib import Path
import sys

p = Path(sys.argv[1])
s = p.read_text()
if "Chessly consent-gated live match broadcasts" in s:\n    print("Live broadcast frontend patch is already installed.")\n    raise SystemExit(0)\n
backend = "const backendUrl=()=>String(localStorage.luqbrBackendUrl||'').trim().replace(/\\/$/,'');"
socket = "window.io(backendUrl(),{transports:['websocket','polling'],auth:{token},reconnection:true})"
game = "G.net={server:true,gameId,localWhite:white,opponentUid:oppUid}"
message = "Server games are private to their two players in this version. Spectator endpoints are not part of the backend API yet."

required = [("backend URL helper", backend), ("Socket.IO connection", socket),
            ("server game state", game), ("old private-game notice", message)]
missing = [name for name, marker in required if marker not in s]
if missing:
    print("NO CHANGES MADE. These expected app.js anchors were not found:")
    for item in missing:
        print(" - " + item)
    print("Your local app.js differs from the version this patch targets.")
    raise SystemExit(2)

helper = r"""
/* Chessly consent-gated live match broadcasts */
(()=>{
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cache = new Map();
  let watching = null;
  let viewer = null;
  const token = () => window.__chesslyToken || '';
  const api = async (path, body) => {
    const t = token();
    if (!t) throw new Error('Sign in to Chessly first.');
    const r = await fetch(backendUrl()+path, {
      method: body ? 'POST' : 'GET',
      headers: {'Authorization':'Bearer '+t,'Content-Type':'application/json'},
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(()=>({}));
    if (!r.ok) throw new Error(data.error || 'Request failed');
    return data;
  };
  const piece = {K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
  function boardHtml(fen) {
    const rows = String(fen||'').split(' ')[0].split('/');
    if (rows.length !== 8) return '<p>Board unavailable</p>';
    let cells = '';
    rows.forEach((row, ri) => {
      let expanded = '';
      for (const ch of row) expanded += /[1-8]/.test(ch) ? ' '.repeat(Number(ch)) : ch;
      for (let ci=0; ci<8; ci++) {
        const ch = expanded[ci] || ' ';
        const dark = (ri+ci)%2===1;
        cells += '<div style="aspect-ratio:1;display:grid;place-items:center;background:'+(dark?'#78916f':'#e7e4d8')+';font-size:clamp(20px,5.7vw,38px);color:'+(ch===ch.toUpperCase()?'#fff':'#17251c')+';text-shadow:0 1px 3px #333">'+(piece[ch]||'')+'</div>';
      }
    });
    return '<div style="display:grid;grid-template-columns:repeat(8,1fr);width:100%;max-width:520px;margin:auto;border:3px solid #29382e;border-radius:8px;overflow:hidden">'+cells+'</div>';
  }
  function ensureViewer() {
    if (viewer) return viewer;
    viewer = document.createElement('div');
    viewer.id = 'chesslyBroadcastViewer';
    viewer.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#101713;color:#f5f7f4;padding:16px;overflow:auto;display:none;font:14px system-ui';
    document.body.appendChild(viewer);
    return viewer;
  }
  function showViewer(card) {
    watching = card.gameId;
    const el = ensureViewer();
    const moves = (card.moves||[]).slice(-24).map(m=>esc(m.san||'')).filter(Boolean).join(' · ');
    el.innerHTML = '<div style="max-width:650px;margin:auto"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><b style="color:#76e39b">● LIVE MATCH</b><button onclick="window.__chesslyCloseBroadcast()" style="padding:9px 14px;border:1px solid #526356;border-radius:9px;background:#1e2b23;color:white">Close</button></div><h2 style="margin:14px 0 4px">'+esc(card.whitePlayer?.name)+' vs '+esc(card.blackPlayer?.name)+'</h2><p style="color:#aab8ad;margin:0 0 14px">'+esc(card.mode)+' · '+esc(card.timeControl)+'</p>'+boardHtml(card.fen)+'<div style="display:flex;justify-content:space-between;margin:12px 0;font-weight:700"><span>White: '+esc(card.whitePlayer?.rating)+'</span><span>Black: '+esc(card.blackPlayer?.rating)+'</span></div><div style="background:#1b2820;border-radius:10px;padding:12px;margin-top:12px"><b>Moves</b><p style="line-height:1.8;overflow-wrap:anywhere">'+(moves||'Game started — waiting for moves')+'</p></div></div>';
    el.style.display = 'block';
  }
  window.__chesslyCloseBroadcast = () => {
    if (watching && window.__chesslyBroadcastSocket) window.__chesslyBroadcastSocket.emit('broadcast:leave',{gameId:watching});
    watching = null;
    if (viewer) viewer.style.display = 'none';
  };
  window.__chesslyWatchBroadcast = gameId => {
    const card = cache.get(gameId);
    if (!card) return;
    const socket = window.__chesslyBroadcastSocket;
    if (!socket || !socket.connected) { alert('Live connection is not ready. Reopen Tournaments in a moment.'); return; }
    socket.emit('broadcast:join',{gameId},ack=>{
      if (!ack?.ok) { alert(ack?.error || 'This match is no longer public.'); return; }
      showViewer(ack.game || card);
    });
  };
  window.__chesslyLoadBroadcasts = async () => {
    const host = document.getElementById('chesslyLiveBroadcastFeed');
    if (!host) return;
    host.innerHTML = '<p style="color:#9eaaa0">Loading live matches…</p>';
    try {
      const search = document.getElementById('chesslyBroadcastSearch')?.value || '';
      const data = await api('/api/broadcasts?search='+encodeURIComponent(search));
      cache.clear();
      const cards = data.broadcasts || [];
      cards.forEach(c=>cache.set(c.gameId,c));
      if (!cards.length) { host.innerHTML = '<p style="color:#9eaaa0;padding:14px">No public live matches right now. A match appears only when both players allow broadcasting.</p>'; return; }
      host.innerHTML = cards.map(c=>'<article style="padding:14px;margin:10px 0;border:1px solid #34463a;border-radius:14px;background:#18231c"><div style="display:flex;justify-content:space-between;gap:8px"><b>'+esc(c.whitePlayer?.name)+' vs '+esc(c.blackPlayer?.name)+'</b><span style="color:#76e39b">● LIVE</span></div><p style="color:#aab8ad;margin:7px 0">'+esc(c.mode)+' · '+esc(c.timeControl)+'</p><button onclick="window.__chesslyWatchBroadcast(&quot;'+esc(c.gameId)+'&quot;)" style="padding:10px 15px;border:0;border-radius:9px;background:#4b9b68;color:white;font-weight:700">Watch match</button></article>').join('');
    } catch (e) { host.innerHTML = '<p style="color:#ffb4a9;padding:12px">'+esc(e.message)+'</p>'; }
  };
  window.__chesslyAttachBroadcastSocket = socket => {
    window.__chesslyBroadcastSocket = socket;
    if (!socket.__chesslyBroadcastHandlers) {
      socket.__chesslyBroadcastHandlers = true;
      socket.on('broadcast:available',()=>window.__chesslyLoadBroadcasts());
      socket.on('broadcast:removed',event=>{
        cache.delete(event?.gameId);
        if (watching===event?.gameId) window.__chesslyCloseBroadcast();
        window.__chesslyLoadBroadcasts();
      });
      socket.on('broadcast:updated',card=>{
        cache.set(card.gameId,card);
        if (watching===card.gameId) showViewer(card);
      });
    }
    return socket;
  };
  window.__chesslyShowBroadcastToggle = () => {
    const gameState = typeof G !== 'undefined' ? G : null;
    if (!gameState?.net?.server || !gameState.net.gameId || gameState.res) return;
    let button = document.getElementById('chesslyBroadcastConsent');
    if (!button) {
      button = document.createElement('button');
      button.id = 'chesslyBroadcastConsent';
      button.style.cssText = 'position:fixed;right:12px;bottom:84px;z-index:99999;padding:11px 14px;border:1px solid #55735d;border-radius:12px;background:#17251c;color:white;font:700 12px system-ui;box-shadow:0 4px 18px #0006';
      document.body.appendChild(button);
    }
    const key = 'chesslyBroadcastConsent:'+gameState.net.gameId;
    const paint = () => { const on=localStorage.getItem(key)==='1'; button.textContent=on?'LIVE BROADCAST: ON':'ENABLE LIVE BROADCAST'; };
    paint();
    button.onclick = async () => {
      const enabled = localStorage.getItem(key)!=='1';
      button.disabled = true;
      try {
        const result = await api('/api/games/'+encodeURIComponent(gameState.net.gameId)+'/broadcast',{enabled});
        localStorage.setItem(key,enabled?'1':'0');
        paint();
        alert(result.broadcastLive ? 'Both players agreed. This match is now public.' : enabled ? 'Your consent is saved. The match becomes public only when the other player also agrees.' : 'Broadcasting disabled. The match is removed from the live feed.');
      } catch(e) { alert(e.message); }
      finally { button.disabled=false; }
    };
  };
})();
"""
s = s.replace(backend, backend + "\n" + helper, 1)
s = s.replace(socket, "(window.__chesslyToken=token,window.__chesslyAttachBroadcastSocket(window.io(backendUrl(),{transports:['websocket','polling'],auth:{token},reconnection:true})))", 1)
s = s.replace(game, game + ";setTimeout(window.__chesslyShowBroadcastToggle,0)", 1)
feed = '<section style="margin-top:18px;padding:14px;border:1px solid #34463a;border-radius:14px;background:#18231c"><h3 style="font-weight:900;margin-bottom:8px">LIVE MATCHES</h3><p style="font-size:12px;color:#aab8ad;margin-bottom:10px">Only matches approved by both players appear here.</p><input id="chesslyBroadcastSearch" oninput="window.__chesslyLoadBroadcasts()" placeholder="Search player username…" style="width:100%;padding:11px;border-radius:9px;background:#101713;color:white;border:1px solid #405346"><button onclick="window.__chesslyLoadBroadcasts()" style="margin-top:9px;padding:9px 13px;border-radius:9px;background:#355d42;color:white;font-weight:700">Refresh live matches</button><div id="chesslyLiveBroadcastFeed" style="max-height:65vh;overflow-y:auto;margin-top:10px"><p style="color:#9eaaa0">Tap refresh to load live matches.</p></div></section>'
s = s.replace(message, feed, 1)
p.write_text(s)
print("Patched:", p)
PY

echo "Frontend broadcast controls/feed added."
echo "Backup: $APP_FILE.backup-live-broadcast-$STAMP"
