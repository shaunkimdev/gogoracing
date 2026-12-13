import * as THREE from 'three';
import { TRACK_HALF_WIDTH, TRACK_SAMPLES, isTrackTWet } from './track.js?v=3.6';

/**
 * Simcade Vehicle Physics Controller supporting two distinct Hero Archetypes:
 *  - Car A (McLaren Style): Lightweight carbon chassis, active rear airbrake wing, high speed-scaled downforce, razor-sharp turn-in.
 *  - Car B (Porsche Style): Rear-biased weight transfer, controlled forgiving power-slides, superior corner-exit mechanical traction.
 */
export class SimcadeVehiclePhysics {
  constructor() {
    this._stoppedTimer = 1.0;
    this._heaveVel = 0;
    this._prevSpeed = 0;
  }

  reset() {
    this._stoppedTimer = 1.0;
    this._heaveVel = 0;
    this._prevSpeed = 0;
  }

  step({
    dt,
    state: s,
    carSpec,
    track,
    keyInput,
    remoteInput,
    cornerAssist,
    findNearestTrackInfo
  }) {
    const p = carSpec.physics;
    const useRemote = remoteInput.connected && (Date.now() - remoteInput.lastPacketAt < 2500);

    // 1) Keyboard + Smartphone 2-Axis Gyro Input Fusion
    const keySteerTarget = (keyInput.right ? 1 : 0) - (keyInput.left ? 1 : 0);
    if (keySteerTarget !== 0) {
      s.keySteerAxis += Math.sign(keySteerTarget - s.keySteerAxis) * Math.min(Math.abs(keySteerTarget - s.keySteerAxis), dt * 4.2);
    } else {
      s.keySteerAxis += -Math.sign(s.keySteerAxis) * Math.min(Math.abs(s.keySteerAxis), dt * 6.0);
    }

    let targetSteer = useRemote ? remoteInput.steer : 0;
    if (keyInput.left || keyInput.right || Math.abs(s.keySteerAxis) > 0.01) {
      targetSteer = Math.abs(s.keySteerAxis) > Math.abs(targetSteer) ? s.keySteerAxis : targetSteer;
    }

    const targetThrottle = Math.max(keyInput.accel ? 1 : 0, useRemote ? remoteInput.accel : 0);
    const targetBrake = Math.max(keyInput.brake ? 1 : 0, useRemote ? remoteInput.brake : 0);
    const nitroWant = (useRemote && remoteInput.nitro) || keyInput.nitro;

    // 2) Progressive Analog Pedal Ramping
    if (targetThrottle > s.throttleAxis) {
      s.throttleAxis = Math.min(targetThrottle, s.throttleAxis + dt * p.throttleRampUp);
    } else {
      s.throttleAxis = Math.max(targetThrottle, s.throttleAxis - dt * 2.8);
    }

    if (targetBrake > s.brakeAxis) {
      s.brakeAxis = Math.min(targetBrake, s.brakeAxis + dt * p.brakeRampUp);
    } else {
      s.brakeAxis = Math.max(targetBrake, s.brakeAxis - dt * 3.4);
    }

    // 3) Speed-Sensitive Steering Rack Damping (prevents high-speed twitching while accelerating)
    const speedNorm = Math.min(1, Math.abs(s.speed) / p.maxSpeedMs);
    const sharpness = p.steeringSharpness || 4.0;
    const steerFollowRate = sharpness * (1 - 0.34 * speedNorm);
    s.steerAngle += (targetSteer - s.steerAngle) * Math.min(1, dt * steerFollowRate);

    // 4) DRS / Nitro Boost
    if (s.started && !s.finished && nitroWant && s.throttleAxis > 0.25 && s.nitroCharge > 0.04) {
      s.nitroActive = true;
      s.nitroCharge = Math.max(0, s.nitroCharge - dt * 0.27);
    } else {
      s.nitroActive = false;
      const regen = s.brakeAxis > 0.15 ? 0.11 : (s.slipstream ? 0.15 : 0.05);
      s.nitroCharge = Math.min(1, s.nitroCharge + dt * regen);
    }

    // 5) Aerodynamic Downforce & Active Rear Wing State
    const downforceG = (p.downforceCoeff || 1.2) * speedNorm * speedNorm;
    if (p.hasActiveAero) {
      if (s.brakeAxis > 0.16 && Math.abs(s.speed) > 10) {
        s.aeroState = 'AIRBRAKE';
      } else if (s.nitroActive) {
        s.aeroState = 'DRS OPEN';
      } else if (Math.abs(s.speed) > 26) {
        s.aeroState = 'HIGH-DF';
      } else {
        s.aeroState = 'AERO AUTO';
      }
    } else {
      s.aeroState = s.nitroActive ? 'DRS FLAP' : (Math.abs(s.lateralSlip) > 0.055 ? 'POWER-SLIDE' : 'TRACTION+');
    }

    const preInfo = findNearestTrackInfo(s.pos, s.trackT);
    s.onWetPatch = !s.offTrack && isTrackTWet(preInfo.t);

    const prevSpeed = s.speed;

    // 6) Longitudinal & Lateral Simcade Vehicle Dynamics
    if (s.started && !s.finished) {
      const boostAdd = s.nitroActive ? p.nitroBonusMs : (s.slipstream ? 4.0 : 0);
      const topSpeed = (s.offTrack ? 38 : p.maxSpeedMs) + boostAdd;

      if (Math.abs(s.speed) < 0.45) {
        this._stoppedTimer = Math.min(1.0, this._stoppedTimer + dt);
      } else if (s.speed > 0.6) {
        this._stoppedTimer = 0;
      }

      // Corner-exit traction multiplier (Porsche rear-weight bias hooks up harder accelerating out of turns!)
      const isCornerExit = Math.abs(s.steerAngle) > 0.12 && Math.abs(s.steerAngle) < 0.72 && s.speed > 14 && s.speed < 64;
      const cornerExitBoost = isCornerExit ? (p.cornerExitTraction || 1.0) : 1.0;

      // Forward Throttle
      if (s.throttleAxis > 0.01) {
        if (s.speed < -0.15) {
          s.speed = Math.min(0, s.speed + p.brakeDecel * s.throttleAxis * dt);
        } else {
          const spFrac = Math.max(0, Math.min(1, s.speed / topSpeed));
          const torqueCurve = 1.0 - 0.54 * Math.pow(spFrac, 1.12);
          const surfaceMult = s.offTrack ? 0.52 : (s.onWetPatch ? 0.94 : 1.0);
          const nitroMult = s.nitroActive ? 1.34 : 1.0;
          s.speed += p.accelBase * cornerExitBoost * surfaceMult * nitroMult * torqueCurve * s.throttleAxis * dt;
        }
      }

      // Progressive Braking + Active Aero Airbrake Deceleration (or Reverse from rest)
      if (s.brakeAxis > 0.01) {
        if (s.speed > 0.45) {
          const airbrakeAdd = p.hasActiveAero ? (p.airbrakeBonusDecel || 2.5) * speedNorm * speedNorm : 0.4 * speedNorm;
          s.speed = Math.max(0, s.speed - (p.brakeDecel + airbrakeAdd) * s.brakeAxis * dt);
        } else if (this._stoppedTimer >= 0.18 || s.speed < -0.05) {
          const maxRev = (p.maxReverseMs || 16) * s.brakeAxis;
          const revAccel = p.reverseAccel || 6.2;
          if (-s.speed < maxRev) {
            s.speed = Math.max(-maxRev, s.speed - revAccel * s.brakeAxis * dt);
          } else {
            s.speed += 3.5 * dt;
          }
        }
      }

      // Drag, Rolling Resistance & Drift Scrub
      const dragCoeff = s.nitroActive ? p.aeroDrag * 0.82 : (s.aeroState === 'AIRBRAKE' ? p.aeroDrag * 1.45 : p.aeroDrag);
      const dragForce = dragCoeff * s.speed * Math.abs(s.speed);
      const rollingRes = (s.offTrack ? 4.0 : 0.52) * Math.sign(s.speed);
      const engineBrake = (s.throttleAxis < 0.04 && s.brakeAxis < 0.04 && Math.abs(s.speed) > 0.15)
        ? 0.92 * Math.sign(s.speed)
        : 0;

      // Forgiving drift speed retention so high-speed slides feel fun rather than bogging down
      const cornerScrub = s.speed > 28
        ? Math.abs(s.steerAngle) * Math.abs(s.steerAngle) * (s.speed - 24) * 0.068
        : 0;

      const decelTotal = (dragForce + rollingRes + engineBrake + cornerScrub) * dt;
      if (Math.abs(decelTotal) > Math.abs(s.speed) && s.throttleAxis < 0.04 && s.brakeAxis < 0.04) {
        s.speed = 0;
      } else {
        s.speed -= decelTotal;
      }

      if (s.offTrack && s.speed > 38) {
        s.speed -= 9.5 * dt;
      }
      s.speed = Math.max(-(p.maxReverseMs || 16), Math.min(topSpeed, s.speed));

      // Speed-Sensitive Rotational Yaw + Physical Lateral-G Envelope (smooth arcs at any speed!)
      const absSpd = Math.abs(s.speed);
      const lowSpeedRamp = Math.min(1, absSpd / 7.5);
      const spRatio = Math.min(1, absSpd / p.maxSpeedMs);
      const rawMaxYaw = lowSpeedRamp * (p.lowSpeedYaw * (1 - spRatio * 0.82) + p.highSpeedYaw * (spRatio * 0.82));
      const maxLatAccel = (p.maxLateralAccel || 33.0) + downforceG * 2.5;
      const gLimitedYaw = maxLatAccel / Math.max(14.0, absSpd);
      const maxYaw = Math.min(rawMaxYaw, gLimitedYaw);

      const dirSign = s.speed >= 0 ? 1 : -1;
      let targetYawVel = -s.steerAngle * maxYaw * dirSign;

      // Harmonious Non-Stacking Corner Curvature Assist (fades out as driver actively steers so it NEVER over-rotates!)
      if (cornerAssist && s.speed > 9) {
        const curTan = track.tangents[preInfo.idx];
        const nextIdx = (preInfo.idx + 8) % TRACK_SAMPLES;
        const nextTan = track.tangents[nextIdx];
        const curH = Math.atan2(-curTan.x, -curTan.z);
        const nextH = Math.atan2(-nextTan.x, -nextTan.z);

        let curveDiff = nextH - curH;
        while (curveDiff > Math.PI) curveDiff -= Math.PI * 2;
        while (curveDiff < -Math.PI) curveDiff += Math.PI * 2;

        let angleErr = curH - s.heading;
        while (angleErr > Math.PI) angleErr -= Math.PI * 2;
        while (angleErr < -Math.PI) angleErr += Math.PI * 2;

        if (Math.abs(angleErr) < 1.10) {
          const segDist = (8 / TRACK_SAMPLES) * track.length;
          const roadYawRate = (curveDiff / Math.max(1, segDist)) * s.speed;
          const assistFade = Math.max(0.10, 1.0 - Math.abs(s.steerAngle) * 1.25);
          const gentleAlign = Math.max(-0.35, Math.min(0.35, angleErr)) * 0.24 * assistFade;
          targetYawVel += roadYawRate * 0.36 * assistFade + gentleAlign;
        }
      }

      // Smooth rotational chassis inertia (eliminates sudden snap-oversteer)
      const yawDamp = p.hasActiveAero ? 4.6 : 4.2;
      s.yawVel += (targetYawVel - s.yawVel) * Math.min(1, dt * yawDamp);
      s.heading += s.yawVel * dt;

      // Simcade Drift / Rear Weight-Transfer Power-Slide Angle
      // Trail-braking or heavy throttle at high steer induces controllable rear slip (especially on Porsche!)
      const rearBiasBoost = ((p.rearWeightBias || 0.54) - 0.50) * 2.2; // ~0.04 McLaren vs ~0.33 Porsche
      const trailBrakeTransfer = s.brakeAxis > 0.15 && absSpd > 28 ? 1.25 : 1.0;
      const powerOversteer = s.throttleAxis > 0.65 && absSpd > 24 ? (1.0 + rearBiasBoost) : 1.0;
      const wetSlideMult = s.onWetPatch ? 1.22 : 1.0;

      // Note: When steering right (steerAngle > 0), car rotates clockwise (heading decreases),
      // while velocity vector lags slightly behind nose rotation -> nose points inward into apex!
      const rawSlipTarget =
        s.steerAngle *
        Math.max(0, (absSpd - 26) / 52) *
        p.driftFactor *
        trailBrakeTransfer *
        powerOversteer *
        wetSlideMult;

      const clampedSlip = Math.max(-0.26, Math.min(0.26, rawSlipTarget));
      const slipRate = Math.abs(clampedSlip) > Math.abs(s.lateralSlip) ? 3.8 : (p.driftRecovery || 5.0);
      s.lateralSlip += (clampedSlip - s.lateralSlip) * Math.min(1, dt * slipRate);
      s.driftDeg = Math.round(Math.abs(s.lateralSlip) * (180 / Math.PI));

      // Travel direction lags behind nose heading during a drift -> authentic apex-pointing power-slide!
      const travelHeading = s.heading + s.lateralSlip;
      s.pos.x += -Math.sin(travelHeading) * s.speed * dt;
      s.pos.z += -Math.cos(travelHeading) * s.speed * dt;
    } else {
      s.lateralSlip *= Math.max(0, 1 - dt * 5);
      s.driftDeg = 0;
    }

    // 7) Realistic 4-Corner Suspension Travel (Pitch Dive/Squat, Corner Roll, Spring-Damper Heave)
    const longAccel = (s.speed - prevSpeed) / Math.max(0.001, dt);
    const rearSquatMult = 0.8 + (p.rearWeightBias || 0.54);
    const stiff = p.suspensionStiffness || 1.0;

    // Positive accel -> rear squats (nose up: positive X rotation in our car frame? Wait: car forward is -Z, so positive rotation.x pitches nose UP!)
    const targetSuspPitch = Math.max(
      -0.038,
      Math.min(0.034, (longAccel * 0.00135 * rearSquatMult) / stiff)
    );
    s.accelPitch += (targetSuspPitch - s.accelPitch) * Math.min(1, dt * 7.5);

    // Lateral G body roll (leans slightly away from turn center)
    const latAccel = s.yawVel * s.speed;
    const targetRoll = Math.max(-0.048, Math.min(0.048, (latAccel * 0.00085) / stiff));
    s.suspRoll = (s.suspRoll || 0) + (targetRoll - (s.suspRoll || 0)) * Math.min(1, dt * 8.0);

    // Vertical suspension spring-damper compression (curb chatter + downforce compression)
    const curbImpulse = (s.onCurb && Math.abs(s.speed) > 12)
      ? Math.sin(performance.now() * 0.065) * 0.018
      : 0;
    const aeroCompression = -downforceG * 0.014;
    const targetHeave = aeroCompression + curbImpulse;

    const springForce = (targetHeave - (s.suspHeave || 0)) * (95 * stiff);
    const dampingForce = -this._heaveVel * 16;
    this._heaveVel += (springForce + dampingForce) * dt;
    s.suspHeave = Math.max(
      -(p.suspensionTravelMax || 0.065),
      Math.min(p.suspensionTravelMax || 0.065, (s.suspHeave || 0) + this._heaveVel * dt)
    );

    this._prevSpeed = s.speed;
    return { downforceG };
  }
}
