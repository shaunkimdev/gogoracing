import * as THREE from 'three';

/**
 * AAA Spring-Arm Racing Camera & Interactive 3D Marina Showroom Orbit Controller
 * Modes:
 *   0 — Dynamic 3rd-Person Spring-Arm Chase (showcases active aero wing, clearcoat reflections, drift angle & skid marks)
 *   1 — 1st-Person Driver Cockpit (live 3D steering wheel, shift LEDs & TFT telemetry cluster)
 *   2 — Aero Hood / Bonnet Cam (low high-speed coastal sense of speed)
 */
export class CameraSpringArmController {
  constructor(camera) {
    this.camera = camera;

    // Spring-arm kinematic state
    this.initialized = false;
    this.armYaw = 0;
    this.armDistance = 5.75;
    this.armHeight = 2.15;
    this.worldPos = new THREE.Vector3();
    this.lookTarget = new THREE.Vector3();

    // Interactive Marina Showroom Orbit State
    this.showroomAzimuth = 0.78;     // Default angle framing car + Marina Superyachts + Ocean Sunset!
    this.showroomElevation = 0.24;
    this.showroomRadius = 5.35;
    this._isDragging = false;
    this._lastPointerX = 0;
    this._lastPointerY = 0;
    this._idleOrbitTimer = 0;
  }

  bindShowroomOrbitEvents(domElement) {
    if (!domElement) return;

    domElement.addEventListener('pointerdown', ev => {
      this._isDragging = true;
      this._lastPointerX = ev.clientX;
      this._lastPointerY = ev.clientY;
      this._idleOrbitTimer = 3.5;
    });

    window.addEventListener('pointermove', ev => {
      if (!this._isDragging) return;
      const dx = ev.clientX - this._lastPointerX;
      const dy = ev.clientY - this._lastPointerY;
      this._lastPointerX = ev.clientX;
      this._lastPointerY = ev.clientY;
      this.showroomAzimuth -= dx * 0.0075;
      this.showroomElevation = Math.max(0.08, Math.min(0.55, this.showroomElevation + dy * 0.0045));
      this._idleOrbitTimer = 3.5;
    });

    const endDrag = () => {
      this._isDragging = false;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  snapToVehicle(state) {
    this.armYaw = state.heading;
    this.armDistance = 5.75;
    this.initialized = true;
  }

  update({ dt, state: s, cockpit: c, showroomMode }) {
    if (!c || !this.camera) return;

    //Mode visibility: Exterior shown in Showroom & Spring-Arm Chase (mode 0); Interior shown in Cockpit (1) & Hood (2)
    const isFirstPerson = !showroomMode && (s.cameraMode === 1 || s.cameraMode === 2);
    c.setCameraVisibility(isFirstPerson, showroomMode);

    if (showroomMode) {
      // Gentle auto-orbit overlooking the Marina & Sunset unless user is actively dragging 360°
      if (!this._isDragging) {
        if (this._idleOrbitTimer > 0) {
          this._idleOrbitTimer = Math.max(0, this._idleOrbitTimer - dt);
        } else {
          this.showroomAzimuth += dt * 0.24;
        }
      }

      const horizR = Math.cos(this.showroomElevation) * this.showroomRadius;
      const camY = 0.65 + Math.sin(this.showroomElevation) * this.showroomRadius;
      const localCam = new THREE.Vector3(
        Math.sin(this.showroomAzimuth) * horizR,
        camY,
        Math.cos(this.showroomAzimuth) * horizR
      );
      // Offset look slightly so car sits cleanly in left-center viewport next to Showroom UI dock
      const localLook = new THREE.Vector3(0.35, 0.68, 0.05);

      this.camera.fov += (44 - this.camera.fov) * Math.min(1, dt * 4.5);
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
      return;
    }

    if (!this.initialized) {
      this.snapToVehicle(s);
    }

    const kmh = Math.abs(s.speed) * 3.6;
    const baseFov = s.cameraMode === 0 ? 63 : 66;
    const targetFov = baseFov + Math.min(16, (kmh / 305) * 16) + (s.nitroActive ? 6.5 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5.5);
    this.camera.updateProjectionMatrix();

    const roadRumble = (s.offTrack ? 0.032 : (s.onCurb ? 0.018 : 0.0024)) * Math.min(1, kmh / 75);
    const bobY = Math.sin(performance.now() * 0.055) * roadRumble;
    const shakeX = (Math.random() - 0.5) * s.cameraShake * 0.28;
    const shakeY = (Math.random() - 0.5) * s.cameraShake * 0.28;

    if (s.cameraMode === 0) {
      // --- 3RD-PERSON DYNAMIC SPRING-ARM CHASE CAMERA ---
      // Follow blend of nose heading & velocity vector so power-slides expose the car's sculpted widebody angle!
      const desiredYaw = s.heading + s.lateralSlip * 0.58;
      let yawDiff = desiredYaw - this.armYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

      const yawStiffness = s.speed < -0.5 ? 4.5 : 8.2;
      this.armYaw += yawDiff * Math.min(1, dt * yawStiffness);

      // Spring-arm length stretches under acceleration/DRS and compresses under heavy airbrake deceleration
      const targetDist =
        5.55 +
        s.throttleAxis * 0.36 +
        (s.nitroActive ? 0.48 : 0) -
        s.brakeAxis * 0.32;
      this.armDistance += (targetDist - this.armDistance) * Math.min(1, dt * 6.0);

      const pitchOffset = -s.pitch * 2.2;
      const desiredCamPos = new THREE.Vector3(
        s.pos.x + Math.sin(this.armYaw) * this.armDistance + shakeX,
        Math.max(s.pos.y + 1.25, s.pos.y + this.armHeight + pitchOffset + bobY + shakeY),
        s.pos.z + Math.cos(this.armYaw) * this.armDistance
      );

      this.worldPos.lerp(desiredCamPos, Math.min(1, dt * 18));
      if (this.worldPos.distanceToSquared(desiredCamPos) > 36) {
        this.worldPos.copy(desiredCamPos);
      }

      // Look ahead toward apex along car forward vector
      const apexLead = s.steerAngle * 1.15;
      const forwardX = -Math.sin(s.heading);
      const forwardZ = -Math.cos(s.heading);
      const rightX = Math.cos(s.heading);
      const rightZ = -Math.sin(s.heading);

      const desiredLook = new THREE.Vector3(
        s.pos.x + forwardX * 6.5 + rightX * apexLead,
        s.pos.y + 0.98 + s.pitch * 3.0,
        s.pos.z + forwardZ * 6.5 + rightZ * apexLead
      );
      this.lookTarget.lerp(desiredLook, Math.min(1, dt * 20));

      this.camera.position.copy(this.worldPos);
      this.camera.lookAt(this.lookTarget);
      // Subtle horizon banking into high-G corners
      this.camera.rotation.z += -s.steerAngle * 0.018 * Math.min(1, kmh / 170);
    } else if (s.cameraMode === 1) {
      // --- 1ST-PERSON DRIVER COCKPIT VIEW ---
      const leanX = -s.steerAngle * 0.014 * Math.min(1, kmh / 140);
      const localCam = new THREE.Vector3(leanX + shakeX, 1.24 + bobY + shakeY, 0.24);
      const localLook = new THREE.Vector3(s.steerAngle * 0.45, 1.11, -16);
      this.camera.position.copy(localCam.applyMatrix4(c.chassisGroup.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.chassisGroup.matrixWorld));
      this.camera.rotation.z += -s.steerAngle * 0.012 * Math.min(1, kmh / 160);
    } else {
      // --- LOW AERO HOOD / BONNET VIEW ---
      const localCam = new THREE.Vector3(shakeX, 1.14 + bobY + shakeY, -0.76);
      const localLook = new THREE.Vector3(s.steerAngle * 0.5, 0.98, -22);
      this.camera.position.copy(localCam.applyMatrix4(c.chassisGroup.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.chassisGroup.matrixWorld));
    }
  }
}
