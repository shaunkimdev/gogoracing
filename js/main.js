import { SoundEngine } from './audio.js?v=2.2';
import { RaceNetwork, generateRoomCode } from './network.js?v=2.2';
import { GyroController } from './controller.js?v=2.2';
import { RacingGame } from './game.js?v=2.2';
import { CAR_CATALOG, getCarById } from './carCatalog.js?v=2.2';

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
  let selectedCarId = CAR_CATALOG[0].id;

  function renderCarShowroomCards() {
    const list = document.getElementById('car-selector-list');
    if (!list) return;
    list.innerHTML = '';

    CAR_CATALOG.forEach(car => {
      const hex = '#' + car.paintColor.toString(16).padStart(6, '0');
      const isSel = car.id === selectedCarId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `car-card ${isSel ? 'selected' : ''} w-full text-left rounded-xl p-2.5 flex items-center gap-3 cursor-pointer`;
      btn.innerHTML = `
        <span class="w-4 h-10 rounded-full shrink-0 border border-white/25" style="background:${hex}"></span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono-race text-xs font-extrabold text-white truncate">${car.name}</span>
            <span class="text-[10px] font-semibold text-slate-400 shrink-0">${car.category}</span>
          </div>
          <div class="text-[10px] text-slate-400 truncate mt-0.5">${car.tagline}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        selectedCarId = car.id;
        if (game) game.selectCar(car.id, true);
        renderCarShowroomCards();
        updateSelectedCarSpecs(car);
      });
      list.appendChild(btn);
    });

    updateSelectedCarSpecs(getCarById(selectedCarId));
  }

  function updateSelectedCarSpecs(car) {
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    const setBar = (id, pct) => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${pct}%`;
    };

    setTxt('showroom-car-name', car.name);
    setTxt('showroom-car-cat', car.category);
    setTxt('showroom-car-tagline', car.tagline);
    setTxt('spec-top-kmh', `${Math.round(car.physics.maxSpeedMs * 3.6)} km/h`);

    setBar('spec-bar-speed', car.ratings.speed);
    setBar('spec-bar-accel', car.ratings.accel);
    setBar('spec-bar-handling', car.ratings.handling);
    setBar('spec-bar-braking', car.ratings.braking);
    setBar('spec-bar-drift', car.ratings.drift);
  }

  function openShowroomOverlay() {
    const modal = document.getElementById('qr-modal');
    if (modal) modal.classList.remove('hidden');
    if (game) game.setShowroomMode(true);
    const inp = document.getElementById('custom-host-url');
    renderQRCode(inp ? inp.value : '');
    renderCarShowroomCards();
  }

  function closeShowroomAndRace() {
    const modal = document.getElementById('qr-modal');
    if (modal) modal.classList.add('hidden');
    if (game) {
      game.setShowroomMode(false);
      if (!game.state.started && game.state.countdown <= 0) {
        sound.init();
        game.resetRace(true);
      }
    }
  }

  function ensureHostInitialized() {
    if (hostInitialized) return;
    hostInitialized = true;
    game = new RacingGame({
      sound,
      onTelemetry: data => network.sendTelemetry(data),
      onToast: showToast
    });
    game.init();
    renderCarShowroomCards();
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
          width: 148,
          height: 148,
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
          '<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span class="text-emerald-300 font-bold">스마트폰 핸들 연결됨!</span>';
      }
    } else {
      if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 pulse-dot';
      if (lbl) lbl.textContent = label || '스마트폰 핸들 (QR)';
      if (pMsg) {
        pMsg.innerHTML =
          '<span class="w-2 h-2 rounded-full bg-amber-400 pulse-dot"></span><span>QR 스캔 대기 중...</span>';
      }
    }
  }

  let wasRemoteConnected = false;
  network.onHostStatus = (connected, msg) => {
    setHostConnectionUI(connected, msg);
    if (!connected) {
      wasRemoteConnected = false;
      if (game) game.clearRemoteConnection();
    } else if (!wasRemoteConnected) {
      wasRemoteConnected = true;
      showToast('스마트폰 자이로 핸들이 연결되었습니다!');
      closeShowroomAndRace();
    }
  };

  network.onControllerInput = data => {
    if (!wasRemoteConnected) {
      wasRemoteConnected = true;
      setHostConnectionUI(true, '스마트폰 핸들 연결됨');
      closeShowroomAndRace();
    }
    if (game) game.applyRemoteInput(data);
  };

  network.onCtrlStatus = (ok, msg) => controller.setConnectionStatus(ok, msg);
  network.onTelemetry = data => controller.updateTelemetry(data);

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
      if (k === 'g') openShowroomOverlay();
      if (k === 'r') {
        sound.init();
        closeShowroomAndRace();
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

    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    on('btn-open-qr', openShowroomOverlay);
    on('btn-open-garage', openShowroomOverlay);
    on('btn-close-qr', closeShowroomAndRace);
    on('btn-start-race', () => {
      sound.init();
      const modal = document.getElementById('qr-modal');
      if (modal) modal.classList.add('hidden');
      if (game) {
        game.setShowroomMode(false);
        game.resetRace(true);
      }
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
    on('btn-quality', () => game && game.toggleQuality());
    on('btn-assist', () => game && game.toggleCornerAssist());

    on('btn-sound', () => {
      sound.init();
      const muted = sound.toggleMute();
      const icon = document.getElementById('sound-icon');
      if (icon) icon.setAttribute('data-lucide', muted ? 'volume-x' : 'volume-2');
      if (typeof window.lucide !== 'undefined') window.lucide.createIcons();
    });

    on('btn-restart', () => {
      sound.init();
      closeShowroomAndRace();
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
