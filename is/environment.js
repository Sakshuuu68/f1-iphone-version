(function () {
  'use strict';

  var LIGHTING_PRESETS = {
    day: {
      sunDir: [0.58, 0.62, 0.42],
      zenith: 0x164a8a,
      mid: 0x4c89c4,
      horizon: 0xadc8df,
      ground: 0x2c4b27,
      sunColor: 0xffe7c2,
      sunIntensity: 1.48,
      hemiSky: 0x8ec0f0,
      hemiGround: 0x2a4526,
      hemiIntensity: 0.44,
      ambientColor: 0xd4e2f2,
      ambientIntensity: 0.22,
      fogColor: 0x9abbd6,
      fogDensity: 0.00074,
      exposure: 0.96,
      floodlightGlow: 0.35,
      headlightsOn: false
    },
    evening: {
      sunDir: [-0.62, 0.28, 0.56],
      zenith: 0x182b5c,
      mid: 0x415688,
      horizon: 0xa091b0,
      ground: 0x1d261c,
      sunColor: 0xffc899,
      sunIntensity: 1.05,
      hemiSky: 0x627ab0,
      hemiGround: 0x1c261c,
      hemiIntensity: 0.34,
      ambientColor: 0x7b90b8,
      ambientIntensity: 0.19,
      fogColor: 0x5c6480,
      fogDensity: 0.00105,
      exposure: 0.92,
      floodlightGlow: 2.2,
      headlightsOn: true
    },
    sunset: {
      sunDir: [-0.78, 0.14, 0.44],
      zenith: 0x212954,
      mid: 0x8c4f66,
      horizon: 0xf29f66,
      ground: 0x241d19,
      sunColor: 0xff9d52,
      sunIntensity: 1.28,
      hemiSky: 0xd48d7a,
      hemiGround: 0x2a241b,
      hemiIntensity: 0.38,
      ambientColor: 0xb88d7c,
      ambientIntensity: 0.18,
      fogColor: 0xc2866b,
      fogDensity: 0.00095,
      exposure: 0.94,
      floodlightGlow: 2.4,
      headlightsOn: true
    }
  };

  var WEATHER_PRESETS = {
    sunny: {
      cloudOpacity: 0.62,
      cloudDarkness: 0.0,
      cloudDensityBias: 0.0,
      cloudSpeed: 0.011,
      sunScale: 1.0,
      fogScale: 1.0,
      wetnessTarget: 0.0,
      skyDesat: 0.0,
      rainOpacity: 0.0
    },
    cloudy: {
      cloudOpacity: 0.98,
      cloudDarkness: 0.38,
      cloudDensityBias: 0.16,
      cloudSpeed: 0.019,
      sunScale: 0.60,
      fogScale: 1.48,
      wetnessTarget: 0.08,
      skyDesat: 0.48,
      rainOpacity: 0.0
    },
    rain: {
      cloudOpacity: 1.0,
      cloudDarkness: 0.62,
      cloudDensityBias: 0.25,
      cloudSpeed: 0.032,
      sunScale: 0.38,
      fogScale: 2.15,
      wetnessTarget: 1.0,
      skyDesat: 0.72,
      rainOpacity: 0.56
    }
  };

  function createAtmosphereSkyDome(sunDir) {
    var radius = 860;
    var geo = new THREE.SphereGeometry(radius, 36, 24);
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: sunDir.clone().normalize() },
        uZenithColor: { value: new THREE.Color(0x164a8a) },
        uMidColor: { value: new THREE.Color(0x4c89c4) },
        uHorizonColor: { value: new THREE.Color(0xadc8df) },
        uGroundColor: { value: new THREE.Color(0x2c4b27) },
        uSunColor: { value: new THREE.Color(0xffe1b0) },
        uSunStrength: { value: 1.0 }
      },
      vertexShader: [
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldDir = normalize(position);',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uSunDir;',
        'uniform vec3 uZenithColor;',
        'uniform vec3 uMidColor;',
        'uniform vec3 uHorizonColor;',
        'uniform vec3 uGroundColor;',
        'uniform vec3 uSunColor;',
        'uniform float uSunStrength;',
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vec3 dir = normalize(vWorldDir);',
        '  float y = dir.y;',
        '  vec3 col;',
        '  if (y >= 0.0) {',
        '    float hBand = pow(1.0 - clamp(y, 0.0, 1.0), 2.8);',
        '    vec3 upper = mix(uMidColor, uZenithColor, smoothstep(0.16, 0.85, y));',
        '    col = mix(upper, uHorizonColor, hBand * 0.92);',
        '    float sunCos = max(dot(dir, normalize(uSunDir)), 0.0);',
        '    float mieWide = pow(sunCos, 6.0) * 0.24 * (0.45 + 0.55 * hBand);',
        '    float mieHalo = pow(sunCos, 96.0) * 0.44;',
        '    float sunDisc = smoothstep(0.9990, 0.99965, sunCos) * 1.25;',
        '    col += uSunColor * (mieWide + mieHalo + sunDisc) * uSunStrength;',
        '  } else {',
        '    col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.18, y));',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n'),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });

    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'atmosphere_sky_dome';
    mesh.renderOrder = -10;
    return mesh;
  }

  function createVolumetricCloudDome(sunDir) {
    var radius = 780;
    var geo = new THREE.SphereGeometry(radius, 36, 20);
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0.0 },
        uSunDir: { value: sunDir.clone().normalize() },
        uOpacity: { value: 0.62 },
        uDensityBias: { value: 0.0 },
        uDarkness: { value: 0.0 },
        uSunTint: { value: new THREE.Color(0xffe1b0) }
      },
      vertexShader: [
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform vec3 uSunDir;',
        'uniform float uOpacity;',
        'uniform float uDensityBias;',
        'uniform float uDarkness;',
        'uniform vec3 uSunTint;',
        'varying vec3 vDir;',
        'float hash(vec2 p) {',
        '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
        '}',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p);',
        '  vec2 f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(',
        '    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),',
        '    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),',
        '    u.y',
        '  );',
        '}',
        'float fbm(vec2 p) {',
        '  float v = 0.0;',
        '  float a = 0.52;',
        '  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);',
        '  for (int i = 0; i < 4; i++) {',
        '    v += a * noise(p);',
        '    p = rot * p * 2.04;',
        '    a *= 0.5;',
        '  }',
        '  return v;',
        '}',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  if (d.y <= 0.02) discard;',
        '  vec2 uv = d.xz / (d.y + 0.19);',
        '  vec2 drift = vec2(uTime, uTime * 0.36);',
        '  float n1 = fbm(uv * 1.15 + drift);',
        '  float n2 = fbm(uv * 2.45 - drift * 0.7 + vec2(4.3, 1.7));',
        '  float density = smoothstep(0.49 - uDensityBias, 0.78 - uDensityBias * 0.55, n1 * 0.78 + n2 * 0.28);',
        '  float horizonFade = smoothstep(0.03, 0.22, d.y);',
        '  float alpha = density * horizonFade * uOpacity * 0.86;',
        '  if (alpha < 0.01) discard;',
        '  vec2 sunStep = normalize(uSunDir.xz + vec2(0.001)) * 0.14;',
        '  float nSun = fbm((uv + sunStep) * 1.15 + drift);',
        '  float lit = clamp(0.55 + (n1 - nSun) * 2.1, 0.0, 1.0);',
        '  float sunDot = max(dot(d, normalize(uSunDir)), 0.0);',
        '  vec3 shadowCol = mix(vec3(0.48, 0.56, 0.68), vec3(0.20, 0.24, 0.30), uDarkness);',
        '  vec3 brightCol = mix(vec3(0.86, 0.89, 0.93), vec3(0.42, 0.46, 0.53), uDarkness) + uSunTint * 0.22 * pow(sunDot, 4.0) * (1.0 - uDarkness * 0.75);',
        '  vec3 col = mix(shadowCol, brightCol, lit);',
        '  gl_FragColor = vec4(col, alpha);',
        '}'
      ].join('\n'),
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false
    });

    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'volumetric_cloud_dome';
    mesh.renderOrder = -9;
    return mesh;
  }

  function createRainSystem(scene, dropCount) {
    dropCount = dropCount || 650;
    var positions = new Float32Array(dropCount * 2 * 3);
    var offsets = new Float32Array(dropCount * 3);
    var speeds = new Float32Array(dropCount);
    var spanX = 56;
    var spanZ = 56;
    var height = 28;

    for (var i = 0; i < dropCount; i++) {
      offsets[i * 3] = (Math.random() - 0.5) * spanX;
      offsets[i * 3 + 1] = Math.random() * height;
      offsets[i * 3 + 2] = (Math.random() - 0.5) * spanZ;
      speeds[i] = 24 + Math.random() * 14;
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    var mat = new THREE.LineBasicMaterial({
      color: 0xcbe0f5,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });

    var lines = new THREE.LineSegments(geo, mat);
    lines.name = 'dynamic_rain_streaks';
    lines.frustumCulled = false;
    lines.visible = false;
    lines.renderOrder = 8;
    scene.add(lines);

    return {
      lines: lines,
      update: function (dt, focusX, focusZ, opacity) {
        if (opacity <= 0.01) {
          lines.visible = false;
          return;
        }
        lines.visible = true;
        mat.opacity = opacity;
        var arr = geo.attributes.position.array;
        for (var i = 0; i < dropCount; i++) {
          var oy = offsets[i * 3 + 1] - speeds[i] * dt;
          if (oy < 0) oy += height;
          offsets[i * 3 + 1] = oy;

          var wx = focusX + offsets[i * 3];
          var wz = focusZ + offsets[i * 3 + 2];
          var bi = i * 6;
          arr[bi] = wx;
          arr[bi + 1] = oy + 1.15;
          arr[bi + 2] = wz;
          arr[bi + 3] = wx - 0.14;
          arr[bi + 4] = oy;
          arr[bi + 5] = wz - 0.06;
        }
        geo.attributes.position.needsUpdate = true;
      }
    };
  }

  function createMountainRange() {
    var segs = 128;
    var rings = 10;
    var centerX = 115;
    var centerZ = 10;
    var innerR = 420;
    var outerR = 790;

    function ridgeNoise(x, z) {
      var v = 0;
      v += Math.sin(x * 0.011 + 0.7) * Math.cos(z * 0.010 + 0.2) * 0.52;
      v += Math.sin(x * 0.023 - z * 0.019 + 1.4) * 0.28;
      v += Math.abs(Math.sin(x * 0.041 + z * 0.033 + 2.1)) * 0.22;
      v += Math.sin(x * 0.072 - z * 0.061) * 0.10;
      return v;
    }

    var verts = [];
    var colors = [];
    var indices = [];
    var pineCol = new THREE.Color(0x284729);
    var rockCol = new THREE.Color(0x525c68);
    var ridgeCol = new THREE.Color(0x707b88);
    var snowCol = new THREE.Color(0xbcc6d2);
    var tmp = new THREE.Color();

    for (var r = 0; r <= rings; r++) {
      var rf = r / rings;
      var profile = Math.sin(rf * Math.PI);
      var ridgeProfile = Math.pow(profile, 0.82);

      for (var s = 0; s <= segs; s++) {
        var ang = (s / segs) * Math.PI * 2;
        var rad = innerR + (outerR - innerR) * rf;
        var wx = centerX + Math.cos(ang) * rad;
        var wz = centerZ + Math.sin(ang) * rad;

        var n = ridgeNoise(wx, wz);
        var macro = 0.65 + 0.45 * Math.sin(ang * 5.0 + 0.9) + 0.25 * Math.cos(ang * 9.0 - 0.5);
        var peakH = Math.max(0, (n * 0.5 + 0.62) * 112 * macro * ridgeProfile) - 4.0;

        verts.push(wx, peakH, wz);

        var hNorm = Math.max(0, Math.min(1, peakH / 98));
        if (hNorm < 0.34) {
          tmp.copy(pineCol).lerp(rockCol, hNorm / 0.34);
        } else if (hNorm < 0.72) {
          tmp.copy(rockCol).lerp(ridgeCol, (hNorm - 0.34) / 0.38);
        } else {
          tmp.copy(ridgeCol).lerp(snowCol, (hNorm - 0.72) / 0.28);
        }
        colors.push(tmp.r, tmp.g, tmp.b);
      }
    }

    for (var r2 = 0; r2 < rings; r2++) {
      for (var s2 = 0; s2 < segs; s2++) {
        var a = r2 * (segs + 1) + s2;
        var b = a + 1;
        var c = (r2 + 1) * (segs + 1) + s2;
        var d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.FrontSide
    });

    var mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'distant_mountain_range';
    mesh.receiveShadow = false;
    return mesh;
  }

  function buildProceduralEnvironmentMap(renderer, sunDir, preset) {
    if (!renderer || typeof THREE.PMREMGenerator !== 'function') return null;
    try {
      var pmrem = new THREE.PMREMGenerator(renderer);
      if (pmrem.compileEquirectangularShader) pmrem.compileEquirectangularShader();

      var envScene = new THREE.Scene();
      var zenith = new THREE.Color(preset ? preset.zenith : 0x164a8a);
      var horizon = new THREE.Color(preset ? preset.horizon : 0xbcd3e6);
      var ground = new THREE.Color(preset ? preset.ground : 0x283424);
      var sunTint = new THREE.Color(preset ? preset.sunColor : 0xffe4bc);
      envScene.background = horizon.clone();

      var skyGeo = new THREE.SphereGeometry(20, 16, 12);
      var pos = skyGeo.attributes.position;
      var colArr = new Float32Array(pos.count * 3);
      var tmp = new THREE.Color();
      for (var i = 0; i < pos.count; i++) {
        var ny = pos.getY(i) / 20;
        if (ny >= 0) {
          tmp.copy(horizon).lerp(zenith, Math.pow(ny, 0.72));
        } else {
          tmp.copy(horizon).lerp(ground, Math.min(1, -ny * 5.0));
        }
        colArr[i * 3] = tmp.r;
        colArr[i * 3 + 1] = tmp.g;
        colArr[i * 3 + 2] = tmp.b;
      }
      skyGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      envScene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide
      })));

      var sd = sunDir.clone().normalize();
      var sunCard = new THREE.Mesh(
        new THREE.CircleGeometry(3.2, 16),
        new THREE.MeshBasicMaterial({ color: sunTint })
      );
      sunCard.position.copy(sd).multiplyScalar(14);
      sunCard.lookAt(0, 0, 0);
      envScene.add(sunCard);

      var stripMat = new THREE.MeshBasicMaterial({ color: horizon.clone().lerp(new THREE.Color(0xffffff), 0.35) });
      [
        { p: [-10, 6, 4], s: [8, 2.2] },
        { p: [10, 5, -6], s: [7, 1.8] }
      ].forEach(function (cfg) {
        var strip = new THREE.Mesh(new THREE.PlaneGeometry(cfg.s[0], cfg.s[1]), stripMat);
        strip.position.set(cfg.p[0], cfg.p[1], cfg.p[2]);
        strip.lookAt(0, 0, 0);
        envScene.add(strip);
      });

      var rt = pmrem.fromScene(envScene, 0.04);
      pmrem.dispose();
      return rt;
    } catch (_) {
      return null;
    }
  }

  function createAtmosphere(scene, renderer, options) {
    options = options || {};
    var isSoftwareGl = !!options.isSoftwareGl;
    var sunDir = (options.sunDir ? options.sunDir.clone() : new THREE.Vector3(0.58, 0.62, 0.42)).normalize();

    var skyDome = null;
    var cloudDome = null;
    var mountains = null;
    var envRT = null;
    var rain = createRainSystem(scene, isSoftwareGl ? 180 : 680);

    var currentTimeKey = 'day';
    var currentWeatherKey = 'sunny';
    var currentCloudTime = 0;
    var wetness = 0;
    var wetnessTarget = 0;
    var cloudSpeed = 0.011;
    var rainOpacityTarget = 0;
    var currentRainOpacity = 0;
    var reflectionsEnabled = true;

    if (!isSoftwareGl) {
      try {
        skyDome = createAtmosphereSkyDome(sunDir);
        scene.add(skyDome);
      } catch (_) {}
      try {
        cloudDome = createVolumetricCloudDome(sunDir);
        scene.add(cloudDome);
      } catch (_) {}
      envRT = buildProceduralEnvironmentMap(renderer, sunDir, LIGHTING_PRESETS.day);
      if (envRT && envRT.texture) {
        scene.environment = envRT.texture;
      }
    }

    if (!skyDome && window.ApexCircuit && window.ApexCircuit.createSkyDome) {
      skyDome = window.ApexCircuit.createSkyDome();
      scene.add(skyDome);
    }

    try {
      mountains = createMountainRange();
      scene.add(mountains);
    } catch (_) {}

    function setReflectionsEnabled(enabled) {
      reflectionsEnabled = !!enabled;
      if (envRT && envRT.texture) {
        scene.environment = reflectionsEnabled && !isSoftwareGl ? envRT.texture : null;
      }
    }

    function setCloudsEnabled(enabled) {
      if (cloudDome) {
        cloudDome.visible = !!enabled && !isSoftwareGl;
      }
    }

    function desaturateColor(colHex, amount) {
      var c = new THREE.Color(colHex);
      var luma = c.r * 0.299 + c.g * 0.587 + c.b * 0.114;
      var grey = new THREE.Color(luma * 0.88, luma * 0.90, luma * 0.96);
      return c.lerp(grey, amount);
    }

    function applyConditions(weatherKey, timeKey, quality, lights, refreshEnv) {
      weatherKey = WEATHER_PRESETS[weatherKey] ? weatherKey : 'sunny';
      timeKey = LIGHTING_PRESETS[timeKey] ? timeKey : 'day';
      var weatherChanged = weatherKey !== currentWeatherKey;
      var timeChanged = timeKey !== currentTimeKey;
      currentWeatherKey = weatherKey;
      currentTimeKey = timeKey;

      var lp = LIGHTING_PRESETS[timeKey];
      var wp = WEATHER_PRESETS[weatherKey];

      sunDir.set(lp.sunDir[0], lp.sunDir[1], lp.sunDir[2]).normalize();
      wetnessTarget = wp.wetnessTarget;
      rainOpacityTarget = wp.rainOpacity;
      cloudSpeed = wp.cloudSpeed;

      var zCol = desaturateColor(lp.zenith, wp.skyDesat);
      var mCol = desaturateColor(lp.mid, wp.skyDesat);
      var hCol = desaturateColor(lp.horizon, wp.skyDesat);
      var gCol = desaturateColor(lp.ground, wp.skyDesat * 0.6);
      var sCol = desaturateColor(lp.sunColor, wp.skyDesat * 0.55);

      if (scene.background && scene.background.isColor) {
        scene.background.copy(hCol);
      }
      if (skyDome && skyDome.material && skyDome.material.uniforms) {
        var u = skyDome.material.uniforms;
        u.uSunDir.value.copy(sunDir);
        u.uZenithColor.value.copy(zCol);
        u.uMidColor.value.copy(mCol);
        u.uHorizonColor.value.copy(hCol);
        u.uGroundColor.value.copy(gCol);
        u.uSunColor.value.copy(sCol);
        u.uSunStrength.value = wp.sunScale;
      }
      if (cloudDome && cloudDome.material && cloudDome.material.uniforms) {
        var cu = cloudDome.material.uniforms;
        cu.uSunDir.value.copy(sunDir);
        cu.uOpacity.value = wp.cloudOpacity;
        cu.uDensityBias.value = wp.cloudDensityBias;
        cu.uDarkness.value = wp.cloudDarkness;
        cu.uSunTint.value.copy(sCol);
      }

      if (scene.fog) {
        scene.fog.color.copy(desaturateColor(lp.fogColor, wp.skyDesat * 0.5));
        var baseFog = quality === 'ultra' ? 0.00062 : quality === 'high' ? 0.00074 : 0.00095;
        scene.fog.density = Math.max(baseFog, lp.fogDensity) * wp.fogScale;
      }

      if (lights) {
        if (lights.ambientLight) {
          lights.ambientLight.color.setHex(lp.ambientColor);
          lights.ambientLight.intensity = lp.ambientIntensity * (weatherKey === 'rain' ? 1.18 : 1.0);
        }
        if (lights.hemiLight) {
          lights.hemiLight.color.copy(desaturateColor(lp.hemiSky, wp.skyDesat * 0.6));
          lights.hemiLight.groundColor.setHex(lp.hemiGround);
          lights.hemiLight.intensity = lp.hemiIntensity * (weatherKey === 'rain' ? 0.90 : 1.0);
        }
        if (lights.sunLight) {
          lights.sunLight.color.copy(sCol);
          lights.sunLight.intensity = lp.sunIntensity * wp.sunScale;
        }
      }

      // Regenerate PMREM reflection probe when time-of-day changes
      if (!isSoftwareGl && (refreshEnv || timeChanged || weatherChanged)) {
        try {
          var nextRt = buildProceduralEnvironmentMap(renderer, sunDir, {
            zenith: zCol.getHex(),
            horizon: hCol.getHex(),
            ground: gCol.getHex(),
            sunColor: sCol.getHex()
          });
          if (nextRt && nextRt.texture) {
            if (envRT) envRT.dispose();
            envRT = nextRt;
            if (reflectionsEnabled) scene.environment = envRT.texture;
          }
        } catch (_) {}
      }

      return {
        sunDir: sunDir,
        exposure: lp.exposure * (weatherKey === 'rain' ? 0.94 : 1.0),
        floodlightGlow: weatherKey === 'rain' ? Math.max(lp.floodlightGlow, 1.95) : lp.floodlightGlow,
        headlightsOn: lp.headlightsOn || weatherKey === 'rain'
      };
    }

    function update(dt, elapsedSec, focusX, focusZ) {
      currentCloudTime += dt * cloudSpeed;
      if (cloudDome && cloudDome.visible && cloudDome.material && cloudDome.material.uniforms) {
        cloudDome.material.uniforms.uTime.value = currentCloudTime;
      }
      // Smooth wetness & rain streak transitions
      wetness += (wetnessTarget - wetness) * Math.min(1, dt * 1.4);
      currentRainOpacity += (rainOpacityTarget - currentRainOpacity) * Math.min(1, dt * 2.2);
      if (rain) {
        rain.update(dt, focusX || 0, focusZ || 0, currentRainOpacity);
      }
    }

    function getWetness() { return wetness; }
    function getWeather() { return currentWeatherKey; }
    function getTimeOfDay() { return currentTimeKey; }

    return {
      skyDome: skyDome,
      cloudDome: cloudDome,
      mountains: mountains,
      envMap: envRT ? envRT.texture : null,
      sunDir: sunDir,
      setReflectionsEnabled: setReflectionsEnabled,
      setCloudsEnabled: setCloudsEnabled,
      applyConditions: applyConditions,
      getWetness: getWetness,
      getWeather: getWeather,
      getTimeOfDay: getTimeOfDay,
      update: update
    };
  }

  window.ApexEnvironment = {
    createAtmosphere: createAtmosphere,
    createMountainRange: createMountainRange,
    LIGHTING_PRESETS: LIGHTING_PRESETS,
    WEATHER_PRESETS: WEATHER_PRESETS
  };
})();
