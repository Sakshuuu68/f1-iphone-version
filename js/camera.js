(function () {
  'use strict';

  var MODES = ['CHASE', 'TCAM', 'COCKPIT', 'ORBIT'];

  function ApexCamera(camera) {
    this.camera = camera;
    this.modeIndex = 0;
    this.currentPos = new THREE.Vector3(0, 6, 16);
    this.currentLook = new THREE.Vector3(0, 1.2, 0);
    this.orbitAngle = 0.55;
    this.shake = 0;
    this.transitionBlend = 1.0;
    this.currentRoll = 0;
  }

  ApexCamera.prototype.getMode = function () {
    return MODES[this.modeIndex];
  };

  ApexCamera.prototype.nextMode = function () {
    this.modeIndex = (this.modeIndex + 1) % MODES.length;
    this.transitionBlend = 0.0;
    return this.getMode();
  };

  ApexCamera.prototype.setMode = function (modeName) {
    var idx = MODES.indexOf(String(modeName || '').toUpperCase());
    if (idx >= 0 && idx !== this.modeIndex) {
      this.modeIndex = idx;
      this.transitionBlend = 0.0;
    }
    return this.getMode();
  };

  ApexCamera.prototype.snapToCar = function (state) {
    var sinH = Math.sin(state.heading);
    var cosH = Math.cos(state.heading);
    this.currentPos.set(state.x + sinH * 8.6, 3.2, state.z + cosH * 8.6);
    this.currentLook.set(state.x - sinH * 6.0, 1.0, state.z - cosH * 6.0);
    this.currentRoll = 0;
    this.transitionBlend = 1.0;
    this.camera.position.copy(this.currentPos);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.currentLook);
  };

  ApexCamera.prototype.update = function (state, dt, isMenu, baseFov) {
    baseFov = baseFov || 62;
    var sinH = Math.sin(state.heading);
    var cosH = Math.cos(state.heading);
    var fwdX = -sinH;
    var fwdZ = -cosH;
    var rightX = cosH;
    var rightZ = -sinH;

    // Speed-based FOV kick for visceral sense of speed
    var speedMs = Number.isFinite(state.speedMs) ? state.speedMs : 0;
    var speedRatio = Math.min(1, speedMs / 92);
    var targetFov = baseFov + (isMenu ? -6 : speedRatio * 15);
    var nextFov = this.camera.fov + (targetFov - this.camera.fov) * Math.min(1, dt * 6);
    if (Number.isFinite(nextFov)) {
      this.camera.fov = Math.max(40, Math.min(92, nextFov));
      this.camera.updateProjectionMatrix();
    }

    // Barrier / kerb camera shake
    this.shake = Math.max((state.impactStrength || 0) * 0.35 + (state.kerbRumble || 0) * 0.85, this.shake - dt * 2.5);
    var sx = (Math.random() - 0.5) * this.shake;
    var sy = (Math.random() - 0.5) * this.shake;

    var desiredPos = new THREE.Vector3();
    var desiredLook = new THREE.Vector3();
    var desiredRoll = 0;

    if (isMenu) {
      // Dramatic sunlit showcase angle framing the car clearly on the right half
      this.orbitAngle += dt * 0.22;
      var dist = 7.4;
      var ang = 0.65 + Math.sin(this.orbitAngle) * 0.55;
      desiredPos.set(
        state.x + Math.sin(ang) * dist,
        2.25 + Math.sin(this.orbitAngle * 0.7) * 0.35,
        state.z - Math.cos(ang) * dist
      );
      desiredLook.set(state.x - 1.5, 0.55, state.z);
      this.currentPos.lerp(desiredPos, Math.min(1, dt * 5.0));
      this.currentLook.lerp(desiredLook, Math.min(1, dt * 5.5));
      this.currentRoll += (0 - this.currentRoll) * Math.min(1, dt * 6);
      this.camera.position.copy(this.currentPos);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.currentLook);
      return;
    }

    // Smooth eased blend when switching camera modes
    this.transitionBlend = Math.min(1.0, this.transitionBlend + dt * 3.2);
    var transitioning = this.transitionBlend < 0.99;

    var mode = this.getMode();
    if (mode === 'CHASE') {
      var chaseDist = 7.2 + speedRatio * 1.45;
      var chaseHeight = 2.60 + speedRatio * 0.28;
      var latLead = state.steerAngle * -1.45;
      desiredPos.set(
        state.x - fwdX * chaseDist + rightX * latLead,
        chaseHeight,
        state.z - fwdZ * chaseDist + rightZ * latLead
      );
      desiredLook.set(
        state.x + fwdX * 9.0,
        0.92,
        state.z + fwdZ * 9.0
      );
      desiredRoll = THREE.MathUtils.clamp(-(state.steerAngle || 0) * speedRatio * 0.085, -0.055, 0.055);
      var followLerp = 1 - Math.exp(-dt * (transitioning ? 7.5 : 9.8));
      var lookLerp = 1 - Math.exp(-dt * (transitioning ? 9.0 : 14.5));
      this.currentPos.lerp(desiredPos, followLerp);
      this.currentLook.lerp(desiredLook, lookLerp);
    } else if (mode === 'TCAM') {
      desiredPos.set(state.x - fwdX * 0.52, 1.42 + state.chassisHeave, state.z - fwdZ * 0.52);
      desiredLook.set(state.x + fwdX * 26.0, 0.65, state.z + fwdZ * 26.0);
      desiredRoll = (state.chassisRoll || 0) * 0.45;
      if (transitioning) {
        var tLerp = 1 - Math.exp(-dt * 11.0);
        this.currentPos.lerp(desiredPos, tLerp);
        this.currentLook.lerp(desiredLook, tLerp);
      } else {
        this.currentPos.copy(desiredPos);
        this.currentLook.copy(desiredLook);
      }
    } else if (mode === 'COCKPIT') {
      desiredPos.set(state.x + fwdX * 0.04, 0.86 + state.chassisHeave, state.z + fwdZ * 0.04);
      desiredLook.set(state.x + fwdX * 28.0, 0.72 + state.chassisPitch * 8.0, state.z + fwdZ * 28.0);
      desiredRoll = (state.chassisRoll || 0) * 0.65;
      if (transitioning) {
        var cLerp = 1 - Math.exp(-dt * 11.0);
        this.currentPos.lerp(desiredPos, cLerp);
        this.currentLook.lerp(desiredLook, cLerp);
      } else {
        this.currentPos.copy(desiredPos);
        this.currentLook.copy(desiredLook);
      }
    } else {
      this.orbitAngle += dt * 0.35;
      desiredPos.set(
        state.x + Math.sin(this.orbitAngle) * 11.5,
        5.2,
        state.z + Math.cos(this.orbitAngle) * 11.5
      );
      desiredLook.set(state.x, 0.8, state.z);
      this.currentPos.lerp(desiredPos, 1 - Math.exp(-dt * 6.0));
      this.currentLook.lerp(desiredLook, 1 - Math.exp(-dt * 8.0));
    }

    this.currentRoll += (desiredRoll - this.currentRoll) * Math.min(1, dt * 8.5);
    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    // Apply subtle horizon banking in local roll plane
    var rSin = Math.sin(this.currentRoll);
    this.camera.up.set(rightX * rSin, Math.cos(this.currentRoll), rightZ * rSin).normalize();
    this.camera.lookAt(this.currentLook);
  };

  window.ApexCamera = ApexCamera;
})();
