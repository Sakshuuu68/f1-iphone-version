(function () {
  'use strict';

  var canvas = document.getElementById('game-canvas');

  function reportError(msg) {
    if (window.__reportApexError) {
      window.__reportApexError(msg);
    } else {
      console.error('[ApexFormula]', msg);
    }
  }

  function getViewportSize() {
    var w = (canvas && canvas.clientWidth) || window.innerWidth || document.documentElement.clientWidth || 1280;
    var h = (canvas && canvas.clientHeight) || window.innerHeight || document.documentElement.clientHeight || 720;
    if (!Number.isFinite(w) || w < 2) w = 1280;
    if (!Number.isFinite(h) || h < 2) h = 720;
    return { w: Math.floor(w), h: Math.floor(h) };
  }

  var state = {
    mode: 'MENU', // MENU, COUNTDOWN, RACING, PAUSED, FINISHED
    totalLaps: 3,
    currentLap: 1,
    lapStartTime: 0,
    raceTime: 0,
    bestLapMs: null,
    position: 1,
    totalCars: 4,
    sectorFlags: [false, false, false, false],
    lastTrackProgress: 0,
    countdownTimer: 0,
    countdownLights: 0,
    finishedTimeMs: 0,
    fps: 60,
    settings: {
      livery: 'rosso',
      steerSensitivity: 1.0,
      stabilityAssist: true,
      soundEnabled: true,
      soundVolume: 0.85,
      musicVolume: 0.35,
      totalLaps: 3,
      useMph: false,
      weather: 'sunny',       // sunny, cloudy, rain
      timeOfDay: 'day',       // day, evening, sunset
      aiDifficulty: 'medium', // easy, medium, pro
      cameraMode: 'CHASE',    // CHASE, TCAM, COCKPIT, ORBIT
      adaptiveQuality: true,
      quality: 'high',        // medium, high, ultra (legacy 'low' maps to 'medium')
      shadows: true,
      bloom: true,
      motionBlur: true,
      reflections: true,
      clouds: true,
      particles: true,
      resolutionScale: 1.0,
      fov: 62,
      showFps: false
    },
    input: {
      throttle: false,
      brake: false,
      left: false,
      right: false
    }
  };

  function notifyEvent(text) {
    try {
      if (window.AndroidBridge && window.AndroidBridge.onEvent) {
        window.AndroidBridge.onEvent(String(text));
      }
    } catch (_) {}
  }

  // Fallback HTML5 2D perspective racing engine ONLY if WebGL cannot be initialized at all
  function startCanvas2DFallback(reason) {
    reportError('WebGL unavailable, running 2D fallback renderer: ' + reason);
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!ctx) return;

    var fb = {
      speed: 0,
      steer: 0,
      roadOffset: 0,
      dist: 0,
      gear: 1,
      rpm: 4200,
      cameraMode: 'CHASE',
      liveryColor: '#d91018'
    };

    var liveryColors = {
      rosso: '#d91018',
      silver: '#d2d8e0',
      cobalt: '#0c3c94',
      papaya: '#f46d12',
      emerald: '#046b51'
    };

    function resize2d() {
      var vp = getViewportSize();
      canvas.width = vp.w;
      canvas.height = vp.h;
    }
    resize2d();
    window.addEventListener('resize', resize2d);

    window.ApexGame = {
      startRace: function () {
        state.mode = 'RACING';
        state.raceTime = 0;
        state.currentLap = 1;
        fb.speed = 0;
        fb.roadOffset = 0;
        fb.dist = 0;
      },
      restartRace: function () { this.startRace(); },
      setPaused: function (p) { state.mode = p ? 'PAUSED' : 'RACING'; },
      returnToMenu: function () { state.mode = 'MENU'; fb.speed = 0; },
      setControl: function (name, active) { if (name in state.input) state.input[name] = !!active; },
      changeCamera: function () {
        fb.cameraMode = fb.cameraMode === 'CHASE' ? 'TCAM' : 'CHASE';
        notifyEvent('CAMERA: ' + fb.cameraMode);
        return fb.cameraMode;
      },
      resetCar: function () { fb.roadOffset = 0; fb.speed = 0; notifyEvent('CAR RESET'); },
      forceResize: resize2d,
      applySettings: function (j) {
        try {
          var next = typeof j === 'string' ? JSON.parse(j) : j;
          if (next && next.livery && liveryColors[next.livery]) {
            fb.liveryColor = liveryColors[next.livery];
          }
        } catch (_) {}
      }
    };

    var last = performance.now();
    function draw2d(now) {
      requestAnimationFrame(draw2d);
      var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (canvas.width < 2 || canvas.height < 2) resize2d();
      var w = canvas.width, h = canvas.height;
      var horizon = h * 0.44;

      if (state.mode === 'RACING') {
        state.raceTime += dt * 1000;
        if (state.input.throttle) fb.speed = Math.min(92, fb.speed + 26 * dt);
        else if (state.input.brake) fb.speed = Math.max(-9, fb.speed - 36 * dt);
        else fb.speed *= Math.exp(-0.55 * dt);
        var steerIn = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0);
        fb.roadOffset = Math.max(-0.92, Math.min(0.92, fb.roadOffset + steerIn * dt * 1.1));
        fb.dist += fb.speed * dt;
        fb.gear = Math.max(1, Math.min(8, Math.floor(Math.abs(fb.speed) / 11.5) + 1));
        fb.rpm = Math.min(14800, 4400 + (Math.abs(fb.speed) % 12) * 820);
      }

      var sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, '#1f599e');
      sky.addColorStop(1, '#adc8df');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizon);

      ctx.fillStyle = '#2e5928';
      ctx.fillRect(0, horizon, w, h - horizon);

      var roadTopW = w * 0.08;
      var roadBotW = w * 0.86;
      var cx = w * 0.5 - fb.roadOffset * w * 0.24;
      for (var row = 0; row < 28; row++) {
        var t0 = row / 28;
        var t1 = (row + 1) / 28;
        var y0 = horizon + Math.pow(t0, 1.8) * (h - horizon);
        var y1 = horizon + Math.pow(t1, 1.8) * (h - horizon);
        var rw0 = roadTopW + (roadBotW - roadTopW) * Math.pow(t0, 1.6);
        var rw1 = roadTopW + (roadBotW - roadTopW) * Math.pow(t1, 1.6);
        var stripe = Math.floor((1 / Math.max(0.05, t0)) * 0.7 + fb.dist * 0.25) % 2 === 0;
        ctx.fillStyle = stripe ? '#bf1814' : '#e2e6ec';
        ctx.beginPath();
        ctx.moveTo(cx - rw0 * 0.56, y0);
        ctx.lineTo(cx + rw0 * 0.56, y0);
        ctx.lineTo(cx + rw1 * 0.56, y1);
        ctx.lineTo(cx - rw1 * 0.56, y1);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = stripe ? '#2c3138' : '#252930';
        ctx.beginPath();
        ctx.moveTo(cx - rw0 * 0.5, y0);
        ctx.lineTo(cx + rw0 * 0.5, y0);
        ctx.lineTo(cx + rw1 * 0.5, y1);
        ctx.lineTo(cx - rw1 * 0.5, y1);
        ctx.closePath();
        ctx.fill();
      }

      var carX = w * 0.5;
      var carY = h * 0.78;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(carX, carY + 38, 72, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#181b20';
      ctx.fillRect(carX - 72, carY - 10, 26, 46);
      ctx.fillRect(carX + 46, carY - 10, 26, 46);
      ctx.fillStyle = fb.liveryColor;
      ctx.fillRect(carX - 28, carY - 30, 56, 62);
      ctx.fillRect(carX - 48, carY - 36, 96, 16);
      ctx.fillStyle = '#ffd000';
      ctx.beginPath();
      ctx.arc(carX, carY - 32, 12, 0, Math.PI * 2);
      ctx.fill();

      try {
        if (window.AndroidBridge && window.AndroidBridge.onTelemetry) {
          window.AndroidBridge.onTelemetry(JSON.stringify({
            mode: state.mode,
            speedKmh: Math.round(Math.abs(fb.speed) * 3.6),
            rpm: Math.round(fb.rpm),
            gear: fb.gear,
            throttle: state.input.throttle ? 1 : 0,
            brake: state.input.brake ? 1 : 0,
            lap: state.currentLap,
            totalLaps: state.totalLaps,
            position: 1,
            totalCars: 4,
            raceTimeMs: Math.round(state.raceTime),
            bestLapMs: -1,
            cameraMode: fb.cameraMode,
            countdownLights: 0,
            fps: 60,
            surface: 'asphalt'
          }));
        }
      } catch (_) {}
    }
    requestAnimationFrame(draw2d);
  }

  if (typeof THREE === 'undefined') {
    startCanvas2DFallback('Three.js library missing');
    return;
  }

  // Robust multi-tier WebGL renderer creation
  var renderer = null;
  var rendererErrors = [];
  var rendererConfigs = [
    { canvas: canvas, antialias: true, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false },
    { canvas: canvas, antialias: false, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false },
    { canvas: canvas, antialias: false, alpha: false, depth: true }
  ];

  for (var ri = 0; ri < rendererConfigs.length; ri++) {
    try {
      renderer = new THREE.WebGLRenderer(rendererConfigs[ri]);
      if (renderer && renderer.getContext && renderer.getContext()) break;
      renderer = null;
    } catch (e) {
      rendererErrors.push(e && e.message ? e.message : String(e));
      renderer = null;
    }
  }

  if (!renderer) {
    startCanvas2DFallback(rendererErrors.join(' | ') || 'Could not create WebGL context');
    return;
  }

  var gl = renderer.getContext();
  var isSoftwareGl = false;
  var maxTexSize = 2048;
  try {
    var dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      var glName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen/i.test(glName);
    }
    maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
  } catch (_) {}

  var supportsInstancing = !!(renderer.capabilities && renderer.capabilities.isWebGL2) ||
    !!(gl && gl.getExtension && gl.getExtension('ANGLE_instanced_arrays'));

  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();
    reportError('WebGL context lost — waiting to restore...');
  }, false);
  canvas.addEventListener('webglcontextrestored', function () {
    applyGraphics();
  }, false);

  renderer.setClearColor(0x5288be, 1);
  if (THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
  if (THREE.ACESFilmicToneMapping) renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = (!isSoftwareGl && THREE.PCFSoftShadowMap) ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

  if (isSoftwareGl) {
    state.settings.quality = 'medium';
    state.settings.shadows = false;
    state.settings.bloom = false;
    state.settings.motionBlur = false;
    state.settings.reflections = false;
    state.settings.clouds = false;
  }

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x5288be);
  scene.fog = new THREE.FogExp2(0x9abbd6, 0.00074);

  renderer.sortObjects = true;
  var initialVp = getViewportSize();
  // Tight near/far preserves 16/24-bit depth buffer precision (prevents z-fighting)
  var camera = new THREE.PerspectiveCamera(62, initialVp.w / initialVp.h, 0.45, 1100);
  var apexCam = new window.ApexCamera(camera);
  var audio = window.ApexAudio ? new window.ApexAudio() : {
    init: function () {}, resume: function () {}, setEnabled: function () {},
    setSoundVolume: function () {}, setMusicVolume: function () {},
    update: function () {}, playImpact: function () {},
    playCountdownBeep: function () {}, playFinishChime: function () {}
  };
  var currentExposure = 0.96;
  var headlightsOn = false;
  var adaptiveScaleMult = 1.0;
  var adaptiveTimer = 0;
  var adaptiveFpsSum = 0;
  var adaptiveFpsSamples = 0;

  // Dynamic sun direction shared between sky scattering, clouds, IBL, and shadow casting
  var sunDir = new THREE.Vector3(0.58, 0.62, 0.42).normalize();

  // Balanced PBR lighting tuned for ACES Filmic exposure (0.96) — zero blown-out white!
  var ambientLight = new THREE.AmbientLight(0xd4e2f2, 0.22);
  scene.add(ambientLight);

  var hemiLight = new THREE.HemisphereLight(0x8ec0f0, 0x2a4526, 0.44);
  scene.add(hemiLight);

  var sunLight = new THREE.DirectionalLight(0xffe7c2, 1.48);
  sunLight.position.set(120, 145, 85);
  sunLight.castShadow = !isSoftwareGl;
  var initShadowSize = isSoftwareGl ? 512 : (maxTexSize >= 2048 ? 2048 : 1024);
  sunLight.shadow.mapSize.set(initShadowSize, initShadowSize);
  sunLight.shadow.camera.near = 18;
  sunLight.shadow.camera.far = 420;
  var sc = 76;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);
  scene.add(sunLight.target);

  var maxAniso = 1;
  try {
    var hwAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
    maxAniso = isSoftwareGl ? Math.min(2, hwAniso) : Math.min(16, hwAniso);
  } catch (_) {}

  // Stage 4 Atmosphere: GLSL Rayleigh/Mie sky, animated volumetric clouds, PMREM reflections, alpine mountains
  var atmosphere = null;
  try {
    if (window.ApexEnvironment && window.ApexEnvironment.createAtmosphere) {
      atmosphere = window.ApexEnvironment.createAtmosphere(scene, renderer, {
        isSoftwareGl: isSoftwareGl,
        sunDir: sunDir
      });
    }
  } catch (e) {
    reportError('Atmosphere init skipped: ' + (e && e.message ? e.message : e));
  }

  // Fallback simple circuit if full circuit construction fails
  function buildFallbackCircuit() {
    var root = new THREE.Group();
    scene.add(root);
    if (!atmosphere && window.ApexCircuit && window.ApexCircuit.createSkyDome) {
      root.add(window.ApexCircuit.createSkyDome());
    }
    var ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x3b6e34, roughness: 0.92, side: THREE.FrontSide })
    );
    ground.position.y = -0.26;
    ground.renderOrder = 0;
    root.add(ground);

    var road = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 900).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x343942,
        roughness: 0.82,
        side: THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      })
    );
    road.position.y = 0.0;
    road.renderOrder = 2;
    root.add(road);

    var samples = [];
    for (var i = 0; i < 64; i++) {
      var z = 200 - (i / 64) * 400;
      samples.push({ index: i, t: i / 64, x: 0, z: z, tx: 0, tz: -1, nx: 1, nz: 0, curvature: 0, angle: 0 });
    }
    return {
      root: root,
      samples: samples,
      numSamples: samples.length,
      totalLength: 400,
      trackHalfWidth: 8.5,
      barrierOffset: 13.0,
      finishIdx: 32,
      finishT: 0.5,
      setTreeQuality: function () {},
      updateEnvironment: function () {},
      sampleClosestPoint: function (x, z) {
        return {
          index: 32,
          t: Math.max(0, Math.min(1, (200 - z) / 400)),
          sample: { x: 0, z: z, tx: 0, tz: -1, nx: 1, nz: 0, angle: 0 },
          lateral: x,
          absLateral: Math.abs(x),
          surface: Math.abs(x) <= 8.5 ? 'asphalt' : 'runoff',
          barrierLimit: 11.8
        };
      },
      setGantryLights: function () {}
    };
  }

  function buildFallbackCar() {
    var root = new THREE.Group();
    var bodyGroup = new THREE.Group();
    root.add(bodyGroup);
    var paint = new THREE.MeshStandardMaterial({ color: 0xd91018, roughness: 0.25, metalness: 0.4 });
    var dark = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.7 });
    var chassis = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 4.6), paint);
    chassis.position.y = 0.45;
    bodyGroup.add(chassis);
    var fw = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.4), dark);
    fw.position.set(0, 0.16, -2.35);
    bodyGroup.add(fw);
    var rw = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.35), paint);
    rw.position.set(0, 0.92, 2.15);
    bodyGroup.add(rw);

    var wheelHubGroups = [];
    var wheelSteerPivots = [];
    var wheelSpinGroups = [];
    [[-0.9, -1.6], [0.9, -1.6], [-0.95, 1.5], [0.95, 1.5]].forEach(function (p) {
      var h = new THREE.Group();
      h.position.set(p[0], 0.35, p[1]);
      var s = new THREE.Group();
      var sp = new THREE.Group();
      var w = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.34, 14).rotateZ(Math.PI / 2), dark);
      sp.add(w); s.add(sp); h.add(s); root.add(h);
      wheelHubGroups.push(h); wheelSteerPivots.push(s); wheelSpinGroups.push(sp);
    });
    return {
      root: root, bodyGroup: bodyGroup, helmetGroup: null, steeringWheel: null,
      wheelHubGroups: wheelHubGroups, wheelSteerPivots: wheelSteerPivots, wheelSpinGroups: wheelSpinGroups,
      brakeLightMat: null, brakeDiscMat: null, setLivery: function () {}
    };
  }

  var circuit;
  try {
    circuit = window.ApexCircuit.createCircuit(scene, maxAniso, {
      supportsInstancing: supportsInstancing,
      isSoftwareGl: isSoftwareGl,
      useExternalSky: !!atmosphere
    });
  } catch (e) {
    reportError('Circuit build fallback: ' + (e && e.message ? e.message : e));
    circuit = buildFallbackCircuit();
  }

  var carbonMaps = null;
  try {
    if (window.ApexTextures && window.ApexTextures.createCarbonMaps) {
      carbonMaps = window.ApexTextures.createCarbonMaps(isSoftwareGl ? 2 : 8);
    } else if (window.ApexTextures && window.ApexTextures.createCarbonTexture) {
      carbonMaps = { map: window.ApexTextures.createCarbonTexture(2) };
    }
  } catch (_) {}

  // Lightweight headlight lenses + ground beam cones attached cleanly to car root
  function attachHeadlightRig(car, isPlayer) {
    if (!car || !car.root || car.headlightRig) return;
    var rig = new THREE.Group();
    rig.name = 'car_headlight_rig';
    rig.visible = false;

    var lensMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });
    var beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe9b5,
      transparent: true,
      opacity: isPlayer ? 0.14 : 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });

    [-0.44, 0.44].forEach(function (hx) {
      var lens = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lensMat);
      lens.position.set(hx, 0.36, -2.02);
      rig.add(lens);

      var beam = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 7.2), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(hx * 1.15, 0.06, -5.8);
      rig.add(beam);
    });

    if (isPlayer && !isSoftwareGl) {
      var frontGlow = new THREE.PointLight(0xffe9c2, 1.35, 18, 1.8);
      frontGlow.position.set(0, 0.65, -3.6);
      rig.add(frontGlow);
    }

    car.root.add(rig);
    car.headlightRig = rig;
  }

  var playerCar;
  try {
    playerCar = window.ApexCar.createFormulaCar({
      livery: state.settings.livery,
      carbonMaps: carbonMaps,
      castShadow: !isSoftwareGl,
      usePhysical: !isSoftwareGl
    });
  } catch (e) {
    reportError('Car build fallback: ' + (e && e.message ? e.message : e));
    playerCar = buildFallbackCar();
  }
  attachHeadlightRig(playerCar, true);
  scene.add(playerCar.root);

  var playerPhys = window.ApexPhysics.createPhysicsState(-3.4, 12, 0);
  window.ApexPhysics.applyStateToCarMesh(playerCar, playerPhys, { wetness: 0, headlightsOn: headlightsOn });
  apexCam.snapToCar(playerPhys);

  // Asynchronously load the actual 2026 Red Bull RB22 GLB model and swap seamlessly onto playerCar
  var rb22Loaded = false;
  (function loadPlayerRb22() {
    if (!window.ApexGlbCar || !window.ApexGlbCar.loadRedBullRB22) return;
    var loaderEl = document.getElementById('model-loader');
    var loaderText = document.getElementById('model-loader-text');
    var loaderBar = document.getElementById('model-loader-bar');

    function showProgress(pct, msg) {
      if (loaderEl) loaderEl.style.display = 'block';
      if (loaderText) loaderText.textContent = (msg || ('LOADING RB22... ' + pct + '%')).toUpperCase();
      if (loaderBar) loaderBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    }

    showProgress(2, 'Loading RB22...');
    window.ApexGlbCar.loadRedBullRB22(
      {
        castShadow: !isSoftwareGl,
        maxAniso: maxAniso,
        isSoftwareGl: isSoftwareGl
      },
      function (pct, label) {
        showProgress(pct, label);
      },
      function (rb22Car) {
        try {
          var prevRoot = playerCar && playerCar.root;
          if (prevRoot && prevRoot.parent) {
            prevRoot.parent.remove(prevRoot);
          }
          playerCar = rb22Car;
          attachHeadlightRig(playerCar, true);
          scene.add(playerCar.root);
          var wCur = atmosphere && atmosphere.getWetness ? atmosphere.getWetness() : 0;
          window.ApexPhysics.applyStateToCarMesh(playerCar, playerPhys, { wetness: wCur, headlightsOn: headlightsOn });
          rb22Loaded = true;
          showProgress(100, 'RB22 Ready');
          notifyEvent('RB22 LOADED');
          setTimeout(function () {
            if (loaderEl) loaderEl.style.display = 'none';
          }, 900);
        } catch (swapErr) {
          console.error('[ApexFormula] RB22 swap error:', swapErr);
          if (loaderEl) loaderEl.style.display = 'none';
        }
      },
      function (err) {
        var reason = (err && err.message) ? err.message : String(err || 'load failed');
        console.warn('[ApexFormula] RB22 GLB load failed, keeping fallback car:', reason);
        if (loaderText) loaderText.textContent = 'USING FALLBACK CAR';
        if (loaderBar) {
          loaderBar.style.width = '100%';
          loaderBar.style.background = '#e10600';
        }
        setTimeout(function () {
          if (loaderEl) loaderEl.style.display = 'none';
        }, 2800);
      }
    );
  })();

  // 3 AI Opponent cars
  var aiConfigs = [
    { livery: 'cobalt', slotLat: 3.4, slotBack: 12, baseSpeed: 64, offset: 2.2 },
    { livery: 'papaya', slotLat: -3.4, slotBack: 20.5, baseSpeed: 61, offset: -2.0 },
    { livery: 'emerald', slotLat: 3.4, slotBack: 29, baseSpeed: 58, offset: 0.4 }
  ];
  var aiCars = [];
  aiConfigs.forEach(function (cfg, idx) {
    try {
      var mesh = window.ApexCar.createFormulaCar({
        livery: cfg.livery,
        carbonMaps: carbonMaps,
        castShadow: !isSoftwareGl,
        usePhysical: !isSoftwareGl
      });
      attachHeadlightRig(mesh, false);
      scene.add(mesh.root);
      aiCars.push({
        mesh: mesh,
        cfg: cfg,
        progress: 0,
        t: 0,
        lateral: cfg.slotLat,
        speed: 0,
        wheelSpin: 0,
        x: cfg.slotLat,
        z: cfg.slotBack,
        heading: 0,
        index: idx + 1
      });
    } catch (_) {}
  });

  // Pooled particle system (tyre smoke, gravel plumes, exhaust flames, sparks)
  var particles = null;
  try {
    if (window.ApexParticles && window.ApexParticles.createParticleSystem) {
      particles = window.ApexParticles.createParticleSystem(scene, isSoftwareGl ? 180 : 560);
    }
  } catch (_) {}

  // Lightweight custom Post-FX pipeline (HDR bloom + radial speed motion blur + ACES Filmic)
  var postFx = null;
  try {
    if (!isSoftwareGl && window.ApexPostFX && window.ApexPostFX.createPostFX) {
      postFx = window.ApexPostFX.createPostFX(renderer);
    }
  } catch (_) {}

  function normalizeRelativeT(t) {
    var rel = t - circuit.finishT;
    while (rel < 0) rel += 1.0;
    while (rel >= 1.0) rel -= 1.0;
    return rel;
  }

  function placeGrid() {
    playerPhys = window.ApexPhysics.createPhysicsState(-3.4, 12, 0);
    var sp = circuit.sampleClosestPoint(playerPhys.x, playerPhys.z, circuit.finishIdx);
    playerPhys.sampleIndex = sp.index;
    playerPhys.trackT = sp.t;
    state.lastTrackProgress = normalizeRelativeT(sp.t);
    state.sectorFlags = [false, false, false, false];
    window.ApexPhysics.applyStateToCarMesh(playerCar, playerPhys);

    aiCars.forEach(function (ai) {
      ai.x = ai.cfg.slotLat;
      ai.z = ai.cfg.slotBack;
      ai.heading = 0;
      ai.speed = 0;
      ai.lateral = ai.cfg.slotLat;
      var info = circuit.sampleClosestPoint(ai.x, ai.z, circuit.finishIdx);
      ai.t = info.t;
      ai.progress = normalizeRelativeT(ai.t) - 1.0;
      ai.mesh.root.position.set(ai.x, 0, ai.z);
      ai.mesh.root.rotation.y = 0;
    });

    apexCam.snapToCar(playerPhys);
  }

  function normalizedQuality(q) {
    if (q === 'ultra') return 'ultra';
    if (q === 'high') return 'high';
    return 'medium'; // gracefully maps legacy 'low' -> 'medium'
  }

  var lastVpW = 0;
  var lastVpH = 0;
  function syncViewport(force) {
    var vp = getViewportSize();
    if (!force && vp.w === lastVpW && vp.h === lastVpH) return;
    lastVpW = vp.w;
    lastVpH = vp.h;

    var q = normalizedQuality(state.settings.quality);
    var dprCap = isSoftwareGl ? 1.0 : (q === 'ultra' ? 2.5 : q === 'high' ? 1.75 : 1.25);
    var baseDpr = Math.min(window.devicePixelRatio || 1, dprCap);
    var userScale = Math.max(0.55, Math.min(1.0, state.settings.resolutionScale || 1.0));
    var scale = Math.max(0.55, Math.min(1.0, userScale * adaptiveScaleMult));
    var finalPr = baseDpr * scale;
    renderer.setPixelRatio(finalPr);
    renderer.setSize(vp.w, vp.h, false);
    if (postFx) {
      postFx.setSize(vp.w * finalPr, vp.h * finalPr);
    }
    camera.aspect = vp.w / vp.h;
    camera.updateProjectionMatrix();
  }

  function applyGraphics() {
    var q = normalizedQuality(state.settings.quality);
    state.settings.quality = q;

    var shadowsOn = !!state.settings.shadows && !isSoftwareGl;
    renderer.shadowMap.enabled = shadowsOn;
    sunLight.castShadow = shadowsOn;

    if (shadowsOn) {
      var targetShadowSize = q === 'ultra' ? Math.min(4096, maxTexSize) :
        q === 'high' ? Math.min(2048, maxTexSize) : 1024;
      if (sunLight.shadow.mapSize.x !== targetShadowSize) {
        sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
    }

    if (circuit && circuit.setTreeQuality) {
      circuit.setTreeQuality(q);
    }
    if (atmosphere) {
      atmosphere.setReflectionsEnabled(!!state.settings.reflections);
      atmosphere.setCloudsEnabled(!!state.settings.clouds);
      if (atmosphere.applyConditions) {
        var mood = atmosphere.applyConditions(
          state.settings.weather || 'sunny',
          state.settings.timeOfDay || 'day',
          q,
          { ambientLight: ambientLight, hemiLight: hemiLight, sunLight: sunLight },
          false
        );
        if (mood) {
          if (mood.sunDir) sunDir.copy(mood.sunDir);
          currentExposure = mood.exposure;
          renderer.toneMappingExposure = currentExposure;
          headlightsOn = !!mood.headlightsOn;
          if (circuit && circuit.setFloodlightGlow) circuit.setFloodlightGlow(mood.floodlightGlow);
        }
      }
    }
    if (particles) {
      particles.setEnabled(!!state.settings.particles);
    }
    syncViewport(true);
  }

  function getAiPaceMultiplier() {
    var diff = state.settings.aiDifficulty || 'medium';
    var base = diff === 'pro' ? 1.15 : diff === 'easy' ? 0.80 : 1.0;
    var wetness = atmosphere && atmosphere.getWetness ? atmosphere.getWetness() : 0;
    return base * (1.0 - wetness * 0.14);
  }

  function updateAi(dt, allowDrive) {
    var n = circuit.numSamples;
    var paceMult = getAiPaceMultiplier();
    aiCars.forEach(function (ai) {
      if (allowDrive) {
        var idx = Math.floor(ai.t * n) % n;
        var ahead = circuit.samples[(idx + 12) % n];
        var curvature = Math.abs(ahead.curvature);
        var maxAiSpeed = ai.cfg.baseSpeed * paceMult;
        var cornerLimit = Math.max(20, maxAiSpeed * (1.0 - Math.min(0.62, curvature * 42)));
        var targetSpeed = Math.min(maxAiSpeed, cornerLimit);
        var accel = targetSpeed > ai.speed ? 13.5 : 22.0;
        ai.speed += Math.sign(targetSpeed - ai.speed) * Math.min(Math.abs(targetSpeed - ai.speed), accel * dt);

        var dtProgress = (ai.speed * dt) / Math.max(1, circuit.totalLength);
        ai.t = (ai.t + dtProgress) % 1.0;
        ai.progress += dtProgress;
        ai.wheelSpin -= ai.speed * dt * 2.85;

        var laneTarget = ai.cfg.offset;
        ai.lateral += (laneTarget - ai.lateral) * Math.min(1, dt * 1.4);

        var smp = circuit.samples[Math.floor(ai.t * n) % n];
        ai.x = smp.x + smp.nx * ai.lateral;
        ai.z = smp.z + smp.nz * ai.lateral;
        ai.heading = smp.angle;

        var dx = playerPhys.x - ai.x;
        var dz = playerPhys.z - ai.z;
        var dist = Math.hypot(dx, dz);
        if (dist > 0.01 && dist < 3.4) {
          var push = (3.4 - dist) * 0.55;
          playerPhys.x += (dx / dist) * push;
          playerPhys.z += (dz / dist) * push;
          playerPhys.vx *= 0.94;
          playerPhys.vz *= 0.94;
          playerPhys.impactStrength = Math.max(playerPhys.impactStrength, 0.35);
          playerPhys.damage = Math.min(1.0, (playerPhys.damage || 0) + 0.06);
          audio.playImpact(0.35);
        }
      }

      ai.mesh.root.position.set(ai.x, 0, ai.z);
      ai.mesh.root.rotation.y = ai.heading;
      if (ai.mesh.headlightRig) ai.mesh.headlightRig.visible = headlightsOn;
      // Distance LOD: skip distant wheel spin matrix writes beyond 260m
      var distToPlayer = Math.hypot(ai.x - playerPhys.x, ai.z - playerPhys.z);
      if (distToPlayer < 260) {
        for (var w = 0; w < 4; w++) {
          ai.mesh.wheelSpinGroups[w].rotation.x = ai.wheelSpin;
        }
      }
    });
  }

  function updateRaceProgression() {
    var relT = normalizeRelativeT(playerPhys.trackT);
    var sector = Math.min(3, Math.floor(relT * 4));
    state.sectorFlags[sector] = true;

    var crossedForward = state.lastTrackProgress > 0.85 && relT < 0.15;
    if (crossedForward) {
      var visitedSectors = state.sectorFlags.filter(Boolean).length;
      if (visitedSectors >= 3) {
        var lapMs = state.raceTime - state.lapStartTime;
        if (lapMs > 5000 && (state.bestLapMs === null || lapMs < state.bestLapMs)) {
          state.bestLapMs = lapMs;
        }
        state.lapStartTime = state.raceTime;
        state.sectorFlags = [true, false, false, false];
        if (state.currentLap >= state.totalLaps) {
          state.mode = 'FINISHED';
          state.finishedTimeMs = state.raceTime;
          if (audio.playFinishChime) audio.playFinishChime();
          pushTelemetry();
        } else {
          state.currentLap += 1;
          notifyEvent('LAP ' + state.currentLap + ' / ' + state.totalLaps);
        }
      }
    }
    state.lastTrackProgress = relT;

    var playerScore = (state.currentLap - 1) + (relT > 0.9 && !state.sectorFlags[2] ? relT - 1.0 : relT);
    var pos = 1;
    for (var i = 0; i < aiCars.length; i++) {
      if (aiCars[i].progress > playerScore) pos++;
    }
    state.position = pos;
  }

  function pushTelemetry() {
    if (!window.AndroidBridge || !window.AndroidBridge.onTelemetry) return;
    var payload = {
      mode: state.mode,
      speedKmh: Math.round(playerPhys.speedMs * 3.6),
      rpm: Math.round(playerPhys.rpm),
      gear: playerPhys.gear,
      throttle: Number(playerPhys.throttle.toFixed(2)),
      brake: Number(playerPhys.brake.toFixed(2)),
      lap: state.currentLap,
      totalLaps: state.totalLaps,
      position: state.position,
      totalCars: state.totalCars,
      raceTimeMs: Math.round(state.raceTime),
      bestLapMs: state.bestLapMs === null ? -1 : Math.round(state.bestLapMs),
      cameraMode: apexCam.getMode(),
      countdownLights: state.countdownLights,
      fps: Math.round(state.fps),
      surface: playerPhys.surface,
      tyreWear: Math.round((playerPhys.tyreWear || 0) * 100),
      damage: Math.round((playerPhys.damage || 0) * 100),
      weather: state.settings.weather || 'sunny',
      timeOfDay: state.settings.timeOfDay || 'day',
      wetness: Math.round((atmosphere && atmosphere.getWetness ? atmosphere.getWetness() : 0) * 100)
    };
    try {
      window.AndroidBridge.onTelemetry(JSON.stringify(payload));
    } catch (_) {}
  }

  var api = {
    startRace: function () {
      audio.resume();
      state.totalLaps = state.settings.totalLaps || 3;
      state.currentLap = 1;
      state.raceTime = 0;
      state.lapStartTime = 0;
      state.bestLapMs = null;
      state.finishedTimeMs = 0;
      state.position = 1;
      state.countdownTimer = 0;
      state.countdownLights = 1;
      state.mode = 'COUNTDOWN';
      state.input.throttle = false;
      state.input.brake = false;
      state.input.left = false;
      state.input.right = false;
      placeGrid();
      circuit.setGantryLights(1, false);
      if (audio.playCountdownBeep) audio.playCountdownBeep(false);
      apexCam.setMode(state.settings.cameraMode || 'CHASE');
      apexCam.snapToCar(playerPhys);
      syncViewport(true);
      pushTelemetry();
    },
    restartRace: function () { api.startRace(); },
    setPaused: function (paused) {
      if (paused && (state.mode === 'RACING' || state.mode === 'COUNTDOWN')) {
        state.previousMode = state.mode;
        state.mode = 'PAUSED';
        pushTelemetry();
      } else if (!paused && state.mode === 'PAUSED') {
        state.mode = state.previousMode || 'RACING';
        lastFrameTime = performance.now();
        pushTelemetry();
      }
    },
    returnToMenu: function () {
      state.mode = 'MENU';
      state.input.throttle = false;
      state.input.brake = false;
      state.input.left = false;
      state.input.right = false;
      circuit.setGantryLights(0, false);
      placeGrid();
      pushTelemetry();
    },
    setControl: function (name, active) {
      if (name in state.input) {
        state.input[name] = !!active;
        if (active) audio.resume();
      }
    },
    changeCamera: function () {
      var mode = apexCam.nextMode();
      state.settings.cameraMode = mode;
      notifyEvent('CAMERA: ' + mode);
      pushTelemetry();
      return mode;
    },
    resetCar: function () {
      var sp = circuit.samples[playerPhys.sampleIndex || 0];
      playerPhys.x = sp.x;
      playerPhys.z = sp.z;
      playerPhys.heading = sp.angle;
      playerPhys.vx = 0;
      playerPhys.vz = 0;
      playerPhys.speedMs = 0;
      playerPhys.steerAngle = 0;
      playerPhys.gear = 1;
      playerPhys.rpm = 4200;
      playerPhys.chassisPitch = 0;
      playerPhys.chassisRoll = 0;
      playerPhys.damage = 0;
      playerPhys.tyreWear = 0;
      playerPhys.brakeHeat = 0;
      var wCur = atmosphere && atmosphere.getWetness ? atmosphere.getWetness() : 0;
      window.ApexPhysics.applyStateToCarMesh(playerCar, playerPhys, { wetness: wCur, headlightsOn: headlightsOn });
      apexCam.snapToCar(playerPhys);
      notifyEvent('CAR RESET & REPAIRED');
      pushTelemetry();
    },
    forceResize: function () {
      syncViewport(true);
    },
    isRb22Loaded: function () {
      return rb22Loaded;
    },
    applySettings: function (jsonStr) {
      try {
        var next = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
        if (!next) return;
        Object.keys(next).forEach(function (k) { state.settings[k] = next[k]; });
        if (next.livery && playerCar.setLivery) playerCar.setLivery(next.livery);
        if (typeof next.soundEnabled === 'boolean') audio.setEnabled(next.soundEnabled);
        if (typeof next.soundVolume === 'number' && audio.setSoundVolume) audio.setSoundVolume(next.soundVolume);
        if (typeof next.musicVolume === 'number' && audio.setMusicVolume) audio.setMusicVolume(next.musicVolume);
        if (typeof next.totalLaps === 'number') state.totalLaps = next.totalLaps;
        if (next.cameraMode && apexCam.setMode) apexCam.setMode(next.cameraMode);
        if (typeof next.adaptiveQuality === 'boolean' && !next.adaptiveQuality) {
          adaptiveScaleMult = 1.0;
        }
        applyGraphics();
        pushTelemetry();
      } catch (_) {}
    }
  };
  window.ApexGame = api;

  window.addEventListener('keydown', function (e) {
    var code = e.code || '';
    if (code === 'KeyW' || code === 'ArrowUp') { state.input.throttle = true; audio.resume(); }
    else if (code === 'KeyS' || code === 'ArrowDown') { state.input.brake = true; audio.resume(); }
    else if (code === 'KeyA' || code === 'ArrowLeft') { state.input.left = true; }
    else if (code === 'KeyD' || code === 'ArrowRight') { state.input.right = true; }
    else if (code === 'KeyC' && !e.repeat) { api.changeCamera(); }
    else if (code === 'KeyR' && !e.repeat && state.mode === 'RACING') { api.resetCar(); }
    else if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
      if (state.mode === 'RACING' || state.mode === 'COUNTDOWN') api.setPaused(true);
      else if (state.mode === 'PAUSED') api.setPaused(false);
    }
  });
  window.addEventListener('keyup', function (e) {
    var code = e.code || '';
    if (code === 'KeyW' || code === 'ArrowUp') state.input.throttle = false;
    else if (code === 'KeyS' || code === 'ArrowDown') state.input.brake = false;
    else if (code === 'KeyA' || code === 'ArrowLeft') state.input.left = false;
    else if (code === 'KeyD' || code === 'ArrowRight') state.input.right = false;
  });
  
  // MOBILE TOUCH CONTROLS
  (function () {
    var controls = [
      { name: 'left', label: '◀', side: 'left' },
      { name: 'right', label: '▶', side: 'left' },
      { name: 'brake', label: 'BRAKE', side: 'right' },
      { name: 'throttle', label: 'GAS', side: 'right' }
    ];

    var style = document.createElement('style');
    style.textContent = `
      .apex-touch {
        position: fixed;
        bottom: max(28px, env(safe-area-inset-bottom));
        z-index: 10000;
        display: flex;
        gap: 12px;
        pointer-events: none;
      }
      .apex-touch.left { left: 20px; }
      .apex-touch.right { right: 20px; }
      .apex-touch button {
        width: 70px;
        height: 70px;
        border: 2px solid rgba(255,255,255,.65);
        border-radius: 18px;
        background: rgba(10,15,24,.58);
        color: white;
        font-size: 17px;
        font-weight: bold;
        pointer-events: auto;
        touch-action: none;
      }
      .apex-touch button:active {
        background: rgba(225,6,0,.8);
      }
    `;
    document.head.appendChild(style);

    var groups = {};

    ['left', 'right'].forEach(function (side) {
      var group = document.createElement('div');
      group.className = 'apex-touch ' + side;
      document.body.appendChild(group);
      groups[side] = group;
    });

    controls.forEach(function (item) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.label;
      button.setAttribute('aria-label', item.name);

      function press(e) {
        e.preventDefault();
        state.input[item.name] = true;
        if (item.name === 'throttle' || item.name === 'brake') {
          if (audio && audio.resume) audio.resume();
        }
        try { button.setPointerCapture(e.pointerId); } catch (_) {}
      }

      function release(e) {
        e.preventDefault();
        state.input[item.name] = false;
      }

      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', function () {
        state.input[item.name] = false;
      });

      groups[item.side].appendChild(button);
    });
  })();
  window.addEventListener('resize', function () { syncViewport(true); });
  window.addEventListener('orientationchange', function () {
    setTimeout(function () { syncViewport(true); }, 120);
  });

  placeGrid();
  applyGraphics();

  function renderFrame() {
    var speedRatio = Math.min(1, (playerPhys.speedMs || 0) / 92);
    var useBloom = !isSoftwareGl && !!state.settings.bloom && state.settings.quality !== 'medium';
    var useMotion = !isSoftwareGl && !!state.settings.motionBlur && state.mode === 'RACING' && speedRatio > 0.35;
    if (postFx && postFx.isReady() && (useBloom || useMotion)) {
      postFx.render(scene, camera, {
        bloom: useBloom,
        bloomStrength: state.settings.quality === 'ultra' ? 0.24 : 0.16,
        motionBlur: useMotion,
        motionStrength: useMotion ? Math.max(0, (speedRatio - 0.35) * 0.016) : 0.0,
        exposure: currentExposure
      });
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
  }

  try {
    apexCam.update(playerPhys, 0.016, true, state.settings.fov);
    renderer.render(scene, camera);
  } catch (e) {
    reportError('Initial render error: ' + (e && e.message ? e.message : e));
  }

  var FIXED_DT = 1 / 120;
  var accumulator = 0;
  var lastFrameTime = performance.now();
  var telemetryTimer = 0;
  var elapsedSec = 0;
  var prevPlayerGear = 1;
  var fpsAccum = 0;
  var fpsFrames = 0;
  var loopErrorShown = false;

  function loop(now) {
    requestAnimationFrame(loop);
    try {
      syncViewport(false);

      var frameDt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      elapsedSec += frameDt;

      fpsAccum += frameDt;
      fpsFrames++;
      if (fpsAccum >= 0.5) {
        state.fps = fpsFrames / fpsAccum;
        fpsAccum = 0;
        fpsFrames = 0;
      }

      var wetnessNow = atmosphere && atmosphere.getWetness ? atmosphere.getWetness() : 0;
      var relStartDist = Math.hypot(playerPhys.x - 0, playerPhys.z - 12);
      var crowdLevel = Math.max(0.18, 1.0 - Math.min(1.0, relStartDist / 160));

      if (state.mode === 'COUNTDOWN') {
        state.countdownTimer += frameDt;
        var lights = Math.min(5, Math.floor(state.countdownTimer / 0.65) + 1);
        if (state.countdownTimer >= 3.6) {
          state.mode = 'RACING';
          state.countdownLights = 0;
          circuit.setGantryLights(0, true);
          if (audio.playCountdownBeep) audio.playCountdownBeep(true);
          notifyEvent('LIGHTS OUT!');
          setTimeout(function () { circuit.setGantryLights(0, false); }, 1800);
        } else if (lights !== state.countdownLights) {
          state.countdownLights = lights;
          circuit.setGantryLights(lights, false);
          if (audio.playCountdownBeep) audio.playCountdownBeep(false);
        }
        playerPhys.rpm = 4600 + (state.input.throttle ? 6800 : 0) + Math.sin(now * 0.04) * 260;
        window.ApexPhysics.applyStateToCarMesh(playerCar, playerPhys, { wetness: wetnessNow, headlightsOn: headlightsOn });
        audio.update(playerPhys.rpm, state.input.throttle ? 0.8 : 0.05, 0, 1, true, {
          wetness: wetnessNow, crowdLevel: 0.85, musicActive: false
        });
        updateAi(frameDt, false);
      } else if (state.mode === 'RACING') {
        state.raceTime += frameDt * 1000;
        prevPlayerGear = playerPhys.gear;
        accumulator += frameDt;
        var physOpts = {
          steerSensitivity: state.settings.steerSensitivity,
          stabilityAssist: state.settings.stabilityAssist,
          wetness: wetnessNow
        };
        var substeps = 0;
        while (accumulator >= FIXED_DT && substeps < 4) {
          window.ApexPhysics.stepVehiclePhysics(playerPhys, state.input, circuit, FIXED_DT, physOpts);
          if (playerPhys.impactStrength > 0.25) {
            audio.playImpact(playerPhys.impactStrength);
          }
          accumulator -= FIXED_DT;
          substeps++;
        }
        if (accumulator >= FIXED_DT) accumulator = 0;
        window.ApexPhysics.applyStateToCarMesh(playerCar, playerPhys, { wetness: wetnessNow, headlightsOn: headlightsOn });
        if (particles) {
          particles.emitFromCar(playerPhys, frameDt, prevPlayerGear, wetnessNow);
          particles.update(frameDt);
        }
        updateAi(frameDt, true);
        updateRaceProgression();
        audio.update(playerPhys.rpm, playerPhys.throttle, playerPhys.speedMs * 3.6, playerPhys.gear, true, {
          lateralSpeedMs: playerPhys.lateralSpeedMs,
          brake: playerPhys.brake,
          wetness: wetnessNow,
          crowdLevel: crowdLevel,
          musicActive: true
        });

        // Adaptive graphics quality scaler keeps frame rate smooth on mobile/tablets
        if (state.settings.adaptiveQuality && !isSoftwareGl) {
          adaptiveTimer += frameDt;
          adaptiveFpsSum += state.fps;
          adaptiveFpsSamples++;
          if (adaptiveTimer >= 2.5 && adaptiveFpsSamples > 0) {
            var avgFps = adaptiveFpsSum / adaptiveFpsSamples;
            adaptiveTimer = 0;
            adaptiveFpsSum = 0;
            adaptiveFpsSamples = 0;
            if (avgFps < 28 && adaptiveScaleMult > 0.65) {
              adaptiveScaleMult = Math.max(0.65, adaptiveScaleMult - 0.12);
              syncViewport(true);
            } else if (avgFps > 52 && adaptiveScaleMult < 1.0) {
              adaptiveScaleMult = Math.min(1.0, adaptiveScaleMult + 0.08);
              syncViewport(true);
            }
          }
        }
      } else if (state.mode === 'MENU') {
        window.ApexPhysics.applyStateToCarMesh(playerCar, playerPhys, { wetness: wetnessNow, headlightsOn: headlightsOn });
        audio.update(4000, 0, 0, 0, false, { wetness: wetnessNow, crowdLevel: 0.2, musicActive: true });
        updateAi(frameDt, false);
        if (particles) particles.update(frameDt);
      } else {
        audio.update(4000, 0, 0, 0, false, { wetness: wetnessNow, crowdLevel: 0.15, musicActive: false });
      }

      if (atmosphere && atmosphere.update) {
        atmosphere.update(frameDt, elapsedSec, playerPhys.x, playerPhys.z);
        if (circuit && circuit.setWetness) {
          circuit.setWetness(atmosphere.getWetness());
        }
      }
      if (circuit && circuit.updateEnvironment) {
        circuit.updateEnvironment(elapsedSec, state.settings.quality);
      }

      // Shadow frustum follows player car aligned with shared sunDir
      sunLight.position.set(
        playerPhys.x + sunDir.x * 135,
        sunDir.y * 135,
        playerPhys.z + sunDir.z * 135
      );
      sunLight.target.position.set(playerPhys.x, 0, playerPhys.z);
      sunLight.target.updateMatrixWorld();

      apexCam.update(playerPhys, frameDt, state.mode === 'MENU', state.settings.fov);
      renderFrame();

      telemetryTimer += frameDt;
      if (telemetryTimer >= 0.045) {
        telemetryTimer = 0;
        pushTelemetry();
      }
    } catch (e) {
      if (!loopErrorShown) {
        loopErrorShown = true;
        reportError('Render loop error: ' + (e && e.message ? e.message : e));
      }
    }
  }

  requestAnimationFrame(loop);
})();
