import * as THREE from 'three';
import { TRACK_HALF_WIDTH, TRACK_SAMPLES } from './track.js?v=3.6';

const CHECKPOINT_NAMES = [
  'MARINA BOULEVARD',
  'SEAWALL NORTH',
  'CLIFFSIDE ASCENT',
  'RIVIERA OVERLOOK',
  'CÔTE D’AZUR SWEEP',
  'PALM CHICANE',
  'RESORT PROMENADE',
  'FINISH LINE'
];

/**
 * Waterfront Time-Attack Checkpoint Manager
 * Renders 3D illuminated holographic coastal checkpoint arches, tracks sequential gate crossings,
 * awards time extensions, and computes distance to the next active gate.
 */
export class CheckpointManager {
  constructor(scene, track, { onCheckpointCleared, onTimeExpired } = {}) {
    this.scene = scene;
    this.track = track;
    this.onCheckpointCleared = onCheckpointCleared;
    this.onTimeExpired = onTimeExpired;

    this.mode = 'time-attack'; // 'time-attack' | 'circuit-gp'
    this.gates = [];
    this.activeIdx = 0;
    this.clearedCount = 0;
    this.timeRemaining = 34.0;
    this.lastBonusSec = 0;
    this.bonusFlashTimer = 0;
    this.expired = false;

    this._buildGates();
  }

  _buildGates() {
    const numGates = 8;
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.85,
      roughness: 0.22
    });

    for (let i = 0; i < numGates; i++) {
      // Gate 0..6 around circuit (0.125 .. 0.875), Gate 7 at Start/Finish (0.996)
      const t = i < numGates - 1 ? (i + 1) / numGates : 0.996;
      const sampleIdx = Math.floor(t * TRACK_SAMPLES) % TRACK_SAMPLES;
      const pos = this.track.points[sampleIdx];
      const tan = this.track.tangents[sampleIdx];

      const group = new THREE.Group();
      group.position.copy(pos);
      group.lookAt(pos.clone().add(tan));

      const span = TRACK_HALF_WIDTH + 1.35;

      // Left & Right Carbon-Titanium Arch Pylons
      [-span, span].forEach(x => {
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.2, 0.65), pylonMat);
        base.position.set(x, 3.1, 0);
        group.add(base);
      });

      // Glowing Neon Top Arch Beam & Side Light Blades (blooms in UnrealBloomPass!)
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.55
      });

      if (i < numGates - 1) {
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.7, 0.42, 0.45), glowMat);
        topBeam.position.set(0, 6.2, 0);
        group.add(topBeam);
      }

      [-span + 0.36, span - 0.36].forEach(x => {
        const sideBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 5.8, 0.28), glowMat);
        sideBlade.position.set(x, 3.0, 0);
        group.add(sideBlade);
      });

      // Translucent Holographic Energy Curtain across road for Active Gate
      const curtainMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(span * 1.92, 5.2), curtainMat);
      curtain.position.set(0, 2.8, 0);
      group.add(curtain);

      // Floating Top Beacon Chevron Ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.08, 8, 24),
        glowMat
      );
      ring.position.set(0, 7.4, 0);
      group.add(ring);

      this.scene.add(group);
      this.gates.push({
        index: i,
        name: CHECKPOINT_NAMES[i] || `SECTOR ${i + 1}`,
        t,
        pos: pos.clone(),
        group,
        glowMat,
        curtainMat,
        ring
      });
    }

    this._refreshGateVisuals(0);
  }

  setMode(mode) {
    this.mode = mode === 'circuit-gp' ? 'circuit-gp' : 'time-attack';
  }

  reset() {
    this.activeIdx = 0;
    this.clearedCount = 0;
    this.timeRemaining = 35.0;
    this.lastBonusSec = 0;
    this.bonusFlashTimer = 0;
    this.expired = false;
    this._refreshGateVisuals(0);
  }

  _refreshGateVisuals(timeSec) {
    this.gates.forEach((g, idx) => {
      const isActive = idx === this.activeIdx;
      if (isActive) {
        g.glowMat.color.setHex(0x22d3ee);
        g.glowMat.opacity = 0.96;
        g.curtainMat.color.setHex(0x22d3ee);
        g.curtainMat.opacity = 0.13 + Math.sin(timeSec * 5.0) * 0.04;
        g.ring.visible = true;
        g.ring.position.y = 7.4 + Math.sin(timeSec * 3.5) * 0.25;
        g.ring.rotation.y = timeSec * 1.8;
      } else {
        g.glowMat.color.setHex(0xf59e0b);
        g.glowMat.opacity = 0.26;
        g.curtainMat.opacity = 0.0;
        g.ring.visible = false;
      }
    });
  }

  update({ dt, timeSec, started, finished, playerPos, playerTrackT, lap, kmh }) {
    if (this.bonusFlashTimer > 0) {
      this.bonusFlashTimer = Math.max(0, this.bonusFlashTimer - dt);
    }

    this._refreshGateVisuals(timeSec);

    if (!started || finished || this.expired) {
      return this.getHUDData(playerPos);
    }

    // Countdown clock in Time-Attack Mode
    if (this.mode === 'time-attack') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0 && !this.expired) {
        this.expired = true;
        if (this.onTimeExpired) this.onTimeExpired();
        return this.getHUDData(playerPos);
      }
    }

    // Check active gate crossing (either proximity <= 14.5m OR wrapped trackT progression across gate.t)
    const activeGate = this.gates[this.activeIdx];
    if (activeGate) {
      const distSq = playerPos.distanceToSquared(activeGate.pos);
      let tDiff = playerTrackT - activeGate.t;
      if (tDiff < -0.5) tDiff += 1.0;
      if (tDiff > 0.5) tDiff -= 1.0;

      if (distSq < 215 || (tDiff >= 0 && tDiff < 0.045)) {
        this._handleGateCleared(activeGate, lap, kmh);
      }
    }

    return this.getHUDData(playerPos);
  }

  _handleGateCleared(gate, lap, kmh) {
    this.clearedCount += 1;
    // Progressive time extension scaled slightly by lap difficulty
    const baseBonus = lap === 1 ? 8.0 : (lap === 2 ? 7.0 : 6.2);
    const speedBonus = kmh > 240 ? 0.8 : (kmh > 190 ? 0.4 : 0);
    const addedSec = Number((baseBonus + speedBonus).toFixed(1));

    if (this.mode === 'time-attack') {
      this.timeRemaining = Math.min(60.0, this.timeRemaining + addedSec);
    }
    this.lastBonusSec = addedSec;
    this.bonusFlashTimer = 1.6;

    // Brief emerald celebration flash on cleared gate
    gate.glowMat.color.setHex(0x34d399);
    gate.curtainMat.color.setHex(0x34d399);
    gate.curtainMat.opacity = 0.28;

    this.activeIdx = (this.activeIdx + 1) % this.gates.length;

    if (this.onCheckpointCleared) {
      this.onCheckpointCleared({
        gateName: gate.name,
        gateIndex: gate.index + 1,
        totalGates: this.gates.length,
        addedSec,
        timeRemaining: this.timeRemaining,
        kmh: Math.round(kmh)
      });
    }
  }

  getHUDData(playerPos) {
    const activeGate = this.gates[this.activeIdx];
    const distMeters = activeGate && playerPos
      ? Math.round(playerPos.distanceTo(activeGate.pos))
      : 0;

    return {
      mode: this.mode,
      timeRemaining: this.timeRemaining,
      activeGateIndex: this.activeIdx + 1,
      totalGates: this.gates.length,
      activeGateName: activeGate ? activeGate.name : 'FINISH',
      distMeters,
      lastBonusSec: this.lastBonusSec,
      bonusFlashTimer: this.bonusFlashTimer,
      clearedCount: this.clearedCount
    };
  }
}
