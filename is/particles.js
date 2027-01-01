(function () {
  'use strict';

  function createParticleSystem(scene, maxCount) {
    maxCount = maxCount || 520;
    var positions = new Float32Array(maxCount * 3);
    var colors = new Float32Array(maxCount * 3);
    var sizes = new Float32Array(maxCount);
    var alphas = new Float32Array(maxCount);

    var vels = new Float32Array(maxCount * 3);
    var lives = new Float32Array(maxCount);
    var maxLives = new Float32Array(maxCount);
    var grows = new Float32Array(maxCount);
    var gravs = new Float32Array(maxCount);
    var cursor = 0;

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uScale: { value: 320.0 }
      },
      vertexShader: [
        'attribute vec3 aColor;',
        'attribute float aSize;',
        'attribute float aAlpha;',
        'uniform float uScale;',
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        '  vColor = aColor;',
        '  vAlpha = aAlpha;',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_PointSize = aAlpha > 0.005 ? clamp(aSize * uScale / max(1.0, -mv.z), 1.0, 64.0) : 0.0;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vColor;',
        'varying float vAlpha;',
        'void main() {',
        '  if (vAlpha <= 0.005) discard;',
        '  vec2 uv = gl_PointCoord - vec2(0.5);',
        '  float d = dot(uv, uv) * 4.0;',
        '  if (d > 1.0) discard;',
        '  float soft = pow(1.0 - d, 1.65);',
        '  gl_FragColor = vec4(vColor, vAlpha * soft);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending
    });

    var points = new THREE.Points(geo, mat);
    points.name = 'fx_particles';
    points.frustumCulled = false;
    points.renderOrder = 6;
    scene.add(points);

    var enabled = true;

    function spawn(x, y, z, vx, vy, vz, r, g, b, size, life, grow, grav, alpha) {
      if (!enabled) return;
      var i = cursor;
      cursor = (cursor + 1) % maxCount;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      vels[i * 3] = vx;
      vels[i * 3 + 1] = vy;
      vels[i * 3 + 2] = vz;
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
      sizes[i] = size;
      lives[i] = life;
      maxLives[i] = life;
      grows[i] = grow || 0;
      gravs[i] = grav || 0;
      alphas[i] = alpha || 0.7;
    }

    function emitFromCar(carState, dt, prevGear, wetness) {
      if (!enabled) return;
      wetness = Math.max(0, Math.min(1, wetness || 0));
      var sinH = Math.sin(carState.heading);
      var cosH = Math.cos(carState.heading);
      var fwdX = -sinH;
      var fwdZ = -cosH;
      var rightX = cosH;
      var rightZ = -sinH;

      var speed = carState.speedMs || 0;
      var slip = Math.abs(carState.lateralSpeedMs || 0);
      var brakingHard = (carState.brake || 0) > 0.65 && speed > 18;

      // 1. Tyre smoke / gravel / grass plumes under hard braking or slip
      if (speed > 10 && (brakingHard || slip > 2.2 || carState.surface === 'runoff' || carState.surface === 'grass')) {
        var count = (carState.surface === 'runoff' || carState.surface === 'grass') ? 3 : 2;
        for (var c = 0; c < count; c++) {
          var side = (c % 2 === 0 ? -1 : 1) * 0.92;
          var rearZ = brakingHard ? -1.4 : 1.55;
          var px = carState.x + rightX * side - fwdX * rearZ;
          var pz = carState.z + rightZ * side - fwdZ * rearZ;
          if (carState.surface === 'runoff') {
            spawn(
              px + (Math.random() - 0.5) * 0.4, 0.25, pz + (Math.random() - 0.5) * 0.4,
              (Math.random() - 0.5) * 3.5, 1.4 + Math.random() * 2.2, (Math.random() - 0.5) * 3.5,
              0.72, 0.63, 0.48, 0.65 + Math.random() * 0.5, 0.55 + Math.random() * 0.35, 1.8, -1.2, 0.58
            );
          } else if (carState.surface === 'grass') {
            spawn(
              px + (Math.random() - 0.5) * 0.4, 0.22, pz + (Math.random() - 0.5) * 0.4,
              (Math.random() - 0.5) * 2.8, 1.1 + Math.random() * 1.8, (Math.random() - 0.5) * 2.8,
              0.38, 0.46, 0.26, 0.58 + Math.random() * 0.45, 0.52 + Math.random() * 0.3, 1.6, -1.1, 0.48
            );
          } else {
            spawn(
              px + (Math.random() - 0.5) * 0.25, 0.18, pz + (Math.random() - 0.5) * 0.25,
              (Math.random() - 0.5) * 1.6, 0.8 + Math.random() * 1.1, (Math.random() - 0.5) * 1.6,
              0.84, 0.86, 0.90, 0.55 + Math.random() * 0.55, 0.65 + Math.random() * 0.35, 2.2, 0.35, 0.34
            );
          }
        }
      }

      // 2. Wet roostertail water spray when driving fast on wet asphalt
      if (wetness > 0.25 && speed > 14 && carState.surface === 'asphalt') {
        var sprayCount = wetness > 0.65 ? 3 : 1;
        for (var ws = 0; ws < sprayCount; ws++) {
          var wSide = (ws % 2 === 0 ? -1 : 1) * 0.88;
          var wx = carState.x + rightX * wSide - fwdX * 1.9;
          var wz = carState.z + rightZ * wSide - fwdZ * 1.9;
          spawn(
            wx + (Math.random() - 0.5) * 0.35, 0.22 + Math.random() * 0.15, wz + (Math.random() - 0.5) * 0.35,
            -fwdX * (2 + Math.random() * 4) + (Math.random() - 0.5) * 1.4,
            1.1 + Math.random() * (speed * 0.045),
            -fwdZ * (2 + Math.random() * 4) + (Math.random() - 0.5) * 1.4,
            0.78, 0.85, 0.94, 0.68 + Math.random() * 0.6, 0.42 + Math.random() * 0.24, 2.6, -1.6, 0.26 * wetness
          );
        }
      }

      // 3. Exhaust pop / flame burst on gear shift
      if (typeof prevGear === 'number' && carState.gear !== prevGear && carState.gear >= 2 && ((carState.throttle || 0) > 0.3 || carState.gear < prevGear)) {
        var ex = carState.x - fwdX * 2.22;
        var ez = carState.z - fwdZ * 2.22;
        var flames = carState.gear > prevGear ? 5 : 3;
        for (var f = 0; f < flames; f++) {
          spawn(
            ex + (Math.random() - 0.5) * 0.12, 0.38 + (Math.random() - 0.5) * 0.08, ez + (Math.random() - 0.5) * 0.12,
            -fwdX * (8 + Math.random() * 6) + (Math.random() - 0.5) * 1.2,
            (Math.random() - 0.3) * 0.8,
            -fwdZ * (8 + Math.random() * 6) + (Math.random() - 0.5) * 1.2,
            1.0, 0.48 + Math.random() * 0.35, 0.10, 0.42 + Math.random() * 0.22, 0.14 + Math.random() * 0.08, 0.8, 0.0, 0.92
          );
        }
      }

      // 4. Engine smoke plume when vehicle damage is heavy (> 50%)
      if ((carState.damage || 0) > 0.50 && Math.random() < (carState.damage - 0.35)) {
        var dx = carState.x - fwdX * 1.65;
        var dz = carState.z - fwdZ * 1.65;
        var dark = Math.max(0.18, 0.45 - (carState.damage - 0.5) * 0.5);
        spawn(
          dx + (Math.random() - 0.5) * 0.3, 0.56, dz + (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 1.2, 1.3 + Math.random() * 1.1, (Math.random() - 0.5) * 1.2,
          dark, dark * 0.98, dark * 0.95, 0.46 + Math.random() * 0.4, 0.72 + Math.random() * 0.3, 2.0, 0.5, 0.36
        );
      }

      // 5. Titanium skid-block & barrier sparks
      var sparkTrigger = (carState.impactStrength || 0) > 0.16 || ((carState.kerbRumble || 0) > 0.018 && speed > 44);
      if (sparkTrigger) {
        var sCount = (carState.impactStrength || 0) > 0.16 ? 8 : 3;
        for (var sp = 0; sp < sCount; sp++) {
          var sx = carState.x - fwdX * 1.65 + (Math.random() - 0.5) * 0.9;
          var sz = carState.z - fwdZ * 1.65 + (Math.random() - 0.5) * 0.9;
          spawn(
            sx, 0.14, sz,
            -fwdX * (6 + Math.random() * 8) + (Math.random() - 0.5) * 7,
            1.6 + Math.random() * 3.8,
            -fwdZ * (6 + Math.random() * 8) + (Math.random() - 0.5) * 7,
            1.0, 0.72 + Math.random() * 0.25, 0.18, 0.22 + Math.random() * 0.16, 0.24 + Math.random() * 0.16, -0.35, -9.2, 0.95
          );
        }
      }
    }

    function update(dt) {
      for (var i = 0; i < maxCount; i++) {
        if (lives[i] <= 0) {
          alphas[i] = 0;
          continue;
        }
        lives[i] -= dt;
        if (lives[i] <= 0) {
          alphas[i] = 0;
          continue;
        }
        var t = lives[i] / maxLives[i];
        vels[i * 3 + 1] += gravs[i] * dt;
        positions[i * 3] += vels[i * 3] * dt;
        positions[i * 3 + 1] = Math.max(0.05, positions[i * 3 + 1] + vels[i * 3 + 1] * dt);
        positions[i * 3 + 2] += vels[i * 3 + 2] * dt;
        sizes[i] = Math.max(0.05, sizes[i] + grows[i] * dt);
        alphas[i] = Math.min(1, t * 1.15) * (alphas[i] > 0.7 ? 0.95 : 0.65);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aColor.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
    }

    return {
      points: points,
      setEnabled: function (val) {
        enabled = !!val;
        points.visible = enabled;
      },
      emitFromCar: emitFromCar,
      update: update
    };
  }

  window.ApexParticles = {
    createParticleSystem: createParticleSystem
  };
})();
