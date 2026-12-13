// GOGO RACING v3.5 — Dual-Channel Serverless WebRTC Network (GitHub Pages Compatible)
// Channel 1: 1-to-1 Persistent Smartphone Gyro Wheel Link (auto-reconnects across page reloads!)
// Channel 2: Up-to-8-Player Star-Topology P2P Multiplayer Room (PeerJS WebRTC + BroadcastChannel)

const CTRL_PREFIX = 'gogoracing-v3-ctrl-';
const ROOM_PREFIX = 'gogoracing-v3-room-';
export const MAX_MP_PLAYERS = 8;

const PEER_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' }
    ]
  }
};

export function generateShortCode(prefix = 'GG', len = 4) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = prefix;
  for (let i = 0; i < len; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function generateRoomCode() {
  return generateShortCode('RV', 4);
}

export function getOrCreatePersistentCtrlCode() {
  try {
    let saved = localStorage.getItem('gogo_personal_ctrl_code');
    if (!saved || saved.length < 4) {
      saved = generateShortCode('WH', 4);
      localStorage.setItem('gogo_personal_ctrl_code', saved);
    }
    return saved;
  } catch {
    return generateShortCode('WH', 4);
  }
}

export function rotatePersistentCtrlCode() {
  const fresh = generateShortCode('WH', 4);
  try {
    localStorage.setItem('gogo_personal_ctrl_code', fresh);
  } catch {}
  return fresh;
}

export function getSavedNickname() {
  try {
    const saved = (localStorage.getItem('gogo_player_nickname') || '').trim();
    if (saved) return saved.slice(0, 14);
  } catch {}
  return 'RACER-' + Math.floor(100 + Math.random() * 900);
}

export function saveNickname(name) {
  const clean = (name || '').trim().slice(0, 14) || 'RACER';
  try {
    localStorage.setItem('gogo_player_nickname', clean);
  } catch {}
  return clean;
}

export class RaceNetwork {
  constructor(ctrlCode) {
    // --- 1) Personal Smartphone Gyro Controller Link ---
    this.roomId = ctrlCode; // Personal controller pairing code
    this.hostPeer = null;
    this.hostConn = null;
    this.ctrlPeer = null;
    this.ctrlConn = null;
    this.ctrlRoom = ctrlCode;
    this.ctrlReconnectTimer = null;
    this.ctrlWantConnect = false;

    this.onHostStatus = null;       // (connected, message)
    this.onControllerInput = null;  // ({ steer, accel, brake, nitro, action })
    this.onCtrlStatus = null;       // (connected, message)
    this.onTelemetry = null;        // ({ speed, gear, pos, lap, rpmPct, nitroCharge, rumble, collision, ping })
    this.onCtrlCodeChanged = null;  // (newCode) when rotated due to multi-tab collision

    // --- 2) 8-Player Multiplayer Room State ---
    this.localPlayerId = 'p_' + Math.random().toString(36).slice(2, 10);
    this.mpRole = 'solo'; // 'solo' | 'host' | 'guest'
    this.mpRoomCode = '';
    this.mpPeer = null;
    this.mpHostConn = null;         // Guest -> Host connection
    this.mpGuestConns = new Map();  // Host: playerId -> PeerJS DataConnection
    this.mpPlayers = new Map();     // playerId -> { id, slot, name, isHost, ready, carId, paintColor }
    this.mpLatestStates = new Map();// playerId -> live race state packet
    this.mpSettings = {
      mode: 'time-attack',
      theme: 'golden',
      traffic: true,
      aiFill: true,
      maxLaps: 3
    };
    this.mpInRace = false;
    this._mpBroadcastTimer = null;

    // Multiplayer Callbacks
    this.onMpLobbyUpdate = null;    // ({ role, roomCode, players, settings, localPlayerId })
    this.onMpRaceStart = null;      // ({ settings, players, localPlayerId })
    this.onMpWorldSnapshot = null;  // (statesArray)
    this.onMpStatusToast = null;    // (message)

    // Same-browser tab testing channel
    this.broadcastCh = null;
    this.mpBroadcastCh = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.broadcastCh = new BroadcastChannel('gogoracing-v3-ctrl-channel');
        this.broadcastCh.onmessage = ev => this._handleCtrlBroadcast(ev.data);
      }
    } catch {}
  }

  _handleCtrlBroadcast(d) {
    if (!d) return;
    if (d.type === 'ctrl' && d.room === this.roomId) {
      if (this.onHostStatus) this.onHostStatus(true, '핸들 연결됨 (로컬)');
      if (this.onControllerInput) this.onControllerInput(d);
    } else if (d.type === 'telemetry' && d.room === this.ctrlRoom) {
      if (this.onTelemetry) this.onTelemetry(d);
    }
  }

  // =========================================================================
  // PART 1: PERSONAL SMARTPHONE GYRO WHEEL HOST & CONTROLLER
  // =========================================================================
  initHost() {
    if (typeof window.Peer === 'undefined') return;
    if (this.hostPeer) {
      try { this.hostPeer.destroy(); } catch {}
    }

    try {
      this.hostPeer = new window.Peer(CTRL_PREFIX + this.roomId, PEER_CONFIG);

      this.hostPeer.on('open', () => {
        if (this.onHostStatus) this.onHostStatus(false, '스마트폰 핸들 (QR)');
      });

      this.hostPeer.on('connection', conn => {
        if (this.hostConn && this.hostConn !== conn) {
          try { this.hostConn.close(); } catch {}
        }
        this.hostConn = conn;

        conn.on('open', () => {
          if (this.onHostStatus) this.onHostStatus(true, '스마트폰 핸들 연결됨');
        });

        conn.on('data', data => {
          if (!data) return;
          if (data.type === 'ctrl' && this.onControllerInput) {
            this.onControllerInput(data);
          } else if (data.type === 'ping') {
            try { conn.send({ type: 'pong', ts: data.ts }); } catch {}
          }
        });

        conn.on('close', () => {
          if (this.hostConn === conn) {
            this.hostConn = null;
            if (this.onHostStatus) this.onHostStatus(false, '핸들 대기 중 (자동 재연결)');
          }
        });

        conn.on('error', () => {
          if (this.onHostStatus) this.onHostStatus(false, '연결 재시도 대기 중');
        });
      });

      this.hostPeer.on('disconnected', () => {
        try { this.hostPeer.reconnect(); } catch {}
      });

      this.hostPeer.on('error', err => {
        // If user opened a 2nd browser tab on the same PC, persistent ctrl code is already taken by Tab 1 -> assign clean tab code!
        if (err && err.type === 'unavailable-id') {
          this.roomId = generateShortCode('WH', 4);
          if (this.onCtrlCodeChanged) this.onCtrlCodeChanged(this.roomId);
          setTimeout(() => this.initHost(), 250);
        }
      });
    } catch {}
  }

  regeneratePersonalCtrlCode() {
    this.roomId = rotatePersistentCtrlCode();
    if (this.hostConn) {
      try { this.hostConn.close(); } catch {}
      this.hostConn = null;
    }
    if (this.onCtrlCodeChanged) this.onCtrlCodeChanged(this.roomId);
    this.initHost();
    return this.roomId;
  }

  sendTelemetry(payload) {
    const msg = { type: 'telemetry', room: this.roomId, ...payload };
    if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(msg); } catch {}
    }
    if (this.broadcastCh) {
      try { this.broadcastCh.postMessage(msg); } catch {}
    }
  }

  connectController(roomCode) {
    const cleanRoom = (roomCode || '').trim().toUpperCase();
    if (!cleanRoom) return;
    this.ctrlRoom = cleanRoom;
    this.ctrlWantConnect = true;
    clearTimeout(this.ctrlReconnectTimer);

    if (this.onCtrlStatus) this.onCtrlStatus(false, '레이싱 화면 연결 중...');

    if (this.ctrlConn) {
      try { this.ctrlConn.close(); } catch {}
      this.ctrlConn = null;
    }
    if (this.ctrlPeer) {
      try { this.ctrlPeer.destroy(); } catch {}
      this.ctrlPeer = null;
    }

    if (typeof window.Peer === 'undefined') {
      if (this.onCtrlStatus) this.onCtrlStatus(true, '로컬 테스트 모드');
      return;
    }

    try {
      this.ctrlPeer = new window.Peer(PEER_CONFIG);
      this.ctrlPeer.on('open', () => this._dialCtrlHost());
      this.ctrlPeer.on('error', err => {
        const msg = err && err.type === 'peer-unavailable'
          ? `핸들 코드 ${this.ctrlRoom} 대기 중...`
          : '자동 재연결 시도 중...';
        if (this.onCtrlStatus) this.onCtrlStatus(false, msg);
        this._scheduleCtrlReconnect();
      });
      this.ctrlPeer.on('disconnected', () => {
        if (this.ctrlWantConnect) this._scheduleCtrlReconnect();
      });
    } catch {
      if (this.onCtrlStatus) this.onCtrlStatus(false, '로컬 모드');
    }
  }

  _dialCtrlHost() {
    if (!this.ctrlPeer || !this.ctrlWantConnect) return;
    try {
      const conn = this.ctrlPeer.connect(CTRL_PREFIX + this.ctrlRoom, { reliable: false });
      this.ctrlConn = conn;

      conn.on('open', () => {
        clearTimeout(this.ctrlReconnectTimer);
        if (this.onCtrlStatus) this.onCtrlStatus(true, '레이싱 화면과 실시간 연동됨!');
      });

      conn.on('data', data => {
        if (!data) return;
        if (data.type === 'telemetry' && this.onTelemetry) {
          this.onTelemetry(data);
        } else if (data.type === 'pong' && this.onTelemetry) {
          const rtt = Math.max(1, Math.round(performance.now() - data.ts));
          this.onTelemetry({ ping: rtt });
        }
      });

      conn.on('close', () => {
        if (this.onCtrlStatus) this.onCtrlStatus(false, '화면 새로고침 감지 — 자동 재연결 중...');
        this._scheduleCtrlReconnect();
      });

      conn.on('error', () => {
        this._scheduleCtrlReconnect();
      });
    } catch {
      this._scheduleCtrlReconnect();
    }
  }

  _scheduleCtrlReconnect() {
    if (!this.ctrlWantConnect) return;
    clearTimeout(this.ctrlReconnectTimer);
    this.ctrlReconnectTimer = setTimeout(() => {
      if (!this.ctrlWantConnect) return;
      if (this.ctrlConn && this.ctrlConn.open) return;
      if (this.ctrlPeer && !this.ctrlPeer.destroyed && !this.ctrlPeer.disconnected) {
        this._dialCtrlHost();
      } else {
        this.connectController(this.ctrlRoom);
      }
    }, 1800);
  }

  disconnectController() {
    this.ctrlWantConnect = false;
    clearTimeout(this.ctrlReconnectTimer);
    if (this.ctrlConn) {
      try { this.ctrlConn.close(); } catch {}
      this.ctrlConn = null;
    }
  }

  sendControlPacket({ steer, accel, brake, nitro = false, action = null }) {
    const accelNum = typeof accel === 'number' ? Math.max(0, Math.min(1, accel)) : (accel ? 1 : 0);
    const brakeNum = typeof brake === 'number' ? Math.max(0, Math.min(1, brake)) : (brake ? 1 : 0);
    const pkt = {
      type: 'ctrl',
      room: this.ctrlRoom,
      steer: Number(steer.toFixed(3)),
      accel: Number(accelNum.toFixed(3)),
      brake: Number(brakeNum.toFixed(3)),
      nitro: Boolean(nitro),
      action
    };
    if (this.ctrlConn && this.ctrlConn.open) {
      try { this.ctrlConn.send(pkt); } catch {}
    }
    if (this.broadcastCh) {
      try { this.broadcastCh.postMessage(pkt); } catch {}
    }
  }

  sendPing() {
    if (this.ctrlConn && this.ctrlConn.open) {
      try { this.ctrlConn.send({ type: 'ping', ts: performance.now() }); } catch {}
    }
  }

  // =========================================================================
  // PART 2: 8-PLAYER MULTIPLAYER ROOM (HOST & GUEST P2P MESH/STAR)
  // =========================================================================
  _openMpBroadcastChannel(roomCode) {
    if (this.mpBroadcastCh) {
      try { this.mpBroadcastCh.close(); } catch {}
      this.mpBroadcastCh = null;
    }
    try {
      if (typeof BroadcastChannel !== 'undefined' && roomCode) {
        this.mpBroadcastCh = new BroadcastChannel('gogoracing-v3-mp-' + roomCode);
        this.mpBroadcastCh.onmessage = ev => this._handleMpBroadcastMessage(ev.data);
      }
    } catch {}
  }

  _handleMpBroadcastMessage(data) {
    if (!data || data.senderId === this.localPlayerId) return;
    if (this.mpRole === 'host') {
      // Allow local tabs to join even if PeerJS cloud signaling is blocked on strict networks
      if (data.type === 'bc_join_req' && !this.mpGuestConns.has(data.player.id)) {
        this._acceptOrUpdatePlayer(data.player, null);
      } else if (data.type === 'mp_player_update') {
        this._handleGuestMetaUpdate(data.id, data.patch);
      } else if (data.type === 'mp_player_state') {
        this.mpLatestStates.set(data.id, data.s);
      } else if (data.type === 'mp_leave') {
        this._removeGuestPlayer(data.id);
      }
    } else if (this.mpRole === 'guest') {
      // Only use BroadcastChannel fallback packets if WebRTC connection isn't already open
      if (this.mpHostConn && this.mpHostConn.open) return;
      this._handlePacketFromHost(data);
    }
  }

  leaveMultiplayerRoom(silent = false) {
    if (this.mpRole === 'guest') {
      const leavePkt = { type: 'mp_leave', id: this.localPlayerId, senderId: this.localPlayerId };
      if (this.mpHostConn && this.mpHostConn.open) {
        try { this.mpHostConn.send(leavePkt); } catch {}
      }
      if (this.mpBroadcastCh) {
        try { this.mpBroadcastCh.postMessage(leavePkt); } catch {}
      }
    } else if (this.mpRole === 'host') {
      this._broadcastToGuests({ type: 'mp_room_closed', senderId: this.localPlayerId });
    }

    clearInterval(this._mpBroadcastTimer);
    this._mpBroadcastTimer = null;

    this.mpGuestConns.forEach(c => {
      try { c.close(); } catch {}
    });
    this.mpGuestConns.clear();

    if (this.mpHostConn) {
      try { this.mpHostConn.close(); } catch {}
      this.mpHostConn = null;
    }
    if (this.mpPeer) {
      try { this.mpPeer.destroy(); } catch {}
      this.mpPeer = null;
    }
    if (this.mpBroadcastCh) {
      try { this.mpBroadcastCh.close(); } catch {}
      this.mpBroadcastCh = null;
    }

    this.mpRole = 'solo';
    this.mpRoomCode = '';
    this.mpPlayers.clear();
    this.mpLatestStates.clear();
    this.mpInRace = false;

    if (this.onMpLobbyUpdate) {
      this.onMpLobbyUpdate(this.getLobbySnapshot());
    }
    if (!silent && this.onMpStatusToast) {
      this.onMpStatusToast('싱글플레이 로비로 전환되었습니다');
    }
  }

  createMultiplayerRoom({ roomCode, playerProfile, settings }) {
    this.leaveMultiplayerRoom(true);

    const cleanCode = ((roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || generateRoomCode()).slice(0, 8);
    this.mpRole = 'host';
    this.mpRoomCode = cleanCode;
    this.mpSettings = { ...this.mpSettings, ...(settings || {}) };
    this.mpInRace = false;

    // Host occupies Slot 0
    this.mpPlayers.set(this.localPlayerId, {
      id: this.localPlayerId,
      slot: 0,
      name: saveNickname(playerProfile.name),
      isHost: true,
      ready: true,
      carId: playerProfile.carId,
      paintColor: playerProfile.paintColor
    });

    this._openMpBroadcastChannel(cleanCode);
    this._emitLobbyUpdateAndBroadcast();

    if (typeof window.Peer !== 'undefined') {
      try {
        this.mpPeer = new window.Peer(ROOM_PREFIX + cleanCode, PEER_CONFIG);

        this.mpPeer.on('open', () => {
          if (this.onMpStatusToast) {
            this.onMpStatusToast(`멀티플레이 방 생성 완료! 코드: ${cleanCode} (최대 8명)`);
          }
        });

        this.mpPeer.on('connection', conn => {
          conn.on('data', data => this._handlePacketAtHost(conn, data));
          conn.on('close', () => {
            if (conn._gogoPlayerId) {
              this._removeGuestPlayer(conn._gogoPlayerId);
            }
          });
          conn.on('error', () => {
            if (conn._gogoPlayerId) {
              this._removeGuestPlayer(conn._gogoPlayerId);
            }
          });
        });

        this.mpPeer.on('disconnected', () => {
          try { this.mpPeer.reconnect(); } catch {}
        });

        this.mpPeer.on('error', err => {
          if (err && err.type === 'unavailable-id') {
            // Room code taken -> generate fresh code automatically
            const nextCode = generateRoomCode();
            this.createMultiplayerRoom({ roomCode: nextCode, playerProfile, settings: this.mpSettings });
          }
        });
      } catch {}
    }

    // 20Hz Host World Snapshot Relay Loop
    this._mpBroadcastTimer = setInterval(() => {
      if (this.mpRole !== 'host') return;
      if (this.mpPlayers.size <= 1) return;
      const states = [];
      this.mpPlayers.forEach(pl => {
        const st = this.mpLatestStates.get(pl.id);
        if (st) {
          states.push({
            id: pl.id,
            slot: pl.slot,
            name: pl.name,
            carId: pl.carId,
            paintColor: pl.paintColor,
            ...st
          });
        }
      });
      if (states.length > 0) {
        this._broadcastToGuests({
          type: 'mp_world_snapshot',
          senderId: this.localPlayerId,
          ts: Date.now(),
          states
        });
      }
    }, 50);

    return cleanCode;
  }

  _findNextAvailableSlot() {
    const used = new Set();
    this.mpPlayers.forEach(p => used.add(p.slot));
    for (let s = 0; s < MAX_MP_PLAYERS; s++) {
      if (!used.has(s)) return s;
    }
    return -1;
  }

  _acceptOrUpdatePlayer(playerInfo, conn) {
    const existing = this.mpPlayers.get(playerInfo.id);
    if (!existing && this.mpPlayers.size >= MAX_MP_PLAYERS) {
      if (conn && conn.open) {
        try {
          conn.send({ type: 'mp_rejected', reason: '방 정원(최대 8명)이 모두 찼습니다.' });
        } catch {}
      }
      return;
    }

    const slot = existing ? existing.slot : this._findNextAvailableSlot();
    if (slot < 0) return;

    if (conn) {
      conn._gogoPlayerId = playerInfo.id;
      this.mpGuestConns.set(playerInfo.id, conn);
    }

    const record = {
      id: playerInfo.id,
      slot,
      name: (playerInfo.name || `RACER-${slot + 1}`).slice(0, 14),
      isHost: false,
      ready: existing ? existing.ready : true,
      carId: playerInfo.carId || 'mclaren-aero',
      paintColor: typeof playerInfo.paintColor === 'number' ? playerInfo.paintColor : 0x06b6d4
    };
    this.mpPlayers.set(playerInfo.id, record);

    if (conn && conn.open) {
      try {
        conn.send({
          type: 'mp_welcome',
          roomCode: this.mpRoomCode,
          assignedSlot: slot,
          settings: this.mpSettings,
          players: this._getSortedPlayersArray()
        });
      } catch {}
    }

    if (!existing && this.onMpStatusToast) {
      this.onMpStatusToast(`${record.name} 님이 방에 참가했습니다! (${this.mpPlayers.size}/${MAX_MP_PLAYERS})`);
    }

    this._emitLobbyUpdateAndBroadcast();
  }

  _handlePacketAtHost(conn, data) {
    if (!data) return;
    if (data.type === 'mp_join' && data.player) {
      this._acceptOrUpdatePlayer(data.player, conn);
    } else if (data.type === 'mp_player_update') {
      this._handleGuestMetaUpdate(data.id, data.patch);
    } else if (data.type === 'mp_player_state') {
      this.mpLatestStates.set(data.id, data.s);
      if (this.onMpWorldSnapshot) {
        this._deliverHostLocalSnapshot();
      }
    } else if (data.type === 'mp_leave') {
      this._removeGuestPlayer(data.id);
    }
  }

  _handleGuestMetaUpdate(playerId, patch) {
    const pl = this.mpPlayers.get(playerId);
    if (!pl || !patch) return;
    if (typeof patch.name === 'string' && patch.name.trim()) pl.name = patch.name.trim().slice(0, 14);
    if (typeof patch.carId === 'string') pl.carId = patch.carId;
    if (typeof patch.paintColor === 'number') pl.paintColor = patch.paintColor;
    if (typeof patch.ready === 'boolean') pl.ready = patch.ready;
    this._emitLobbyUpdateAndBroadcast();
  }

  _removeGuestPlayer(playerId) {
    const pl = this.mpPlayers.get(playerId);
    if (!pl) return;
    this.mpPlayers.delete(playerId);
    this.mpLatestStates.delete(playerId);
    this.mpGuestConns.delete(playerId);
    if (this.onMpStatusToast) {
      this.onMpStatusToast(`${pl.name} 님이 퇴장했습니다 (${this.mpPlayers.size}/${MAX_MP_PLAYERS})`);
    }
    this._emitLobbyUpdateAndBroadcast();
  }

  _deliverHostLocalSnapshot() {
    if (!this.onMpWorldSnapshot) return;
    const arr = [];
    this.mpPlayers.forEach(pl => {
      if (pl.id === this.localPlayerId) return;
      const st = this.mpLatestStates.get(pl.id);
      if (st) {
        arr.push({
          id: pl.id,
          slot: pl.slot,
          name: pl.name,
          carId: pl.carId,
          paintColor: pl.paintColor,
          ...st
        });
      }
    });
    this.onMpWorldSnapshot(arr);
  }

  joinMultiplayerRoom({ roomCode, playerProfile }) {
    const cleanCode = (roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanCode) return;

    this.leaveMultiplayerRoom(true);
    this.mpRole = 'guest';
    this.mpRoomCode = cleanCode;
    this.mpInRace = false;

    const myProfile = {
      id: this.localPlayerId,
      name: saveNickname(playerProfile.name),
      carId: playerProfile.carId,
      paintColor: playerProfile.paintColor
    };

    // Optimistic local entry while connecting
    this.mpPlayers.set(this.localPlayerId, {
      ...myProfile,
      slot: 1,
      isHost: false,
      ready: true
    });
    if (this.onMpLobbyUpdate) {
      this.onMpLobbyUpdate(this.getLobbySnapshot());
    }
    if (this.onMpStatusToast) {
      this.onMpStatusToast(`방 ${cleanCode} 에 연결 중...`);
    }

    this._openMpBroadcastChannel(cleanCode);
    if (this.mpBroadcastCh) {
      try {
        this.mpBroadcastCh.postMessage({
          type: 'bc_join_req',
          senderId: this.localPlayerId,
          player: myProfile
        });
      } catch {}
    }

    if (typeof window.Peer === 'undefined') return;

    try {
      this.mpPeer = new window.Peer(PEER_CONFIG);
      this.mpPeer.on('open', () => {
        if (this.mpRole !== 'guest') return;
        const conn = this.mpPeer.connect(ROOM_PREFIX + cleanCode, { reliable: true });
        this.mpHostConn = conn;

        conn.on('open', () => {
          conn.send({ type: 'mp_join', player: myProfile });
        });

        conn.on('data', data => this._handlePacketFromHost(data));

        conn.on('close', () => {
          if (this.mpRole === 'guest') {
            if (this.onMpStatusToast) this.onMpStatusToast('방장과의 연결이 종료되었습니다');
            this.leaveMultiplayerRoom(true);
          }
        });
      });

      this.mpPeer.on('error', err => {
        if (err && err.type === 'peer-unavailable') {
          if (this.onMpStatusToast) {
            this.onMpStatusToast(`방 코드(${cleanCode})를 찾을 수 없습니다. 코드를 확인해 주세요.`);
          }
        }
      });
    } catch {}
  }

  _handlePacketFromHost(data) {
    if (!data) return;
    if (data.type === 'mp_rejected') {
      if (this.onMpStatusToast) this.onMpStatusToast(data.reason || '방에 입장할 수 없습니다');
      this.leaveMultiplayerRoom(true);
      return;
    }

    if (data.type === 'mp_welcome' || data.type === 'mp_lobby') {
      if (data.settings) {
        this.mpSettings = { ...this.mpSettings, ...data.settings };
      }
      if (Array.isArray(data.players)) {
        this.mpPlayers.clear();
        data.players.forEach(p => this.mpPlayers.set(p.id, p));
      }
      if (data.type === 'mp_welcome' && this.onMpStatusToast) {
        this.onMpStatusToast(`방 ${this.mpRoomCode} 입장 완료! (${this.mpPlayers.size}/${MAX_MP_PLAYERS}명)`);
      }
      if (this.onMpLobbyUpdate) {
        this.onMpLobbyUpdate(this.getLobbySnapshot());
      }
      return;
    }

    if (data.type === 'mp_race_start') {
      this.mpInRace = true;
      if (data.settings) this.mpSettings = { ...this.mpSettings, ...data.settings };
      if (Array.isArray(data.players)) {
        this.mpPlayers.clear();
        data.players.forEach(p => this.mpPlayers.set(p.id, p));
      }
      if (this.onMpRaceStart) {
        this.onMpRaceStart({
          settings: this.mpSettings,
          players: this._getSortedPlayersArray(),
          localPlayerId: this.localPlayerId
        });
      }
      return;
    }

    if (data.type === 'mp_world_snapshot' && Array.isArray(data.states)) {
      const remotes = data.states.filter(st => st.id !== this.localPlayerId);
      if (this.onMpWorldSnapshot) {
        this.onMpWorldSnapshot(remotes);
      }
      return;
    }

    if (data.type === 'mp_room_closed') {
      if (this.onMpStatusToast) this.onMpStatusToast('방장이 방을 종료했습니다');
      this.leaveMultiplayerRoom(true);
    }
  }

  updateLocalPlayerMeta(patch) {
    if (patch.name) patch.name = saveNickname(patch.name);
    if (this.mpRole === 'solo') return;

    const me = this.mpPlayers.get(this.localPlayerId);
    if (me) {
      Object.assign(me, patch);
    }

    if (this.mpRole === 'host') {
      this._emitLobbyUpdateAndBroadcast();
    } else if (this.mpRole === 'guest') {
      const pkt = {
        type: 'mp_player_update',
        senderId: this.localPlayerId,
        id: this.localPlayerId,
        patch
      };
      if (this.mpHostConn && this.mpHostConn.open) {
        try { this.mpHostConn.send(pkt); } catch {}
      }
      if (this.mpBroadcastCh) {
        try { this.mpBroadcastCh.postMessage(pkt); } catch {}
      }
      if (this.onMpLobbyUpdate) {
        this.onMpLobbyUpdate(this.getLobbySnapshot());
      }
    }
  }

  updateHostSettings(patch) {
    if (this.mpRole !== 'host') return;
    this.mpSettings = { ...this.mpSettings, ...patch };
    this._emitLobbyUpdateAndBroadcast();
  }

  hostStartMultiplayerRace() {
    if (this.mpRole !== 'host') return;
    this.mpInRace = true;
    const players = this._getSortedPlayersArray();
    const pkt = {
      type: 'mp_race_start',
      senderId: this.localPlayerId,
      settings: this.mpSettings,
      players
    };
    this._broadcastToGuests(pkt);
    if (this.onMpRaceStart) {
      this.onMpRaceStart({
        settings: this.mpSettings,
        players,
        localPlayerId: this.localPlayerId
      });
    }
  }

  sendLocalRaceState(statePacket) {
    if (this.mpRole === 'solo') return;
    if (this.mpRole === 'host') {
      this.mpLatestStates.set(this.localPlayerId, statePacket);
      this._deliverHostLocalSnapshot();
    } else if (this.mpRole === 'guest') {
      const pkt = {
        type: 'mp_player_state',
        senderId: this.localPlayerId,
        id: this.localPlayerId,
        s: statePacket
      };
      if (this.mpHostConn && this.mpHostConn.open) {
        try { this.mpHostConn.send(pkt); } catch {}
      } else if (this.mpBroadcastCh) {
        try { this.mpBroadcastCh.postMessage(pkt); } catch {}
      }
    }
  }

  _broadcastToGuests(pkt) {
    this.mpGuestConns.forEach(conn => {
      if (conn && conn.open) {
        try { conn.send(pkt); } catch {}
      }
    });
    if (this.mpBroadcastCh) {
      try { this.mpBroadcastCh.postMessage(pkt); } catch {}
    }
  }

  _getSortedPlayersArray() {
    return Array.from(this.mpPlayers.values()).sort((a, b) => a.slot - b.slot);
  }

  _emitLobbyUpdateAndBroadcast() {
    const players = this._getSortedPlayersArray();
    if (this.mpRole === 'host') {
      this._broadcastToGuests({
        type: 'mp_lobby',
        senderId: this.localPlayerId,
        roomCode: this.mpRoomCode,
        settings: this.mpSettings,
        players
      });
    }
    if (this.onMpLobbyUpdate) {
      this.onMpLobbyUpdate(this.getLobbySnapshot());
    }
  }

  getLobbySnapshot() {
    return {
      role: this.mpRole,
      roomCode: this.mpRoomCode,
      players: this._getSortedPlayersArray(),
      settings: { ...this.mpSettings },
      localPlayerId: this.localPlayerId,
      maxPlayers: MAX_MP_PLAYERS
    };
  }
}
