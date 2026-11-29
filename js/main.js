import { SoundEngine } from './audio.js';
import { RaceNetwork, generateRoomCode } from './network.js';
import { GyroController } from './controller.js';
import { RacingGame } from './game.js';

function getRouteInfo() {
  const hash = window.location.hash || '';
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'controller') {
    return { mode: 'controller', room: (params.get('room') || '').trim().toUpperCase() };
  }
  if (hash.startsWith('#controller/')) {
    return { mode: 'controller', room: hash.replace('#controller/', '').trim().toUpperCase() };
  }
  return { mode: 'host', room: '' };
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('hud-toast');
  const txt = document.getElementById('hud-toast-text');
  if (!el || !txt) return;
  txt.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.style.opacity = '0';
  }, 1900);
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('컨트롤러 링크 복사 완료');
  } catch {}
  document.body.removeChild(ta);
}

function bootstrap() {
  if (typeof window.lucide !== 'undefined') {
    window.lucide.createIcons();
  }

  const route = getRouteInfo();
  const ROOM_ID = route.room || generateRoomCode();
  const sound = new SoundEngine();
  const network = new RaceNetwork(ROOM_ID);
  const controller = new GyroController(network);

  let game = null;
  let hostInitialized = false;

  function ensureHostInitialized() {
    if (hostInitialized) return;
    hostInitialized = true;
    game = new RacingGame({
      sound,
      onTelemetry: data => network.sendTelemetry(data),
      onToast: showToast
    });
    game.init();
    renderQRCode();
    network.initHost();
  }

  function getControllerUrl(overrideBase) {
    let base = (overrideBase || '').trim();
    if (!base) {
      const href = window.location.href;
      if (href.startsWith('http://') || href.startsWith('https://')) {
        base = href.split('#')[0].split('?')[0];
      } else {
        base = 'https://shaunkimdev.github.io/gogoracing/';
      }
    }
    base = base.split('#')[0].split('?')[0];
    return `${base}?mode=controller&room=${ROOM_ID}`;
  }

  function renderQRCode(overrideBase) {
    const container = document.getElementById('qr-container');
    if (!container) return;
    container.innerHTML = '';

    const url = getControllerUrl(overrideBase);
    const urlInput = document.getElementById('custom-host-url');
    if (urlInput && !overrideBase && window.location.href.startsWith('http')) {
      urlInput.value = window.location.href.split('#')[0].split('?')[0];
    }

    const codeEl = document.getElementById('qr-room-code');
    if (codeEl) codeEl.textContent = ROOM_ID;

    const warnEl = document.getElementById('qr-local-warning');
    if (warnEl) {
      const isLocal = url.includes('localhost') || url.includes('127.0.0.1');
      warnEl.classList.toggle('hidden', !isLocal);
    }

    if (typeof window.QRCode !== 'undefined') {
      try {
        new window.QRCode(container, {
          text: url,
          width: 174,
          height: 174,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel.M
        });
      } catch {
        container.innerHTML = `<div class="text-xs text-slate-300 p-3">QR 생성 오류 — 룸 코드: <b>${ROOM_ID}</b></div>`;
      }
    } else {
      container.innerHTML = `<div class="text-xs text-slate-300 p-3">룸 코드: <b>${ROOM_ID}</b></div>`;
    }
  }

  function setHostConnectionUI(connected, label) {
    const dot = document.getElementById('conn-dot');
    const lbl = document.getElementById('conn-label');
    const pMsg = document.getElementById('peer-status-msg');

    if (connected) {
      if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]';
      if (lbl) lbl.textContent = label || '스마트폰 핸들 연결됨';
      if (pMsg) {
        pMsg.innerHTML =
          '<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span class="text-emerald-300 font-bold">스마트폰 핸들이 연결되었습니다!</span>';
      }
    } else {
      if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 pulse-dot';
      if (lbl) lbl.textContent = label || '스마트폰 핸들 연결 (QR)';
      if (pMsg) {
        pMsg.innerHTML =
          '<span class="w-2 h-2 rounded-full bg-amber-400 pulse-dot"></span><span>스마트폰 QR 스캔 대기 중...</span>';
      }
    }
  }

  // Network Callbacks
  let wasRemoteConnected = false;
  network.onHostStatus = (connected, msg) => {
    setHostConnectionUI(connected, msg);
    if (!connected) {
      wasRemoteConnected = false;
      if (game) game.clearRemoteConnection();
    } else if (!wasRemoteConnected) {
      wasRemoteConnected = true;
      showToast('스마트폰 자이로 핸들이 연결되었습니다!');
      const modal = document.getElementById('qr-modal');
      if (modal) modal.classList.add('hidden');
      if (game && !game.state.started && game.state.countdown <= 0) {
        game.resetRace(true);
      }
    }
  };

  network.onControllerInput = data => {
    if (!wasRemoteConnected) {
      wasRemoteConnected = true;
      setHostConnectionUI(true, '스마트폰 핸들 연결됨');
      const modal = document.getElementById('qr-modal');
      if (modal) modal.classList.add('hidden');
      if (game && !game.state.started && game.state.countdown <= 0) {
        game.resetRace(true);
      }
    }
    if (game) game.applyRemoteInput(data);
  };

  network.onCtrlStatus = (ok, msg) => {
    controller.setConnectionStatus(ok, msg);
  };

  network.onTelemetry = data => {
    controller.updateTelemetry(data);
  };

  // View Switching
  function openControllerView(roomCode) {
    if (game) game.setPaused(true);
    const hv = document.getElementById('host-view');
    const cv = document.getElementById('controller-view');
    if (hv) hv.classList.add('hidden');
    if (cv) {
      cv.classList.remove('hidden');
      cv.classList.add('flex');
    }
    controller.activate(roomCode || ROOM_ID);
  }

  function openHostView() {
    controller.deactivate();
    const hv = document.getElementById('host-view');
    const cv = document.getElementById('controller-view');
    if (cv) {
      cv.classList.add('hidden');
      cv.classList.remove('flex');
    }
    if (hv) hv.classList.remove('hidden');
    ensureHostInitialized();
    if (game) {
      game.setPaused(false);
      game.onResize();
    }
  }

  // Bind UI & Keyboard Events
  function bindEvents() {
    controller.initUI();

    window.addEventListener('keydown', e => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (!game) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') game.keyInput.accel = true;
      if (k === 'arrowdown' || k === 's') game.keyInput.brake = true;
      if (k === 'arrowleft' || k === 'a') game.keyInput.left = true;
      if (k === 'arrowright' || k === 'd') game.keyInput.right = true;
      if (k === 'shift' || e.code === 'Space') {
        game.keyInput.nitro = true;
        if (e.code === 'Space') e.preventDefault();
      }
      if (k === 'c') game.toggleCamera();
      if (k === 'l') game.cycleTheme();
      if (k === 'r') {
        sound.init();
        game.resetRace(true);
      }
    });

    window.addEventListener('keyup', e => {
      if (!game) return;
      const k = e.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') game.keyInput.accel = false;
      if (k === 'arrowdown' || k === 's') game.keyInput.brake = false;
      if (k === 'arrowleft' || k === 'a') game.keyInput.left = false;
      if (k === 'arrowright' || k === 'd') game.keyInput.right = false;
      if (k === 'shift' || e.code === 'Space') game.keyInput.nitro = false;
    });

    // Host on-screen touch fallback controls (small screens)
    const bindHold = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      const on = ev => {
        ev.preventDefault();
        sound.init();
        if (game) game.keyInput[key] = true;
      };
      const off = ev => {
        ev.preventDefault();
        if (game) game.keyInput[key] = false;
      };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointerleave', off);
      el.addEventListener('pointercancel', off);
    };
    bindHold('host-left', 'left');
    bindHold('host-right', 'right');
    bindHold('host-gas', 'accel');
    bindHold('host-brake', 'brake');

    // Host HUD Buttons
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    on('btn-open-qr', () => {
      const inp = document.getElementById('custom-host-url');
      renderQRCode(inp ? inp.value : '');
      const modal = document.getElementById('qr-modal');
      if (modal) modal.classList.remove('hidden');
    });

    on('btn-close-qr', () => {
      const modal = document.getElementById('qr-modal');
      if (modal) modal.classList.add('hidden');
      if (game && !game.state.started && game.state.countdown <= 0) {
        sound.init();
        game.resetRace(true);
      }
    });

    on('btn-start-race', () => {
      sound.init();
      const modal = document.getElementById('qr-modal');
      if (modal) modal.classList.add('hidden');
      if (game) game.resetRace(true);
    });

    on('btn-update-qr', () => {
      const inp = document.getElementById('custom-host-url');
      renderQRCode(inp ? inp.value : '');
      showToast('QR코드가 갱신되었습니다');
    });

    on('btn-copy-link', () => {
      const inp = document.getElementById('custom-host-url');
      const url = getControllerUrl(inp ? inp.value : '');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(url)
          .then(() => showToast('컨트롤러 링크 복사 완료'))
          .catch(() => fallbackCopy(url));
      } else {
        fallbackCopy(url);
      }
    });

    on('btn-open-controller-preview', () => openControllerView(ROOM_ID));
    on('btn-switch-controller', () => openControllerView(ROOM_ID));
    on('btn-ctrl-back-host', () => openHostView());
    on('btn-camera', () => game && game.toggleCamera());
    on('btn-theme', () => game && game.cycleTheme());

    on('btn-sound', () => {
      sound.init();
      const muted = sound.toggleMute();
      const icon = document.getElementById('sound-icon');
      if (icon) icon.setAttribute('data-lucide', muted ? 'volume-x' : 'volume-2');
      if (typeof window.lucide !== 'undefined') window.lucide.createIcons();
    });

    on('btn-restart', () => {
      sound.init();
      if (game) game.resetRace(true);
    });

    on('btn-play-again', () => {
      sound.init();
      if (game) game.resetRace(true);
    });
  }

  bindEvents();

  if (route.mode === 'controller') {
    openControllerView(route.room || ROOM_ID);
  } else {
    ensureHostInitialized();
  }

  // Main Animation Loop
  let lastFrame = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    if (game && !controller.active) {
      game.step(dt);
    }
  }
  requestAnimationFrame(animate);
}

window.addEventListener('DOMContentLoaded', bootstrap);
