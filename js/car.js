(function () {
  'use strict';

  var LIVERIES = {
    rosso: { primary: 0xc20d15, secondary: 0x15181f, accent: 0xe3e7ee, helmet: 0xf2bf00, tyre: '#d91616' },
    silver: { primary: 0xb4beca, secondary: 0x11161d, accent: 0x00b8a8, helmet: 0x00cbe0, tyre: '#e6ac00' },
    cobalt: { primary: 0x093382, secondary: 0x10141c, accent: 0xe52432, helmet: 0xe3e7ee, tyre: '#d91616' },
    papaya: { primary: 0xe35d08, secondary: 0x181b21, accent: 0x0093de, helmet: 0x181b21, tyre: '#dde1e7' },
    emerald: { primary: 0x035742, secondary: 0x111618, accent: 0xb4e600, helmet: 0xe6e9ef, tyre: '#e6ac00' }
  };

  var sharedContactShadowTex = null;
  function getContactShadowTexture() {
    if (sharedContactShadowTex) return sharedContactShadowTex;
    try {
      var c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      var ctx = c.getContext('2d');
      var g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
      g.addColorStop(0.0, 'rgba(0, 0, 0, 0.62)');
      g.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      sharedContactShadowTex = new THREE.CanvasTexture(c);
    } catch (_) {
      sharedContactShadowTex = null;
    }
    return sharedContactShadowTex;
  }

  var sharedDiscTex = null;
  function getBrakeDiscTex() {
    if (sharedDiscTex) return sharedDiscTex;
    try {
      if (window.ApexTextures && window.ApexTextures.createBrakeDiscTexture) {
        sharedDiscTex = window.ApexTextures.createBrakeDiscTexture();
      }
    } catch (_) {}
    return sharedDiscTex;
  }

  var sharedTreadTex = null;
  function getTyreTreadTex() {
    if (sharedTreadTex) return sharedTreadTex;
    try {
      if (window.ApexTextures && window.ApexTextures.createTyreTreadTexture) {
        sharedTreadTex = window.ApexTextures.createTyreTreadTexture(4);
      }
    } catch (_) {}
    return sharedTreadTex;
  }

  /**
   * Builds a high-detail 3D Formula racing car oriented facing -Z (forward),
   * ground contact at y = 0.
   */
  function createFormulaCar(options) {
    options = options || {};
    var livery = LIVERIES[options.livery] || LIVERIES.rosso;
    var carbonMaps = options.carbonMaps || null;
    var carbonTex = (carbonMaps && carbonMaps.map) || options.carbonTex || null;
    var castShadow = options.castShadow !== false;
    var usePhysical = !!options.usePhysical && typeof THREE.MeshPhysicalMaterial === 'function';

    var root = new THREE.Group();
    root.name = 'formula_car_root';

    var bodyGroup = new THREE.Group();
    bodyGroup.name = 'formula_car_body';
    root.add(bodyGroup);

    // Grounded contact shadow AO quad beneath floor & tyres
    var csTex = getContactShadowTexture();
    if (csTex) {
      var contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.85, 6.0).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          map: csTex,
          transparent: true,
          depthWrite: false,
          side: THREE.FrontSide,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3
        })
      );
      contactShadow.position.set(0, 0.024, -0.05);
      contactShadow.renderOrder = 3;
      root.add(contactShadow);
    }

    // PBR Clearcoat paint on real GPUs, safe StandardMaterial on software GL
    var paintMat = usePhysical
      ? new THREE.MeshPhysicalMaterial({
          color: livery.primary,
          metalness: 0.56,
          roughness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.07,
          envMapIntensity: 1.25
        })
      : new THREE.MeshStandardMaterial({
          color: livery.primary,
          metalness: 0.48,
          roughness: 0.20
        });

    var accentMat = usePhysical
      ? new THREE.MeshPhysicalMaterial({
          color: livery.accent,
          metalness: 0.34,
          roughness: 0.24,
          clearcoat: 0.85,
          clearcoatRoughness: 0.10,
          envMapIntensity: 1.15
        })
      : new THREE.MeshStandardMaterial({
          color: livery.accent,
          metalness: 0.28,
          roughness: 0.26
        });

    var carbonMat = new THREE.MeshStandardMaterial({
      color: carbonTex ? 0xffffff : 0x161920,
      map: carbonTex || null,
      normalMap: (carbonMaps && carbonMaps.normalMap) || null,
      roughnessMap: (carbonMaps && carbonMaps.roughnessMap) || null,
      metalness: 0.38,
      roughness: 0.46,
      envMapIntensity: 0.95
    });
    if (carbonMat.normalMap) {
      carbonMat.normalScale = new THREE.Vector2(0.55, 0.55);
    }

    var darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x242a34,
      metalness: 0.82,
      roughness: 0.26,
      envMapIntensity: 1.2
    });

    var rimMat = new THREE.MeshStandardMaterial({
      color: 0xa2acb8,
      metalness: 0.92,
      roughness: 0.18,
      envMapIntensity: 1.3
    });

    var discTex = getBrakeDiscTex();
    var brakeDiscMat = new THREE.MeshStandardMaterial({
      color: discTex ? 0xffffff : 0x423d38,
      map: discTex,
      metalness: 0.65,
      roughness: 0.44,
      emissive: 0xff4500,
      emissiveIntensity: 0.0
    });

    var caliperMat = new THREE.MeshStandardMaterial({
      color: 0xcc1812,
      metalness: 0.42,
      roughness: 0.28,
      envMapIntensity: 1.05
    });

    var treadTex = getTyreTreadTex();
    var tireTreadMat = new THREE.MeshStandardMaterial({
      color: treadTex ? 0xffffff : 0x14161a,
      map: treadTex,
      metalness: 0.04,
      roughness: 0.88
    });

    var sidewallTex = null;
    try {
      if (window.ApexTextures && window.ApexTextures.createTyreSidewallTexture) {
        sidewallTex = window.ApexTextures.createTyreSidewallTexture(livery.tyre);
      }
    } catch (_) {
      sidewallTex = null;
    }
    var tireSideMat = new THREE.MeshStandardMaterial({
      color: sidewallTex ? 0xffffff : 0x22252b,
      map: sidewallTex,
      roughness: 0.78,
      metalness: 0.08
    });

    var helmetMat = usePhysical
      ? new THREE.MeshPhysicalMaterial({
          color: livery.helmet,
          metalness: 0.45,
          roughness: 0.16,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          envMapIntensity: 1.35
        })
      : new THREE.MeshStandardMaterial({
          color: livery.helmet,
          metalness: 0.38,
          roughness: 0.18
        });

    var visorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1622,
      metalness: 0.96,
      roughness: 0.05,
      envMapIntensity: 1.8
    });

    var brakeLightMat = new THREE.MeshStandardMaterial({
      color: 0x550000,
      emissive: 0xff1600,
      emissiveIntensity: 0.55,
      roughness: 0.18
    });

    var screenMat = new THREE.MeshStandardMaterial({
      color: 0x091418,
      emissive: 0x00d9ff,
      emissiveIntensity: 0.95,
      roughness: 0.15
    });

    var seatMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.92,
      metalness: 0.02
    });

    var harnessMat = new THREE.MeshStandardMaterial({
      color: 0xb81a14,
      roughness: 0.78,
      metalness: 0.04
    });

    function tagShadow(mesh) {
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      return mesh;
    }

    // 1. UNDERFLOOR, EDGE WINGS & REAR DIFFUSER
    var floor = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.05, 3.08), carbonMat));
    floor.position.set(0, 0.095, 0.36);
    bodyGroup.add(floor);

    [-1, 1].forEach(function (side) {
      var floorEdge = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 2.76), accentMat));
      floorEdge.position.set(side * 0.80, 0.105, 0.40);
      bodyGroup.add(floorEdge);

      // Floor edge vortex fence blades
      for (var vf = 0; vf < 3; vf++) {
        var fence = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.095, 0.32), carbonMat);
        fence.position.set(side * 0.77, 0.135, -0.35 + vf * 0.42);
        fence.rotation.y = side * 0.22;
        bodyGroup.add(fence);
      }

      // Sculpted forward bargeboard vane
      var vane = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.25, 0.50), carbonMat));
      vane.position.set(side * 0.67, 0.24, -0.68);
      vane.rotation.y = side * 0.20;
      bodyGroup.add(vane);
    });

    // Front splitter / bib
    var splitter = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.58), carbonMat));
    splitter.position.set(0, 0.095, -1.26);
    bodyGroup.add(splitter);

    // Rear diffuser with aero strakes
    var diffuser = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.20, 0.44), carbonMat));
    diffuser.position.set(0, 0.20, 1.98);
    diffuser.rotation.x = -0.34;
    bodyGroup.add(diffuser);
    for (var s = -3; s <= 3; s++) {
      var strake = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.18, 0.48), carbonMat);
      strake.position.set(s * 0.165, 0.18, 1.96);
      bodyGroup.add(strake);
    }

    // 2. MONOCOQUE & SCULPTED NOSE CONE
    var tub = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 2.08), paintMat));
    tub.position.set(0, 0.29, -0.34);
    bodyGroup.add(tub);

    // Upper vanity panel curve along front monocoque
    var vanity = tagShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.12, 12).rotateX(Math.PI / 2), paintMat));
    vanity.scale.set(1.02, 0.46, 1.0);
    vanity.position.set(0, 0.445, -0.78);
    bodyGroup.add(vanity);

    // Smooth tapering nose cone
    var noseGeo = new THREE.CylinderGeometry(0.095, 0.255, 1.66, 16);
    noseGeo.rotateX(Math.PI / 2);
    noseGeo.scale(1.06, 0.56, 1.0);
    var nose = tagShadow(new THREE.Mesh(noseGeo, paintMat));
    nose.position.set(0, 0.275, -1.82);
    nose.rotation.x = 0.085;
    bodyGroup.add(nose);

    var noseStripe = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 1.50), accentMat));
    noseStripe.position.set(0, 0.365, -1.78);
    noseStripe.rotation.x = 0.085;
    bodyGroup.add(noseStripe);

    var noseTip = tagShadow(new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), accentMat));
    noseTip.scale.set(1.0, 0.50, 1.38);
    noseTip.position.set(0, 0.205, -2.60);
    bodyGroup.add(noseTip);

    // Nose camera pods & pitot mast
    [-1, 1].forEach(function (side) {
      var camPod = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.14), carbonMat);
      camPod.position.set(side * 0.19, 0.30, -1.92);
      bodyGroup.add(camPod);
    });
    var pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, 0.14, 6), darkMetalMat);
    pitot.position.set(0, 0.51, -1.04);
    bodyGroup.add(pitot);

    // 3. SIDEPODS, COOLING LOUVERS, MIRRORS & COKE-BOTTLE REAR
    [-1, 1].forEach(function (side) {
      var pod = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.32, 1.72), paintMat));
      pod.position.set(side * 0.515, 0.295, 0.42);
      bodyGroup.add(pod);

      // Smooth rounded top shoulder on sidepod
      var podCrown = tagShadow(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.62, 12).rotateX(Math.PI / 2), paintMat));
      podCrown.scale.set(1.02, 0.42, 1.0);
      podCrown.position.set(side * 0.515, 0.435, 0.44);
      bodyGroup.add(podCrown);

      // Sculpted rear coke-bottle taper
      var podRear = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.98), paintMat));
      podRear.position.set(side * 0.34, 0.25, 1.38);
      podRear.rotation.y = side * 0.22;
      bodyGroup.add(podRear);

      var podAccent = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 1.48), accentMat));
      podAccent.position.set(side * 0.73, 0.38, 0.40);
      bodyGroup.add(podAccent);

      // Recessed radiator intake & splitter lip
      var intake = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.155, 0.08), carbonMat);
      intake.position.set(side * 0.515, 0.34, -0.44);
      bodyGroup.add(intake);
      var intakeLip = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.025, 0.12), accentMat);
      intakeLip.position.set(side * 0.515, 0.425, -0.46);
      bodyGroup.add(intakeLip);

      // Sidepod top cooling louver gills
      for (var lv = 0; lv < 5; lv++) {
        var gill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.045), carbonMat);
        gill.position.set(side * 0.515, 0.525, 0.12 + lv * 0.14);
        gill.rotation.x = 0.20;
        bodyGroup.add(gill);
      }

      // Twin-stalk aero wing mirror
      var mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.036), carbonMat);
      mirrorStalk.position.set(side * 0.38, 0.49, -0.45);
      bodyGroup.add(mirrorStalk);
      var mirrorHead = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.068, 0.115), paintMat));
      mirrorHead.position.set(side * 0.49, 0.52, -0.45);
      bodyGroup.add(mirrorHead);
      var mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.045), visorMat);
      mirrorGlass.position.set(side * 0.49, 0.52, -0.39);
      mirrorGlass.rotation.y = Math.PI;
      bodyGroup.add(mirrorGlass);
    });

    // 4. ENGINE COVER, AIRBOX, T-CAM, SHARK FIN & EXHAUST
    var engineCoverGeo = new THREE.CylinderGeometry(0.115, 0.28, 1.58, 14);
    engineCoverGeo.rotateX(Math.PI / 2);
    engineCoverGeo.scale(0.95, 1.15, 1.0);
    var engineCover = tagShadow(new THREE.Mesh(engineCoverGeo, paintMat));
    engineCover.position.set(0, 0.51, 0.92);
    engineCover.rotation.x = -0.14;
    bodyGroup.add(engineCover);

    var airbox = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.38), paintMat));
    airbox.position.set(0, 0.72, 0.28);
    bodyGroup.add(airbox);
    var airboxHole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.06), carbonMat);
    airboxHole.position.set(0, 0.73, 0.09);
    bodyGroup.add(airboxHole);

    var tcamPost = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.06), carbonMat);
    tcamPost.position.set(0, 0.89, 0.26);
    bodyGroup.add(tcamPost);
    var tcamBar = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.042, 0.072), accentMat);
    tcamBar.position.set(0, 0.95, 0.26);
    bodyGroup.add(tcamBar);

    var sharkFin = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 1.08), paintMat));
    sharkFin.position.set(0, 0.67, 1.02);
    sharkFin.rotation.x = -0.11;
    bodyGroup.add(sharkFin);

    // Metallic Inconel exhaust tailpipe & ERS rain/brake light
    var exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.26, 14), darkMetalMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(0, 0.37, 2.04);
    bodyGroup.add(exhaust);

    var rainLight = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.05), brakeLightMat);
    rainLight.position.set(0, 0.24, 2.18);
    bodyGroup.add(rainLight);

    // 5. DETAILED COCKPIT, SEAT, HARNESS, HALO, STEERING WHEEL & HELMET
    var cockpitRim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.10, 0.84), carbonMat);
    cockpitRim.position.set(0, 0.45, -0.12);
    bodyGroup.add(cockpitRim);

    // Seat bolsters & red racing harness straps
    [-1, 1].forEach(function (side) {
      var bolster = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.44), seatMat);
      bolster.position.set(side * 0.19, 0.48, -0.02);
      bodyGroup.add(bolster);
      var strap = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.32), harnessMat);
      strap.position.set(side * 0.09, 0.505, -0.05);
      strap.rotation.x = 0.25;
      bodyGroup.add(strap);
    });

    var steeringWheel = new THREE.Group();
    steeringWheel.position.set(0, 0.49, -0.42);
    steeringWheel.rotation.x = -0.25;
    var wheelRim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.035), carbonMat);
    steeringWheel.add(wheelRim);
    var wheelDisplay = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.052), screenMat);
    wheelDisplay.position.set(0, 0.012, 0.02);
    steeringWheel.add(wheelDisplay);
    // Tiny RGB rotary dials & LED shift strip
    var shiftBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.010, 0.012),
      new THREE.MeshBasicMaterial({ color: 0x00e676 })
    );
    shiftBar.position.set(0, 0.048, 0.018);
    steeringWheel.add(shiftBar);
    bodyGroup.add(steeringWheel);

    // Halo safety structure + aero boomerang fairing
    var haloPillar = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.07), carbonMat));
    haloPillar.position.set(0, 0.56, -0.58);
    haloPillar.rotation.x = 0.55;
    bodyGroup.add(haloPillar);

    var haloCurve = new THREE.TorusGeometry(0.32, 0.034, 10, 28, Math.PI);
    var haloRing = tagShadow(new THREE.Mesh(haloCurve, carbonMat));
    haloRing.rotation.x = Math.PI / 2;
    haloRing.rotation.z = Math.PI;
    haloRing.position.set(0, 0.65, -0.16);
    haloRing.scale.set(0.95, 1.38, 0.82);
    bodyGroup.add(haloRing);

    var haloWing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.06), accentMat);
    haloWing.position.set(0, 0.675, -0.18);
    bodyGroup.add(haloWing);

    // Driver shoulders & detailed Helmet with visor + rear aero spoiler
    var shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.22), accentMat);
    shoulders.position.set(0, 0.46, 0.05);
    bodyGroup.add(shoulders);

    var helmetGroup = new THREE.Group();
    helmetGroup.position.set(0, 0.61, 0.03);
    var helmetShell = tagShadow(new THREE.Mesh(new THREE.SphereGeometry(0.135, 20, 14), helmetMat));
    helmetShell.scale.set(0.92, 0.96, 1.12);
    helmetGroup.add(helmetShell);

    var visor = new THREE.Mesh(new THREE.SphereGeometry(0.126, 16, 12, 0, Math.PI * 2, 0.42, 0.62), visorMat);
    visor.scale.set(0.95, 0.96, 1.16);
    visor.position.set(0, 0.015, -0.025);
    visor.rotation.x = Math.PI * 0.42;
    helmetGroup.add(visor);

    var helmetSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.022, 0.06), accentMat);
    helmetSpoiler.position.set(0, 0.075, 0.125);
    helmetSpoiler.rotation.x = 0.25;
    helmetGroup.add(helmetSpoiler);
    bodyGroup.add(helmetGroup);

    // 6. FRONT WING (multi-element aerodynamic assembly)
    var frontWingGroup = new THREE.Group();
    frontWingGroup.position.set(0, 0.12, -2.42);
    var fwMain = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.032, 0.36), carbonMat));
    frontWingGroup.add(fwMain);
    var fwFlap1 = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.026, 0.20), paintMat));
    fwFlap1.position.set(0, 0.045, 0.08);
    fwFlap1.rotation.x = -0.22;
    frontWingGroup.add(fwFlap1);
    var fwFlap2 = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.024, 0.14), accentMat));
    fwFlap2.position.set(0, 0.088, 0.17);
    fwFlap2.rotation.x = -0.34;
    frontWingGroup.add(fwFlap2);

    [-1, 1].forEach(function (side) {
      var ep = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.25, 0.46), paintMat));
      ep.position.set(side * 0.98, 0.095, 0.02);
      frontWingGroup.add(ep);
      var diveplane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.32), carbonMat);
      diveplane.position.set(side * 1.01, 0.12, 0.04);
      diveplane.rotation.x = -0.18;
      frontWingGroup.add(diveplane);
      var pylon = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.18), carbonMat);
      pylon.position.set(side * 0.12, 0.09, 0.02);
      frontWingGroup.add(pylon);
    });
    bodyGroup.add(frontWingGroup);

    // 7. REAR WING (tall swan-neck assembly with DRS actuator pod)
    var rearWingGroup = new THREE.Group();
    rearWingGroup.position.set(0, 0.78, 2.02);
    var rwMain = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.042, 0.28), carbonMat));
    rwMain.rotation.x = -0.18;
    rearWingGroup.add(rwMain);

    var rwDrs = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.032, 0.20), paintMat));
    rwDrs.position.set(0, 0.135, 0.11);
    rwDrs.rotation.x = -0.36;
    rearWingGroup.add(rwDrs);

    var drsPod = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.10, 0.20), carbonMat);
    drsPod.position.set(0, 0.075, 0.06);
    rearWingGroup.add(drsPod);

    var beamWing = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.03, 0.18), carbonMat));
    beamWing.position.set(0, -0.34, 0.04);
    beamWing.rotation.x = -0.20;
    rearWingGroup.add(beamWing);

    [-0.08, 0.08].forEach(function (px) {
      var rwPylon = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.56, 0.16), carbonMat));
      rwPylon.position.set(px, -0.22, -0.02);
      rearWingGroup.add(rwPylon);
    });

    [-1, 1].forEach(function (side) {
      var ep = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.58, 0.45), paintMat));
      ep.position.set(side * 0.55, -0.08, 0.02);
      rearWingGroup.add(ep);
      var epAccent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.095, 0.36), accentMat);
      epAccent.position.set(side * 0.55, 0.10, 0.02);
      rearWingGroup.add(epAccent);
    });
    bodyGroup.add(rearWingGroup);

    // 8. WHEELS, DRILLED BRAKE DISCS, DUCTS & DOUBLE-WISHBONE SUSPENSION
    var wheelSpecs = [
      { id: 'fl', x: -0.92, z: -1.62, r: 0.345, w: 0.32, isFront: true, side: -1 },
      { id: 'fr', x: 0.92, z: -1.62, r: 0.345, w: 0.32, isFront: true, side: 1 },
      { id: 'rl', x: -0.94, z: 1.56, r: 0.365, w: 0.42, isFront: false, side: -1 },
      { id: 'rr', x: 0.94, z: 1.56, r: 0.365, w: 0.42, isFront: false, side: 1 }
    ];

    var wheelSteerPivots = [];
    var wheelSpinGroups = [];
    var wheelHubGroups = [];

    wheelSpecs.forEach(function (spec) {
      var hubGroup = new THREE.Group();
      hubGroup.position.set(spec.x, spec.r, spec.z);
      root.add(hubGroup);

      var steerPivot = new THREE.Group();
      hubGroup.add(steerPivot);

      var spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      // Tyre cylinder (28 radial segments for smooth silhouette)
      var tireGeo = new THREE.CylinderGeometry(spec.r, spec.r, spec.w, 28);
      tireGeo.rotateZ(Math.PI / 2);
      var tire = tagShadow(new THREE.Mesh(tireGeo, [tireTreadMat, tireSideMat, tireSideMat]));
      spinGroup.add(tire);

      // Metallic rim barrel & outer lip ring
      var rimGeo = new THREE.CylinderGeometry(spec.r * 0.56, spec.r * 0.56, spec.w + 0.015, 20);
      rimGeo.rotateZ(Math.PI / 2);
      var rim = new THREE.Mesh(rimGeo, darkMetalMat);
      spinGroup.add(rim);

      var rimLip = new THREE.Mesh(
        new THREE.TorusGeometry(spec.r * 0.56, 0.018, 8, 24).rotateY(Math.PI / 2),
        rimMat
      );
      rimLip.position.x = spec.side * (spec.w * 0.5 + 0.008);
      spinGroup.add(rimLip);

      // 6 twin-style metallic alloy spokes
      for (var k = 0; k < 6; k++) {
        var spoke = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.024, spec.r * 0.96, 0.036), rimMat);
        spoke.rotation.x = (k / 6) * Math.PI * 2;
        spinGroup.add(spoke);
      }

      // Center lock wheel nut
      var nut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.056, 0.056, spec.w + 0.052, 10).rotateZ(Math.PI / 2),
        spec.side < 0 ? caliperMat : accentMat
      );
      spinGroup.add(nut);

      // Stationary drilled/slotted glowing carbon brake disc & caliper
      var disc = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.r * 0.45, spec.r * 0.45, 0.048, 18).rotateZ(Math.PI / 2),
        brakeDiscMat
      );
      disc.position.x = -spec.side * (spec.w * 0.36);
      steerPivot.add(disc);

      var caliper = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.145, 0.125), caliperMat);
      caliper.position.set(-spec.side * (spec.w * 0.36), 0.06, -0.09);
      steerPivot.add(caliper);

      // Carbon brake cooling duct scoop
      var duct = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.22), carbonMat);
      duct.position.set(-spec.side * (spec.w * 0.55), 0.02, -0.02);
      steerPivot.add(duct);

      // Visible suspension wishbone arms connecting chassis to hub
      var armLen = Math.abs(spec.x) - 0.24;
      var innerX = spec.side * 0.24;
      var midX = (innerX + spec.x) * 0.5;
      [0.10, -0.08].forEach(function (yOff) {
        var armF = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.024, 0.042), carbonMat));
        armF.position.set(midX, spec.r + yOff, spec.z - 0.11);
        armF.rotation.y = spec.side * 0.16;
        bodyGroup.add(armF);

        var armR = tagShadow(new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.024, 0.042), carbonMat));
        armR.position.set(midX, spec.r + yOff, spec.z + 0.11);
        armR.rotation.y = -spec.side * 0.16;
        bodyGroup.add(armR);
      });
      var pushrod = new THREE.Mesh(new THREE.BoxGeometry(armLen * 1.05, 0.020, 0.032), darkMetalMat);
      pushrod.position.set(midX, spec.r + 0.09, spec.z);
      pushrod.rotation.z = -spec.side * 0.32;
      bodyGroup.add(pushrod);

      wheelHubGroups.push(hubGroup);
      wheelSteerPivots.push(steerPivot);
      wheelSpinGroups.push(spinGroup);
    });

    function setLivery(name) {
      var lv = LIVERIES[name] || LIVERIES.rosso;
      paintMat.color.setHex(lv.primary);
      accentMat.color.setHex(lv.accent);
      helmetMat.color.setHex(lv.helmet);
    }

    return {
      root: root,
      bodyGroup: bodyGroup,
      helmetGroup: helmetGroup,
      steeringWheel: steeringWheel,
      wheelHubGroups: wheelHubGroups,
      wheelSteerPivots: wheelSteerPivots,
      wheelSpinGroups: wheelSpinGroups,
      brakeLightMat: brakeLightMat,
      brakeDiscMat: brakeDiscMat,
      tireTreadMat: tireTreadMat,
      setLivery: setLivery
    };
  }

  window.ApexCar = {
    createFormulaCar: createFormulaCar,
    LIVERIES: LIVERIES
  };
})();
