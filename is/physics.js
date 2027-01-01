(function () {
  'use strict';

  var GEAR_TOP_SPEEDS = [0, 26, 39, 51, 63, 75, 86, 95, 106];

  function createPhysicsState(startX, startZ, startHeading) {
    return {
      x: startX,
      z: startZ,
      heading: startHeading,
      vx: 0,
      vz: 0,
      speedMs: 0,
      forwardSpeedMs: 0,
      lateralSpeedMs: 0,
      steerAngle: 0,
      throttle: 0,
      brake: 0,
      gear: 1,
      rpm: 4200,
      wheelSpinAngle: 0,
      chassisPitch: 0,
      chassisRoll: 0,
      chassisHeave: 0,
      surface: 'asphalt',
      sampleIndex: 0,
      trackT: 0,
      lateralOffset: 0,
      impactStrength: 0,
      kerbRumble: 0,
      tyreWear: 0.0,    // 0.0 (fresh) .. 1.0 (worn)
      damage: 0.0,      // 0.0 (mint)  .. 1.0 (heavily damaged)
      brakeHeat: 0.0    // 0.0 (cool)  .. 1.0 (glowing hot)
    };
  }

  function stepVehiclePhysics(state, input, circuit, dt, settings) {
    settings = settings || {};
    var steerSensitivity = typeof settings.steerSensitivity === 'number' ? settings.steerSensitivity : 1.0;
    var stabilityAssist = settings.stabilityAssist !== false;
    var wetness = Math.max(0, Math.min(1, typeof settings.wetness === 'number' ? settings.wetness : 0));

    var sinH = Math.sin(state.heading);
    var cosH = Math.cos(state.heading);
    var fwdX = -sinH;
    var fwdZ = -cosH;
    var rightX = cosH;
    var rightZ = -sinH;

    var vFwd = state.vx * fwdX + state.vz * fwdZ;
    var vLat = state.vx * rightX + state.vz * rightZ;

    var targetThrottle = input.throttle ? 1.0 : 0.0;
    var targetBrake = input.brake ? 1.0 : 0.0;
    state.throttle += (targetThrottle - state.throttle) * Math.min(1, dt * 11.0);
    state.brake += (targetBrake - state.brake) * Math.min(1, dt * 13.0);

    var rawSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    var absSpeed = Math.abs(vFwd);
    var maxSteer = THREE.MathUtils.lerp(0.56, 0.21, Math.min(1, absSpeed / 78)) * (0.72 + steerSensitivity * 0.42);
    var targetSteer = rawSteer * maxSteer;
    var steerRate = rawSteer !== 0 ? 7.2 : 10.5;
    state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, dt * steerRate);

    // Surface traction & rolling resistance + dynamic weather & tyre wear modifiers
    var grip = 1.0;
    var rollingDrag = 0.22;
    var kerbBump = 0;
    if (state.surface === 'kerb') {
      grip = 0.88;
      rollingDrag = 0.30;
      kerbBump = absSpeed > 4 ? Math.sin(performance.now() * 0.055) * 0.032 : 0;
    } else if (state.surface === 'runoff') {
      grip = 0.62;
      rollingDrag = 1.05;
    } else if (state.surface === 'grass') {
      grip = 0.45;
      rollingDrag = 1.85;
    }
    // Rain cuts tyre grip up to ~28% and adds mild hydroplaning drag
    grip *= (1.0 - wetness * 0.28);
    rollingDrag += wetness * 0.14;
    // Worn tyres lose up to ~16% grip
    grip *= (1.0 - (state.tyreWear || 0) * 0.16);
    state.kerbRumble = Math.abs(kerbBump);

    var downforceFactor = 1.0 + Math.min(1.35, (absSpeed * absSpeed) / 4200);
    // Heavy aero damage trims peak acceleration & downforce slightly
    var dmgPenalty = 1.0 - (state.damage || 0) * 0.12;

    var accelForce = 0;
    if (vFwd < -0.5 && state.throttle > 0.1) {
      accelForce = 30.0 * state.throttle;
    } else if (state.throttle > 0.01) {
      var gearBoost = state.gear <= 2 ? 1.18 : state.gear <= 4 ? 1.05 : 0.90;
      var powerTaper = Math.max(0.32, 1.0 - (absSpeed / 106) * 0.68);
      accelForce = 26.8 * state.throttle * gearBoost * powerTaper * grip * dmgPenalty;
    }

    if (state.brake > 0.01) {
      if (vFwd > 0.6) {
        accelForce -= 38.0 * state.brake * (0.78 + 0.22 * downforceFactor) * grip;
      } else if (vFwd > -9.0) {
        accelForce -= 8.0 * state.brake;
      }
    }

    var aeroDrag = (0.00195 + (state.damage || 0) * 0.00045) * vFwd * Math.abs(vFwd);
    var rollDrag = vFwd * rollingDrag;
    var netAccel = accelForce - aeroDrag - rollDrag;

    vFwd += netAccel * dt;
    if (state.throttle < 0.05 && state.brake < 0.05 && Math.abs(vFwd) < 0.18) {
      vFwd = 0;
    }
    vFwd = Math.max(-9.0, Math.min(94.5 * dmgPenalty, vFwd));

    // Subtle pull when heavily damaged (>55%)
    var damageDrift = (state.damage || 0) > 0.55 ? (state.damage - 0.55) * 0.018 : 0;

    var wheelbase = 3.18;
    var turnRate = 0;
    if (Math.abs(vFwd) > 0.3) {
      var rawTurn = (vFwd / wheelbase) * Math.tan(state.steerAngle + damageDrift);
      var maxLatAccel = 19.5 * grip * downforceFactor;
      var maxTurnRate = maxLatAccel / Math.max(6.0, Math.abs(vFwd));
      turnRate = Math.max(-maxTurnRate, Math.min(maxTurnRate, rawTurn));
      if (absSpeed > 6 && absSpeed < 38) {
        turnRate *= 1.12;
      }
      state.heading += turnRate * dt;
    }

    sinH = Math.sin(state.heading);
    cosH = Math.cos(state.heading);
    fwdX = -sinH;
    fwdZ = -cosH;
    rightX = cosH;
    rightZ = -sinH;

    var latDamping = (stabilityAssist ? 11.2 : 6.8) * grip * Math.min(1.5, downforceFactor);
    vLat *= Math.exp(-latDamping * dt);

    state.vx = fwdX * vFwd + rightX * vLat;
    state.vz = fwdZ * vFwd + rightZ * vLat;

    state.x += state.vx * dt;
    state.z += state.vz * dt;

    var trackInfo = circuit.sampleClosestPoint(state.x, state.z, state.sampleIndex);
    state.sampleIndex = trackInfo.index;
    state.trackT = trackInfo.t;
    state.lateralOffset = trackInfo.lateral;
    state.surface = trackInfo.surface;

    state.impactStrength = Math.max(0, state.impactStrength - dt * 4.5);

    if (trackInfo.absLateral > trackInfo.barrierLimit) {
      var sideSign = trackInfo.lateral >= 0 ? 1 : -1;
      var nx = trackInfo.sample.nx * sideSign;
      var nz = trackInfo.sample.nz * sideSign;

      var overshoot = trackInfo.absLateral - trackInfo.barrierLimit;
      state.x -= nx * overshoot;
      state.z -= nz * overshoot;

      var vn = state.vx * nx + state.vz * nz;
      if (vn > 0) {
        var impact = Math.min(1.0, vn / 22.0);
        state.impactStrength = Math.max(state.impactStrength, impact);
        // Accumulate chassis/wing damage on hard impacts
        if (impact > 0.14) {
          state.damage = Math.min(1.0, (state.damage || 0) + impact * 0.22);
        }
        state.vx -= nx * vn * 1.28;
        state.vz -= nz * vn * 1.28;
        state.vx *= 0.86;
        state.vz *= 0.86;
      }
    }

    // Update kinematics
    state.forwardSpeedMs = vFwd;
    state.lateralSpeedMs = vLat;
    state.speedMs = Math.hypot(state.vx, state.vz);
    state.wheelSpinAngle -= vFwd * dt * 2.85;

    // Gradual realistic tyre wear (distance + cornering slip + hard braking + off-track)
    if (absSpeed > 4) {
      var wearRate = absSpeed * 0.000018;
      if (Math.abs(vLat) > 2.0) wearRate += Math.abs(vLat) * 0.00018;
      if (state.brake > 0.6 && absSpeed > 18) wearRate += 0.0012;
      if (state.surface === 'runoff' || state.surface === 'grass') wearRate += 0.0022;
      // Wet road cools tyres slightly so thermal wear is a touch lower
      wearRate *= (1.0 - wetness * 0.15);
      state.tyreWear = Math.min(1.0, (state.tyreWear || 0) + wearRate * dt);
    }

    // Track brake rotor thermal glow smoothly
    var targetHeat = (state.brake > 0.25 && state.speedMs > 16)
      ? Math.min(1.0, (state.brake * state.speedMs) / 56)
      : 0.0;
    var heatRate = targetHeat > (state.brakeHeat || 0) ? 3.5 : 0.75;
    state.brakeHeat = (state.brakeHeat || 0) + (targetHeat - (state.brakeHeat || 0)) * Math.min(1, dt * heatRate);

    // 8-speed F1 gearbox & RPM simulation
    if (vFwd < -0.5) {
      state.gear = -1;
      state.rpm = 4600 + Math.min(1, Math.abs(vFwd) / 14) * 7200;
    } else if (vFwd < 0.35 && state.throttle < 0.1) {
      state.gear = 0;
      state.rpm = 4100 + Math.sin(performance.now() * 0.025) * 140;
    } else {
      var g = state.gear < 1 ? 1 : state.gear;
      while (g < 8 && vFwd > GEAR_TOP_SPEEDS[g] * 0.90) g++;
      while (g > 1 && vFwd < GEAR_TOP_SPEEDS[g - 1] * 0.72) g--;
      state.gear = g;
      var gearMin = g === 1 ? 0 : GEAR_TOP_SPEEDS[g - 1] * 0.62;
      var gearMax = GEAR_TOP_SPEEDS[g];
      var ratio = Math.max(0, Math.min(1, (vFwd - gearMin) / Math.max(1, gearMax - gearMin)));
      state.rpm = 4600 + ratio * 10200 + state.throttle * 260;
      if (state.rpm > 15000) state.rpm = 15000;
    }

    var targetPitch = THREE.MathUtils.clamp(-netAccel * 0.0014, -0.042, 0.036);
    var latG = vFwd * turnRate;
    var targetRoll = THREE.MathUtils.clamp(latG * 0.0022, -0.055, 0.055);
    state.chassisPitch += (targetPitch - state.chassisPitch) * Math.min(1, dt * 10);
    state.chassisRoll += (targetRoll - state.chassisRoll) * Math.min(1, dt * 10);
    state.chassisHeave = kerbBump;
  }

  function applyStateToCarMesh(car, state, extras) {
    extras = extras || {};
    var wetness = extras.wetness || 0;
    var headlightsOn = !!extras.headlightsOn;

    car.root.position.set(state.x, 0, state.z);
    car.root.rotation.y = state.heading;

    // Slight chassis skew only at significant damage for visible knock-effect
    var dmgSkew = (state.damage || 0) > 0.35 ? (state.damage - 0.35) * 0.035 : 0;
    car.bodyGroup.rotation.x = state.chassisPitch;
    car.bodyGroup.rotation.z = state.chassisRoll + dmgSkew;
    car.bodyGroup.position.y = state.chassisHeave;

    if (car.helmetGroup) {
      car.helmetGroup.rotation.z = state.chassisRoll * 1.4;
      car.helmetGroup.rotation.y = state.steerAngle * 0.45;
    }

    if (car.steeringWheel) {
      car.steeringWheel.rotation.z = state.steerAngle * 1.85;
    }

    car.wheelSteerPivots[0].rotation.y = state.steerAngle;
    car.wheelSteerPivots[1].rotation.y = state.steerAngle;

    for (var i = 0; i < 4; i++) {
      car.wheelSpinGroups[i].rotation.x = state.wheelSpinAngle;
      var jounce = state.kerbRumble * (i % 2 === 0 ? 1 : -1) * 0.55;
      var baseR = (car.wheelBaseY && typeof car.wheelBaseY[i] === 'number')
        ? car.wheelBaseY[i]
        : (i < 2 ? 0.345 : 0.365);
      car.wheelHubGroups[i].position.y = baseR + jounce;
    }

    // Rear brake light + wet-race rain-light pulse
    if (car.brakeLightMat) {
      if (state.brake > 0.15) {
        car.brakeLightMat.emissiveIntensity = 2.9;
      } else if (wetness > 0.35) {
        var blink = Math.sin(performance.now() * 0.018) > 0 ? 2.2 : 0.55;
        car.brakeLightMat.emissiveIntensity = blink;
      } else if (headlightsOn) {
        car.brakeLightMat.emissiveIntensity = 1.25;
      } else {
        car.brakeLightMat.emissiveIntensity = 0.45;
      }
    }

    // Carbon-ceramic brake rotor glow driven by thermal brakeHeat
    if (car.brakeDiscMat) {
      car.brakeDiscMat.emissiveIntensity = (state.brakeHeat || 0) * 2.4;
    }

    // Optional headlights rig (attached cleanly to root so RB22 & procedural cars both work)
    if (car.headlightRig) {
      car.headlightRig.visible = headlightsOn;
    }

    // Subtle visual tyre wear scuff on procedural cars (leaves RB22 materials untouched)
    if (car.tireTreadMat && !car.isGlb) {
      var wear = state.tyreWear || 0;
      var shade = 1.0 - wear * 0.28;
      car.tireTreadMat.color.setRGB(shade, shade * (1.0 - wear * 0.05), shade * (1.0 - wear * 0.08));
      car.tireTreadMat.roughness = Math.max(0.68, 0.88 - wear * 0.18);
    }
  }

  window.ApexPhysics = {
    createPhysicsState: createPhysicsState,
    stepVehiclePhysics: stepVehiclePhysics,
    applyStateToCarMesh: applyStateToCarMesh
  };
})();
