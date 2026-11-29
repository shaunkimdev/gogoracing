// Dual-Transport Real-Time Link:
// 1) PeerJS WebRTC (cross-device PC <-> Smartphone over Internet / Wi-Fi with multi-STUN + auto-reconnect)
// 2) BroadcastChannel (instant same-browser testing across tabs)

const PEER_PREFIX = 'gogoracing-v2-';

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

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'GG';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export class RaceNetwork {
  constructor(roomId) {
    this.roomId = roomId;
    this.hostPeer = null;
    this.hostConn = null;
    this.ctrlPeer = null;
    this.ctrlConn = null;
    this.ctrlRoom = roomId;
    this.ctrlReconnectTimer = null;
    this.ctrlWantConnect = false;

    this.onHostStatus = null;       // (connected, message)
    this.onControllerInput = null;  // ({ steer, accel, brake, nitro, action })
    this.onCtrlStatus = null;       // (connected, message)
    this.onTelemetry = null;        // ({ speed, gear, pos, lap, rpmPct, nitroCharge, rumble, collision, ping })

    this.broadcastCh = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.broadcastCh = new BroadcastChannel('gogoracing-v2-channel');
        this.broadcastCh.onmessage = ev => this._handleBroadcast(ev.data);
      }
    } catch {
      // Sandbox fallback
    }
  }

  _handleBroadcast(d) {
    if (!d) return;
    if (d.type === 'ctrl' && d.room === this.roomId) {
      if (this.onHostStatus) this.onHostStatus(true, '핸들 연결됨 (로컬)');
      if (this.onControllerInput) this.onControllerInput(d);
    } else if (d.type === 'telemetry' && d.room === this.ctrlRoom) {
      if (this.onTelemetry) this.onTelemetry(d);
    }
  }

  // ---------- HOST (PC 1st-Person Screen) ----------
  initHost() {
    if (typeof window.Peer === 'undefined') return;
    if (this.hostPeer) {
      try { this.hostPeer.destroy(); } catch {}
    }

    try {
      this.hostPeer = new window.Peer(PEER_PREFIX + this.roomId, PEER_CONFIG);

      this.hostPeer.on('open', () => {
        if (this.onHostStatus) this.onHostStatus(false, '스마트폰 핸들 연결 (QR)');
      });

      this.hostPeer.on('connection', conn => {
        // Close stale connection if replacing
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
            if (this.onHostStatus) this.onHostStatus(false, '연결 끊김 (QR 재연결)');
          }
        });

        conn.on('error', () => {
          if (this.onHostStatus) this.onHostStatus(false, '연결 재시도 대기 중');
        });
      });

      this.hostPeer.on('disconnected', () => {
        try { this.hostPeer.reconnect(); } catch {}
      });

      this.hostPeer.on('error', () => {
        // Silently allow local/keyboard play even if signaling server is unreachable
      });
    } catch {
      // Fallback
    }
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

  // ---------- CONTROLLER (Smartphone Gyro Steering Wheel) ----------
  connectController(roomCode) {
    const cleanRoom = (roomCode || '').trim().toUpperCase();
    if (!cleanRoom) return;
    this.ctrlRoom = cleanRoom;
    this.ctrlWantConnect = true;
    clearTimeout(this.ctrlReconnectTimer);

    if (this.onCtrlStatus) this.onCtrlStatus(false, 'PC 레이싱 화면 찾는 중...');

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

      this.ctrlPeer.on('open', () => {
        this._dialHost();
      });

      this.ctrlPeer.on('error', err => {
        const msg = err && err.type === 'peer-unavailable'
          ? `룸 ${this.ctrlRoom} 대기 중...`
          : '재연결 시도 중...';
        if (this.onCtrlStatus) this.onCtrlStatus(false, msg);
        this._scheduleCtrlReconnect();
      });

      this.ctrlPeer.on('disconnected', () => {
        if (this.ctrlWantConnect) {
          this._scheduleCtrlReconnect();
        }
      });
    } catch {
      if (this.onCtrlStatus) this.onCtrlStatus(false, '로컬 모드');
    }
  }

  _dialHost() {
    if (!this.ctrlPeer || !this.ctrlWantConnect) return;
    try {
      const conn = this.ctrlPeer.connect(PEER_PREFIX + this.ctrlRoom, { reliable: false });
      this.ctrlConn = conn;

      conn.on('open', () => {
        clearTimeout(this.ctrlReconnectTimer);
        if (this.onCtrlStatus) this.onCtrlStatus(true, 'PC 1인칭 화면과 실시간 연동됨');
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
        if (this.onCtrlStatus) this.onCtrlStatus(false, '연결 끊김 — 재연결 중...');
        this._scheduleCtrlReconnect();
      });

      conn.on('error', () => {
        if (this.onCtrlStatus) this.onCtrlStatus(false, 'PC 룸 연결 재시도 중...');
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
        this._dialHost();
      } else {
        this.connectController(this.ctrlRoom);
      }
    }, 2400);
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
}
