import { SoundEngine } from './audio.js?v=3.6';
import {
  RaceNetwork,
  MAX_MP_PLAYERS,
  generateRoomCode,
  getOrCreatePersistentCtrlCode,
  getSavedNickname,
  saveNickname
} from './network.js?v=3.6';
import { GyroController, DirectMobileGyro } from './controller.js?v=3.6';
import { RacingGame } from './game.js?v=3.6';
import { CAR_CATALOG, PAINT_SWATCHES, getCarById } from './carCatalog.js?v=3.6';

function getRouteInfo() {
  const hash = window.location.hash || '';
  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'controller') {
    return {
      mode: 'controller',
      ctrlRoom: (params.get('room') || '').trim().toUpperCase(),
      joinRoom: ''
    };
  }
  if (hash.startsWith('#controller/')) {
    return {
      mode: 'controller',
      ctrlRoom: hash.replace('#controller/', '').trim().toUpperCase(),
      joinRoom: ''
    };
  }
  return {
    mode: 'host',
    ctrlRoom: '',
    joinRoom: (params.get('join') || '').trim().toUpperCase()
  };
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
  }, 2200);
}

function copyTextWithFallback(text, successMsg = '링크 복사 완료!') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(text)
      .then(() => showToast(successMsg))
      .catch(() => fallbackCopy(text, successMsg));
  } else {
    fallbackCopy(text, successMsg);
  }
}

function fallbackCopy(text, successMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg);
  } catch {}
  document.body.removeChild(ta);
}

async function nativeShareOrCopy({ title, text, url, copyMsg }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  copyTextWithFallback(url, copyMsg || '링크 복사 완료!');
}

function hexToCss(hexNum) {
  return '#' + (hexNum >>> 0).toString(16).padStart(6, '0');
}

function bootstrap() {
  if (typeof window.lucide !== 'undefined') {
    window.lucide.createIcons();
  }

  const route = getRouteInfo();
  let CTRL_CODE = route.ctrlRoom || getOrCreatePersistentCtrlCode();

  const sound = new SoundEngine();
  const network = new RaceNetwork(CTRL_CODE);
  const controller = new GyroController(network);

  let game = null;
  let hostInitialized = false;
  let selectedCarId = CAR_CATALOG[0].id;
  let playerNickname = getSavedNickname();
  let guestReady = true;
  let activeDockTab = 'garage'; // 'garage' | 'multi'

  // Direct On-Device Mobile Gyroscope Driver (Steering ONLY — Gas/Brake/Reverse strictly via buttons!)
  const directGyro = new DirectMobileGyro(steerVal => {
    if (game) {
      game.applyRemoteInput({
        steer: steerVal,
        accel: 0,
        brake: 0,
        nitro: false
      });
    }
  });

  function getBaseAppUrl(overrideBase) {
    let base = (overrideBase || '').trim();
    if (!base) {
      const inp = document.getElementById('custom-host-url');
      if (inp && inp.value.trim()) base = inp.value.trim();
    }
    if (!base) {
      const href = window.location.href;
      if (href.startsWith('http://') || href.startsWith('https://')) {
        base = href.split('#')[0].split('?')[0];
      } else {
        base = 'https://shaunkimdev.github.io/gogoracing/';
      }
    }
    return base.split('#')[0].split('?')[0];
  }

  function getControllerUrl(overrideBase) {
    return `${getBaseAppUrl(overrideBase)}?mode=controller&room=${network.roomId}`;
  }

  function getMultiplayerInviteUrl(roomCode) {
    return `${getBaseAppUrl('')}?join=${encodeURIComponent(roomCode)}`;
  }

  function switchDockTab(tabName) {
    activeDockTab = tabName === 'multi' ? 'multi' : 'garage';
    const btnG = document.getElementById('tab-btn-garage');
    const btnM = document.getElementById('tab-btn-multi');
    const panG = document.getElementById('tab-panel-garage');
    const panM = document.getElementById('tab-panel-multi');

    if (btnG) btnG.classList.toggle('active', activeDockTab === 'garage');
    if (btnM) btnM.classList.toggle('active', activeDockTab === 'multi');
    if (panG) panG.classList.toggle('hidden', activeDockTab !== 'garage');
    if (panM) {
      panM.classList.toggle('hidden', activeDockTab !== 'multi');
      panM.classList.toggle('flex', activeDockTab === 'multi');
    }
  }

  function getActivePaintHex(car) {
    if (game && car.id === selectedCarId) {
      return game.getCurrentPaintHex();
    }
    if (game && game.customPaints && game.customPaints.has(car.id)) {
      return game.customPaints.get(car.id);
    }
    return car.paintColor;
  }

  function getCurrentPlayerProfile() {
    const car = getCarById(selectedCarId);
    return {
      name: playerNickname,
      carId: car.id,
      paintColor: getActivePaintHex(car)
    };
  }

  function renderPaintSwatches() {
    const wrap = document.getElementById('paint-swatch-list');
    const nameEl = document.getElementById('paint-color-name');
    const picker = document.getElementById('custom-paint-picker');
    if (!wrap) return;

    const currentHex = getActivePaintHex(getCarById(selectedCarId));
    const currentCss = hexToCss(currentHex);
    if (picker) picker.value = currentCss;

    const matchedSwatch = PAINT_SWATCHES.find(s => s.hex === currentHex);
    if (nameEl) {
      nameEl.textContent = matchedSwatch ? matchedSwatch.name : `Custom (${currentCss.toUpperCase()})`;
    }

    wrap.innerHTML = '';
    PAINT_SWATCHES.forEach(sw => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = sw.name;
      btn.className = `paint-swatch ${sw.hex === currentHex ? 'active' : ''}`;
      btn.style.background = sw.css;
      btn.addEventListener('click', () => {
        if (game) {
          game.setCarPaintColor(sw.hex, sw.name);
        }
        network.updateLocalPlayerMeta({ paintColor: sw.hex });
        renderPaintSwatches();
        renderCarShowroomCards();
      });
      wrap.appendChild(btn);
    });
  }

  function renderCarShowroomCards() {
    const list = document.getElementById('car-selector-list');
    if (!list) return;
    list.innerHTML = '';

    CAR_CATALOG.forEach(car => {
      const paintCss = hexToCss(getActivePaintHex(car));
      const isSel = car.id === selectedCarId;
      const isMcLaren = car.bodyStyle === 'mclaren';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `car-card ${isSel ? 'selected' : ''} w-full text-left rounded-2xl p-3 flex items-center gap-3 cursor-pointer`;
      btn.innerHTML = `
        <span class="w-4 h-12 rounded-full shrink-0 border border-white/30 shadow-inner" style="background:${paintCss}"></span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono-race text-[10px] font-black ${isMcLaren ? 'text-amber-300' : 'text-cyan-300'} tracking-wider">${car.heroBadge}</span>
            <span class="font-mono-race text-[10px] font-bold text-slate-300 shrink-0">${Math.round(car.physics.maxSpeedMs * 3.6)} KM/H</span>
          </div>
          <div class="flex items-center justify-between gap-2 mt-0.5">
            <span class="font-mono-race text-sm font-black text-white truncate">${car.name}</span>
            <span class="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-200 shrink-0">${isMcLaren ? 'ACTIVE AERO' : 'REAR-BIAS DRIFT'}</span>
          </div>
          <div class="text-[11px] text-slate-300/85 truncate mt-0.5">${car.tagline}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        selectedCarId = car.id;
        if (game) game.selectCar(car.id, true);
        const activeHex = getActivePaintHex(car);
        network.updateLocalPlayerMeta({ carId: car.id, paintColor: activeHex });
        renderCarShowroomCards();
        renderPaintSwatches();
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

    setTxt('showroom-hero-badge', car.heroBadge);
    setTxt('showroom-car-name', car.name);
    setTxt('showroom-car-cat', car.category);
    setTxt('showroom-car-tagline', car.tagline);
    setTxt('showroom-trait-summary', car.traitSummary);
    setTxt('spec-top-kmh', `${Math.round(car.physics.maxSpeedMs * 3.6)} km/h`);

    setBar('spec-bar-speed', car.ratings.speed);
    setBar('spec-bar-accel', car.ratings.accel);
    setBar('spec-bar-handling', car.ratings.handling);
    setBar('spec-bar-downforce', car.ratings.downforce);
    setBar('spec-bar-drift', car.ratings.drift);
  }

  function renderMultiplayerLobbyUI(snapshot) {
    const snap = snapshot || network.getLobbySnapshot();
    const idlePanel = document.getElementById('mp-idle-panel');
    const activePanel = document.getElementById('mp-active-panel');
    const roomCodeTxt = document.getElementById('mp-room-code-text');
    const countPill = document.getElementById('mp-player-count-pill');
    const tabCount = document.getElementById('mp-tab-count');
    const hudBadge = document.getElementById('hud-mp-badge');
    const rosterList = document.getElementById('mp-roster-list');
    const hostOpts = document.getElementById('mp-host-options');
    const aiFillBtn = document.getElementById('btn-mp-aifill');
    const startBtnLabel = document.getElementById('btn-start-race-label');

    const inRoom = snap.role !== 'solo';
    if (idlePanel) idlePanel.classList.toggle('hidden', inRoom);
    if (activePanel) {
      activePanel.classList.toggle('hidden', !inRoom);
      activePanel.classList.toggle('flex', inRoom);
    }

    if (tabCount) {
      tabCount.textContent = inRoom ? `${snap.players.length}/${MAX_MP_PLAYERS}` : '8P';
    }
    if (hudBadge) {
      hudBadge.textContent = inRoom ? `${snap.roomCode} (${snap.players.length}/8)` : '8인 멀티방';
    }

    if (inRoom) {
      if (roomCodeTxt) roomCodeTxt.textContent = snap.roomCode;
      if (countPill) countPill.textContent = `${snap.players.length}/${MAX_MP_PLAYERS}명`;
      if (hostOpts) hostOpts.classList.toggle('hidden', snap.role !== 'host');

      if (aiFillBtn) {
        const aiOn = Boolean(snap.settings.aiFill);
        aiFillBtn.textContent = aiOn ? 'AI 라이벌 ON' : 'AI 라이벌 OFF (친구 전용)';
        aiFillBtn.className = aiOn
          ? 'font-bold px-2.5 py-0.5 rounded-md bg-teal-500/20 border border-teal-400/50 text-teal-200 cursor-pointer'
          : 'font-bold px-2.5 py-0.5 rounded-md bg-white/10 border border-white/15 text-slate-300 cursor-pointer';
      }

      // Render Invite QR Code
      const inviteQrWrap = document.getElementById('mp-invite-qr');
      if (inviteQrWrap && inviteQrWrap.dataset.renderedRoom !== snap.roomCode) {
        inviteQrWrap.dataset.renderedRoom = snap.roomCode;
        inviteQrWrap.innerHTML = '';
        const invUrl = getMultiplayerInviteUrl(snap.roomCode);
        if (typeof window.QRCode !== 'undefined') {
          try {
            new window.QRCode(inviteQrWrap, {
              text: invUrl,
              width: 96,
              height: 96,
              colorDark: '#0f172a',
              colorLight: '#ffffff',
              correctLevel: window.QRCode.CorrectLevel.M
            });
          } catch {}
        }
      }

      // Render 8-Slot Grid Roster
      if (rosterList) {
        const bySlot = new Map(snap.players.map(p => [p.slot, p]));
        const cards = [];
        for (let s = 0; s < MAX_MP_PLAYERS; s++) {
          const pl = bySlot.get(s);
          if (pl) {
            const car = getCarById(pl.carId);
            const shortCar = car.bodyStyle === 'mclaren' ? '765 AERO' : '992 RS';
            const dotCss = hexToCss(pl.paintColor ?? car.paintColor);
            const isMe = pl.id === snap.localPlayerId;
            const roleTag = pl.isHost ? 'HOST' : (pl.ready ? 'READY' : 'WAIT');
            const roleClass = pl.isHost
              ? 'bg-amber-500/25 text-amber-300 border-amber-400/40'
              : pl.ready
                ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400/40'
                : 'bg-slate-800 text-slate-400 border-white/10';

            cards.push(`
              <div class="rounded-xl px-2.5 py-2 border ${isMe ? 'bg-amber-500/15 border-amber-400/45' : 'bg-slate-900/75 border-white/10'} flex items-center justify-between gap-1.5">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="font-mono-race text-[10px] font-black text-slate-400">P${s + 1}</span>
                  <span class="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30" style="background:${dotCss}"></span>
                  <div class="min-w-0">
                    <div class="text-[11px] font-extrabold text-white truncate">${pl.name}${isMe ? ' (나)' : ''}</div>
                    <div class="font-mono-race text-[9px] text-cyan-300">${shortCar}</div>
                  </div>
                </div>
                <span class="font-mono-race text-[9px] font-black px-1.5 py-0.5 rounded border shrink-0 ${roleClass}">${roleTag}</span>
              </div>
            `);
          } else {
            cards.push(`
              <div class="rounded-xl px-2.5 py-2 border border-dashed border-white/10 bg-white/[0.02] flex items-center justify-between text-[10px] text-slate-500">
                <span class="font-mono-race font-bold">P${s + 1}</span>
                <span>빈 슬롯 (초대 가능)</span>
              </div>
            `);
          }
        }
        rosterList.innerHTML = cards.join('');
      }
    }

    // Update Bottom Primary Launch / Ready CTA Label
    if (startBtnLabel) {
      if (!inRoom) {
        startBtnLabel.textContent = 'LAUNCH WATERFRONT RACE';
      } else if (snap.role === 'host') {
        startBtnLabel.textContent = `START MULTIPLAYER RACE (${snap.players.length}/8명 출발)`;
      } else {
        startBtnLabel.textContent = guestReady
          ? 'READY 완료 ✓ (방장이 시작하면 출발!)'
          : '준비 완료 누르기 (CLICK TO READY)';
      }
    }

    if (game) {
      game.syncMultiplayerLobby(snap);
    }
  }

  function openShowroomOverlay(preferredTab = null) {
    const finishModal = document.getElementById('finish-modal');
    if (finishModal) {
      finishModal.classList.add('hidden');
      finishModal.classList.remove('flex');
    }
    const modal = document.getElementById('qr-modal');
    if (modal) modal.classList.remove('hidden');
    if (preferredTab) switchDockTab(preferredTab);
    if (game) game.setShowroomMode(true);
    const inp = document.getElementById('custom-host-url');
    renderQRCode(inp ? inp.value : '');
    renderCarShowroomCards();
    renderPaintSwatches();
    renderMultiplayerLobbyUI();
  }

  function closeShowroomAndRace() {
    const modal = document.getElementById('qr-modal');
    if (modal) modal.classList.add('hidden');
    if (game) {
      game.setShowroomMode(false);
      if (!game.state.started && game.state.countdown <= 0 && network.mpRole === 'solo') {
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
      onLocalRaceState: pkt => network.sendLocalRaceState(pkt),
      onToast: showToast
    });
    game.init();

    const nickInput = document.getElementById('mp-nickname-input');
    if (nickInput) nickInput.value = playerNickname;

    renderCarShowroomCards();
    renderPaintSwatches();
    renderQRCode();
    renderMultiplayerLobbyUI();
    network.initHost();

    // If opened via friend's Multiplayer Invite Link (?join=RVxxxx), auto-join that 8-player room!
    if (route.joinRoom) {
      switchDockTab('multi');
      const joinInp = document.getElementById('mp-join-code-input');
      if (joinInp) joinInp.value = route.joinRoom;
      network.joinMultiplayerRoom({
        roomCode: route.joinRoom,
        playerProfile: getCurrentPlayerProfile()
      });
    }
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
    if (codeEl) codeEl.textContent = network.roomId;

    const warnEl = document.getElementById('qr-local-warning');
    if (warnEl) {
      const isLocal = url.includes('localhost') || url.includes('127.0.0.1');
      warnEl.classList.toggle('hidden', !isLocal);
    }

    if (typeof window.QRCode !== 'undefined') {
      try {
        new window.QRCode(container, {
          text: url,
          width: 110,
          height: 110,
          colorDark: '#0f172a',
          colorLight: '#ffffff',
          correctLevel: window.QRCode.CorrectLevel.M
        });
      } catch {
        container.innerHTML = `<div class="text-xs text-slate-300 p-2">코드: <b>${network.roomId}</b></div>`;
      }
    } else {
      container.innerHTML = `<div class="text-xs text-slate-300 p-2">코드: <b>${network.roomId}</b></div>`;
    }
  }

  function setHostConnectionUI(connected, label) {
    const dot = document.getElementById('conn-dot');
    const lbl = document.getElementById('conn-label');
    const pMsg = document.getElementById('peer-status-msg');

    if (connected) {
      if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-teal-400 shadow-[0_0_8px_#2dd4bf]';
      if (lbl) lbl.textContent = label || '스마트폰 핸들 연결됨';
      if (pMsg) {
        pMsg.innerHTML =
          '<span class="w-2 h-2 rounded-full bg-teal-400"></span><span class="text-teal-300 font-bold">스마트폰 자이로 핸들 연결됨!</span>';
      }
    } else {
      if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 pulse-dot';
      if (lbl) lbl.textContent = label || '스마트폰 핸들 (QR)';
      if (pMsg) {
        pMsg.innerHTML =
          '<span class="w-2 h-2 rounded-full bg-amber-400 pulse-dot"></span><span>QR 스캔 또는 원탭 공유로 연결</span>';
      }
    }
  }

  // --- Network Callbacks ---
  network.onCtrlCodeChanged = newCode => {
    CTRL_CODE = newCode;
    renderQRCode();
  };

  let wasRemoteConnected = false;
  network.onHostStatus = (connected, msg) => {
    setHostConnectionUI(connected, msg);
    if (!connected) {
      wasRemoteConnected = false;
      if (game) game.clearRemoteConnection();
    } else if (!wasRemoteConnected) {
      wasRemoteConnected = true;
      showToast('내 스마트폰 자이로 핸들이 연결되었습니다!');
      // Auto-launch race only in solo mode; in multiplayer lobby wait for Host to launch 8P race!
      if (network.mpRole === 'solo') {
        closeShowroomAndRace();
      }
    }
  };

  network.onControllerInput = data => {
    if (!wasRemoteConnected) {
      wasRemoteConnected = true;
      setHostConnectionUI(true, '스마트폰 핸들 연결됨');
      if (network.mpRole === 'solo') {
        closeShowroomAndRace();
      }
    }
    if (game) game.applyRemoteInput(data);
  };

  network.onCtrlStatus = (ok, msg) => controller.setConnectionStatus(ok, msg);
  network.onTelemetry = data => controller.updateTelemetry(data);

  network.onMpStatusToast = msg => showToast(msg);
  network.onMpLobbyUpdate = snap => renderMultiplayerLobbyUI(snap);

  network.onMpRaceStart = payload => {
    sound.init();
    const modal = document.getElementById('qr-modal');
    if (modal) modal.classList.add('hidden');
    const finishModal = document.getElementById('finish-modal');
    if (finishModal) {
      finishModal.classList.add('hidden');
      finishModal.classList.remove('flex');
    }
    if (game) {
      game.startMultiplayerRace(payload);
    }
    showToast(`멀티플레이 레이스 출발! (${payload.players.length}명)`);
  };

  network.onMpWorldSnapshot = states => {
    if (game) game.applyMultiplayerSnapshot(states);
  };

  function openControllerView(roomCode) {
    if (game) game.setPaused(true);
    const hv = document.getElementById('host-view');
    const cv = document.getElementById('controller-view');
    if (hv) hv.classList.add('hidden');
    if (cv) {
      cv.classList.remove('hidden');
      cv.classList.add('flex');
    }
    controller.activate(roomCode || network.roomId);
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

    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };

    on('tab-btn-garage', () => switchDockTab('garage'));
    on('tab-btn-multi', () => switchDockTab('multi'));
    on('btn-open-mp-hud', () => openShowroomOverlay('multi'));

    // Nickname Input
    const nickInp = document.getElementById('mp-nickname-input');
    if (nickInp) {
      const applyNick = () => {
        playerNickname = saveNickname(nickInp.value);
        nickInp.value = playerNickname;
        network.updateLocalPlayerMeta({ name: playerNickname });
      };
      nickInp.addEventListener('change', applyNick);
      nickInp.addEventListener('blur', applyNick);
    }

    // Create 8-Player Room
    on('btn-mp-create', () => {
      if (nickInp && nickInp.value.trim()) {
        playerNickname = saveNickname(nickInp.value);
      }
      const mode = game && game.checkpointMgr ? game.checkpointMgr.mode : 'time-attack';
      const theme = game ? game.themeKeys[game.themeIndex] : 'golden';
      const traffic = game ? game.trafficEnabled : true;

      network.createMultiplayerRoom({
        roomCode: generateRoomCode(),
        playerProfile: getCurrentPlayerProfile(),
        settings: {
          mode,
          theme,
          traffic,
          aiFill: false, // Pure Friends PvP by default; toggleable!
          maxLaps: 3
        }
      });
    });

    // Join 8-Player Room
    const joinInp = document.getElementById('mp-join-code-input');
    const triggerJoinRoom = () => {
      if (!joinInp || !joinInp.value.trim()) {
        showToast('참가할 방 코드를 입력해 주세요');
        return;
      }
      if (nickInp && nickInp.value.trim()) {
        playerNickname = saveNickname(nickInp.value);
      }
      guestReady = true;
      network.joinMultiplayerRoom({
        roomCode: joinInp.value,
        playerProfile: getCurrentPlayerProfile()
      });
    };
    on('btn-mp-join', triggerJoinRoom);
    if (joinInp) {
      joinInp.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') triggerJoinRoom();
      });
    }

    on('btn-mp-leave', () => {
      network.leaveMultiplayerRoom(false);
    });

    on('btn-mp-aifill', () => {
      if (network.mpRole !== 'host') return;
      network.updateHostSettings({ aiFill: !network.mpSettings.aiFill });
    });

    on('btn-mp-share-invite', () => {
      if (!network.mpRoomCode) return;
      const url = getMultiplayerInviteUrl(network.mpRoomCode);
      nativeShareOrCopy({
        title: `GOGO RACING — 8인 멀티플레이 초대 (${network.mpRoomCode})`,
        text: `${playerNickname} 님이 리비에라 해안 레이싱 방(${network.mpRoomCode})에 초대했습니다! (최대 8명)`,
        url,
        copyMsg: `친구 초대 링크 복사 완료! (방 코드: ${network.mpRoomCode})`
      });
    });

    on('btn-mp-copy-invite', () => {
      if (!network.mpRoomCode) return;
      const url = getMultiplayerInviteUrl(network.mpRoomCode);
      copyTextWithFallback(url, `친구 초대 링크 복사 완료! (방 코드: ${network.mpRoomCode})`);
    });

    // Personal Gyro Wheel Share / Copy / Rotate
    on('btn-share-ctrl', () => {
      const url = getControllerUrl('');
      nativeShareOrCopy({
        title: 'GOGO RACING — 내 스마트폰 자이로 핸들 연결',
        text: '스마트폰에서 이 링크를 열면 레이싱 자이로 핸들로 바로 연결됩니다.',
        url,
        copyMsg: '내 스마트폰 핸들 링크 복사 완료!'
      });
    });

    on('btn-rotate-ctrl-code', () => {
      const fresh = network.regeneratePersonalCtrlCode();
      renderQRCode('');
      showToast(`새 핸들 페어링 코드 발급: ${fresh}`);
    });

    // Direct On-Device Mobile Gyro Driving Toggle
    on('btn-direct-gyro', async () => {
      sound.init();
      const active = await directGyro.toggle();
      const lbl = document.getElementById('direct-gyro-label');
      const btn = document.getElementById('btn-direct-gyro');
      if (lbl) lbl.textContent = active ? '기울임 운전 ON ✓' : '폰 기울임 운전';
      if (btn) {
        btn.classList.toggle('bg-teal-500/30', active);
        btn.classList.toggle('border-teal-300', active);
      }
      if (active) {
        showToast('폰 기울임 조향 ON! (가속·브레이크·후진은 화면 버튼을 눌러주세요)');
      } else {
        if (game) game.clearRemoteConnection();
        showToast('스마트폰 기울임 직접 운전 OFF');
      }
    });

    const picker = document.getElementById('custom-paint-picker');
    if (picker) {
      picker.addEventListener('input', ev => {
        const hex = parseInt(ev.target.value.replace('#', ''), 16);
        if (!isNaN(hex) && game) {
          game.setCarPaintColor(hex, '');
          network.updateLocalPlayerMeta({ paintColor: hex });
          renderPaintSwatches();
          renderCarShowroomCards();
        }
      });
    }

    const btnTA = document.getElementById('btn-mode-timeattack');
    const btnGP = document.getElementById('btn-mode-circuit');
    if (btnTA && btnGP) {
      btnTA.addEventListener('click', () => {
        btnTA.classList.add('active');
        btnGP.classList.remove('active');
        if (game) game.setRaceMode('time-attack');
        if (network.mpRole === 'host') network.updateHostSettings({ mode: 'time-attack' });
      });
      btnGP.addEventListener('click', () => {
        btnGP.classList.add('active');
        btnTA.classList.remove('active');
        if (game) game.setRaceMode('circuit-gp');
        if (network.mpRole === 'host') network.updateHostSettings({ mode: 'circuit-gp' });
      });
    }

    const btnTraffic = document.getElementById('btn-toggle-traffic');
    if (btnTraffic) {
      btnTraffic.addEventListener('click', () => {
        if (!game) return;
        const next = !game.trafficEnabled;
        game.setTrafficEnabled(next);
        if (network.mpRole === 'host') network.updateHostSettings({ traffic: next });
        btnTraffic.textContent = next ? '해안 트래픽 ON' : '해안 트래픽 OFF';
        btnTraffic.className = next
          ? 'text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-500/20 border border-teal-400/50 text-teal-200 cursor-pointer'
          : 'text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/10 border border-white/15 text-slate-400 cursor-pointer';
      });
    }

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
      if (k === 'l') {
        const nextTheme = game.cycleTheme();
        if (network.mpRole === 'host') network.updateHostSettings({ theme: nextTheme });
      }
      if (k === 'g') openShowroomOverlay();
      if (k === 'r') {
        sound.init();
        if (network.mpRole === 'host') {
          network.hostStartMultiplayerRace();
        } else if (network.mpRole === 'solo') {
          closeShowroomAndRace();
          game.resetRace(true);
        }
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
      const down = ev => {
        ev.preventDefault();
        sound.init();
        if (game) game.keyInput[key] = true;
      };
      const up = ev => {
        ev.preventDefault();
        if (game) game.keyInput[key] = false;
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('pointercancel', up);
    };
    bindHold('host-left', 'left');
    bindHold('host-right', 'right');
    bindHold('host-gas', 'accel');
    bindHold('host-brake', 'brake');
    bindHold('host-nitro', 'nitro');

    on('btn-open-qr', () => openShowroomOverlay('garage'));
    on('btn-open-garage', () => openShowroomOverlay());
    on('btn-finish-garage', () => openShowroomOverlay(network.mpRole !== 'solo' ? 'multi' : 'garage'));
    on('btn-close-qr', closeShowroomAndRace);

    on('btn-start-race', () => {
      sound.init();
      if (network.mpRole === 'host') {
        network.hostStartMultiplayerRace();
      } else if (network.mpRole === 'guest') {
        guestReady = !guestReady;
        network.updateLocalPlayerMeta({ ready: guestReady });
        renderMultiplayerLobbyUI();
        showToast(guestReady ? '준비 완료! 방장이 레이스를 시작하면 출발합니다.' : '준비 대기 상태');
      } else {
        const modal = document.getElementById('qr-modal');
        if (modal) modal.classList.add('hidden');
        if (game) {
          game.setShowroomMode(false);
          game.resetRace(true);
        }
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
      copyTextWithFallback(url, '내 스마트폰 핸들 링크 복사 완료!');
    });

    on('btn-open-controller-preview', () => openControllerView(network.roomId));
    on('btn-switch-controller', () => openControllerView(network.roomId));
    on('btn-ctrl-back-host', () => openHostView());
    on('btn-camera', () => game && game.toggleCamera());
    on('btn-theme', () => {
      if (!game) return;
      const nextTheme = game.cycleTheme();
      if (network.mpRole === 'host') network.updateHostSettings({ theme: nextTheme });
    });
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
      if (network.mpRole === 'host') {
        network.hostStartMultiplayerRace();
      } else if (network.mpRole === 'guest') {
        showToast('멀티플레이 방에서는 방장이 레이스를 재시작할 수 있습니다');
      } else {
        closeShowroomAndRace();
        if (game) game.resetRace(true);
      }
    });

    on('btn-play-again', () => {
      sound.init();
      if (network.mpRole === 'host') {
        network.hostStartMultiplayerRace();
      } else if (network.mpRole === 'guest') {
        openShowroomOverlay('multi');
        showToast('로비 대기 중 — 방장이 다음 레이스를 시작하면 출발합니다!');
      } else if (game) {
        game.resetRace(true);
      }
    });
  }

  bindEvents();

  if (route.mode === 'controller') {
    openControllerView(route.ctrlRoom || CTRL_CODE);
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
