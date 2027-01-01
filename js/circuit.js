(function () {
  'use strict';

  function createSeededRandom(seed) {
    var s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function safeTex(fn, fallbackArg) {
    try {
      if (typeof fn === 'function') return fn(fallbackArg);
    } catch (_) {}
    return null;
  }

  function mergeColoredGeometries(parts) {
    var totalVerts = 0;
    var converted = parts.map(function (part) {
      var g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      totalVerts += g.attributes.position.count;
      return { g: g, color: new THREE.Color(part.color) };
    });

    var pos = new Float32Array(totalVerts * 3);
    var norm = new Float32Array(totalVerts * 3);
    var col = new Float32Array(totalVerts * 3);
    var offset = 0;

    converted.forEach(function (item) {
      var p = item.g.attributes.position.array;
      var n = item.g.attributes.normal.array;
      var count = item.g.attributes.position.count;
      pos.set(p, offset * 3);
      norm.set(n, offset * 3);
      for (var i = 0; i < count; i++) {
        col[(offset + i) * 3] = item.color.r;
        col[(offset + i) * 3 + 1] = item.color.g;
        col[(offset + i) * 3 + 2] = item.color.b;
      }
      offset += count;
      item.g.dispose();
    });

    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  }

  function createPineTreeGeometry() {
    var trunk = new THREE.CylinderGeometry(0.28, 0.44, 3.6, 5);
    trunk.translate(0, 1.8, 0);
    var tier1 = new THREE.ConeGeometry(3.2, 6.2, 6);
    tier1.translate(0, 5.2, 0);
    var tier2 = new THREE.ConeGeometry(2.3, 5.2, 6);
    tier2.translate(0, 8.4, 0);
    var tier3 = new THREE.ConeGeometry(1.3, 3.6, 5);
    tier3.translate(0, 11.2, 0);
    return mergeColoredGeometries([
      { geo: trunk, color: 0x5c3e2f },
      { geo: tier1, color: 0x1e4d26 },
      { geo: tier2, color: 0x2a6632 },
      { geo: tier3, color: 0x3b7d3e }
    ]);
  }

  function createBroadleafTreeGeometry() {
    var trunk = new THREE.CylinderGeometry(0.32, 0.50, 4.4, 5);
    trunk.translate(0, 2.2, 0);
    var crown1 = new THREE.DodecahedronGeometry(3.1, 0);
    crown1.scale(1.15, 0.92, 1.08);
    crown1.translate(0, 6.4, 0);
    var crown2 = new THREE.DodecahedronGeometry(2.1, 0);
    crown2.translate(1.3, 7.6, 0.5);
    return mergeColoredGeometries([
      { geo: trunk, color: 0x593d2d },
      { geo: crown1, color: 0x2c662d },
      { geo: crown2, color: 0x3f7d36 }
    ]);
  }

  function createSkyDome() {
    var radius = 820;
    var geo = new THREE.SphereGeometry(radius, 24, 16);
    var pos = geo.attributes.position;
    var colors = new Float32Array(pos.count * 3);
    var topColor = new THREE.Color(0x1f599e);
    var midColor = new THREE.Color(0x5c96cc);
    var horizonColor = new THREE.Color(0xb4cde2);
    var groundTint = new THREE.Color(0x32552d);
    var tmp = new THREE.Color();

    for (var i = 0; i < pos.count; i++) {
      var y = pos.getY(i) / radius;
      if (y >= 0.25) {
        tmp.copy(midColor).lerp(topColor, Math.min(1, (y - 0.25) / 0.75));
      } else if (y >= 0) {
        tmp.copy(horizonColor).lerp(midColor, y / 0.25);
      } else {
        tmp.copy(horizonColor).lerp(groundTint, Math.min(1, -y * 4));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    var mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    var dome = new THREE.Mesh(geo, mat);
    dome.renderOrder = -10;
    return dome;
  }

  function buildRibbonGeometry(samples, leftOffset, rightOffset, yHeight, uvScaleV) {
    var n = samples.length;
    var positions = new Float32Array((n + 1) * 2 * 3);
    var normals = new Float32Array((n + 1) * 2 * 3);
    var uvs = new Float32Array((n + 1) * 2 * 2);
    var indices = new Uint32Array(n * 6);

    for (var i = 0; i <= n; i++) {
      var smp = samples[i % n];
      var lx = smp.x + smp.nx * leftOffset;
      var lz = smp.z + smp.nz * leftOffset;
      var rx = smp.x + smp.nx * rightOffset;
      var rz = smp.z + smp.nz * rightOffset;

      var vIdx = i * 2;
      positions[vIdx * 3] = lx;
      positions[vIdx * 3 + 1] = yHeight;
      positions[vIdx * 3 + 2] = lz;

      positions[(vIdx + 1) * 3] = rx;
      positions[(vIdx + 1) * 3 + 1] = yHeight;
      positions[(vIdx + 1) * 3 + 2] = rz;

      normals[vIdx * 3] = 0;
      normals[vIdx * 3 + 1] = 1;
      normals[vIdx * 3 + 2] = 0;
      normals[(vIdx + 1) * 3] = 0;
      normals[(vIdx + 1) * 3 + 1] = 1;
      normals[(vIdx + 1) * 3 + 2] = 0;

      var vCoord = (i === n ? smp.totalLength : smp.dist) / (uvScaleV || 16);
      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = vCoord;
      uvs[(vIdx + 1) * 2] = 1;
      uvs[(vIdx + 1) * 2 + 1] = vCoord;
    }

    for (var j = 0; j < n; j++) {
      var a = j * 2;
      var b = a + 1;
      var c = a + 2;
      var d = a + 3;
      var k = j * 6;
      indices[k] = a;
      indices[k + 1] = b;
      indices[k + 2] = c;
      indices[k + 3] = b;
      indices[k + 4] = d;
      indices[k + 5] = c;
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    return geo;
  }

  function buildWallGeometry(samples, offset, baseY, height, uvScaleV) {
    var n = samples.length;
    var positions = new Float32Array((n + 1) * 2 * 3);
    var uvs = new Float32Array((n + 1) * 2 * 2);
    var indices = new Uint32Array(n * 6);

    for (var i = 0; i <= n; i++) {
      var smp = samples[i % n];
      var x = smp.x + smp.nx * offset;
      var z = smp.z + smp.nz * offset;
      var vIdx = i * 2;

      positions[vIdx * 3] = x;
      positions[vIdx * 3 + 1] = baseY;
      positions[vIdx * 3 + 2] = z;

      positions[(vIdx + 1) * 3] = x;
      positions[(vIdx + 1) * 3 + 1] = baseY + height;
      positions[(vIdx + 1) * 3 + 2] = z;

      var uCoord = (i === n ? smp.totalLength : smp.dist) / (uvScaleV || 16);
      uvs[vIdx * 2] = uCoord;
      uvs[vIdx * 2 + 1] = 0;
      uvs[(vIdx + 1) * 2] = uCoord;
      uvs[(vIdx + 1) * 2 + 1] = 1;
    }

    for (var j = 0; j < n; j++) {
      var a = j * 2;
      var b = a + 1;
      var c = a + 2;
      var d = a + 3;
      var k = j * 6;
      indices[k] = a;
      indices[k + 1] = c;
      indices[k + 2] = b;
      indices[k + 3] = b;
      indices[k + 4] = c;
      indices[k + 5] = d;
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    return geo;
  }

  function buildKerbRibbon(samples, side, innerEdge, width, yHeight, kerbMaps) {
    var group = new THREE.Group();
    var kerbMat = new THREE.MeshStandardMaterial({
      color: kerbMaps && kerbMaps.map ? 0xffffff : 0xd91b14,
      map: (kerbMaps && kerbMaps.map) || null,
      normalMap: (kerbMaps && kerbMaps.normalMap) || null,
      roughness: 0.62,
      metalness: 0.04,
      side: THREE.FrontSide,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    var n = samples.length;
    var activeRun = [];
    function flushRun() {
      if (activeRun.length < 3) {
        activeRun = [];
        return;
      }
      var len = activeRun.length;
      var pos = new Float32Array(len * 2 * 3);
      var uv = new Float32Array(len * 2 * 2);
      var norm = new Float32Array(len * 2 * 3);
      var idx = new Uint32Array((len - 1) * 6);
      var distAccum = 0;

      // Keep left edge at (v) and right edge at (v+1) so both sides wind CCW facing +Y
      var leftEdge = side < 0 ? -(innerEdge + width) : innerEdge;
      var rightEdge = side < 0 ? -innerEdge : innerEdge + width;

      for (var i = 0; i < len; i++) {
        var s = activeRun[i];
        if (i > 0) {
          distAccum += Math.hypot(s.x - activeRun[i - 1].x, s.z - activeRun[i - 1].z);
        }
        var x1 = s.x + s.nx * leftEdge;
        var z1 = s.z + s.nz * leftEdge;
        var x2 = s.x + s.nx * rightEdge;
        var z2 = s.z + s.nz * rightEdge;
        var v = i * 2;
        pos[v * 3] = x1;
        pos[v * 3 + 1] = yHeight;
        pos[v * 3 + 2] = z1;
        pos[(v + 1) * 3] = x2;
        pos[(v + 1) * 3 + 1] = yHeight;
        pos[(v + 1) * 3 + 2] = z2;

        norm[v * 3 + 1] = 1;
        norm[(v + 1) * 3 + 1] = 1;

        uv[v * 2] = side < 0 ? 1 : 0;
        uv[v * 2 + 1] = distAccum / 3.4;
        uv[(v + 1) * 2] = side < 0 ? 0 : 1;
        uv[(v + 1) * 2 + 1] = distAccum / 3.4;
      }

      for (var j = 0; j < len - 1; j++) {
        var a = j * 2;
        var k = j * 6;
        idx[k] = a;
        idx[k + 1] = a + 1;
        idx[k + 2] = a + 2;
        idx[k + 3] = a + 1;
        idx[k + 4] = a + 3;
        idx[k + 5] = a + 2;
      }

      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      var mesh = new THREE.Mesh(geo, kerbMat);
      mesh.receiveShadow = true;
      mesh.renderOrder = 3;
      group.add(mesh);
      activeRun = [];
    }

    for (var i = 0; i < n; i++) {
      var smp = samples[i];
      var isTurn = Math.abs(smp.curvature) > 0.0042;
      if (isTurn) activeRun.push(smp);
      else flushRun();
    }
    flushRun();
    return group;
  }

  function createCircuit(scene, maxAniso, options) {
    options = options || {};
    var supportsInstancing = options.supportsInstancing !== false;
    var isSoftwareGl = !!options.isSoftwareGl;
    var useExternalSky = !!options.useExternalSky;

    var root = new THREE.Group();
    root.name = 'grand_prix_circuit';
    scene.add(root);

    if (!useExternalSky) {
      root.add(createSkyDome());
    }

    var T = window.ApexTextures || {};
    var trackHalfWidth = 8.4;
    var barrierOffset = 13.6;

    // Preserved Grand Prix layout
    var controlPoints = [
      new THREE.Vector3(0, 0, 120),
      new THREE.Vector3(0, 0, 30),
      new THREE.Vector3(0, 0, -60),
      new THREE.Vector3(0, 0, -155),
      new THREE.Vector3(14, 0, -225),
      new THREE.Vector3(68, 0, -264),
      new THREE.Vector3(130, 0, -238),
      new THREE.Vector3(168, 0, -176),
      new THREE.Vector3(222, 0, -152),
      new THREE.Vector3(266, 0, -98),
      new THREE.Vector3(276, 0, -20),
      new THREE.Vector3(244, 0, 48),
      new THREE.Vector3(192, 0, 84),
      new THREE.Vector3(162, 0, 128),
      new THREE.Vector3(186, 0, 202),
      new THREE.Vector3(150, 0, 258),
      new THREE.Vector3(82, 0, 276),
      new THREE.Vector3(24, 0, 240),
      new THREE.Vector3(2, 0, 184)
    ];

    var curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal', 0.5);
    var totalLength = curve.getLength();
    var numSamples = 520;
    var samples = [];
    var accum = 0;

    for (var i = 0; i < numSamples; i++) {
      var t = i / numSamples;
      var p = curve.getPointAt(t);
      var tan = curve.getTangentAt(t).normalize();
      var nx = -tan.z;
      var nz = tan.x;
      if (i > 0) {
        accum += Math.hypot(p.x - samples[i - 1].x, p.z - samples[i - 1].z);
      }
      samples.push({
        index: i,
        t: t,
        x: p.x,
        z: p.z,
        tx: tan.x,
        tz: tan.z,
        nx: nx,
        nz: nz,
        dist: accum,
        totalLength: totalLength,
        curvature: 0
      });
    }

    for (var ci = 0; ci < numSamples; ci++) {
      var prev = samples[(ci - 3 + numSamples) % numSamples];
      var next = samples[(ci + 3) % numSamples];
      var dx1 = samples[ci].tx;
      var dz1 = samples[ci].tz;
      var anglePrev = Math.atan2(prev.tx, prev.tz);
      var angleNext = Math.atan2(next.tx, next.tz);
      var dAngle = angleNext - anglePrev;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      var ds = Math.max(1, (totalLength / numSamples) * 6);
      samples[ci].curvature = dAngle / ds;
      samples[ci].angle = Math.atan2(-dx1, -dz1);
    }

    // Strict non-overlapping vertical terrain hierarchy (eliminates z-fighting permanently)
    var GRASS_Y = -0.26;
    var GRAVEL_Y = -0.08;
    var ASPHALT_Y = 0.00;
    var KERB_Y = 0.035;

    // 1. GRASS TERRAIN WITH NORMAL MAP
    var grassMaps = safeTex(T.createGrassMaps, maxAniso) || { map: safeTex(T.createGrassTexture, maxAniso) };
    var groundGeo = new THREE.PlaneGeometry(1800, 1800);
    groundGeo.rotateX(-Math.PI / 2);
    var groundMat = new THREE.MeshStandardMaterial({
      color: grassMaps.map ? 0xffffff : 0x3b6e34,
      map: grassMaps.map || null,
      normalMap: (!isSoftwareGl && grassMaps.normalMap) || null,
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.FrontSide,
      depthWrite: true
    });
    if (groundMat.normalMap) groundMat.normalScale = new THREE.Vector2(0.7, 0.7);
    var ground = new THREE.Mesh(groundGeo, groundMat);
    ground.name = 'terrain_grass';
    ground.position.y = GRASS_Y;
    ground.renderOrder = 0;
    ground.receiveShadow = true;
    root.add(ground);

    // Soft distant foothills outside track perimeter (hidden once pine_forest.glb loads)
    var oldHillsGroup = new THREE.Group();
    oldHillsGroup.name = 'placeholder_hills';
    var hillMat = new THREE.MeshStandardMaterial({ color: 0x2c522b, roughness: 0.96, metalness: 0 });
    var hillRng = createSeededRandom(77);
    for (var h = 0; h < 22; h++) {
      var ha = (h / 22) * Math.PI * 2 + hillRng() * 0.14;
      var hr = 390 + hillRng() * 115;
      var hSize = 85 + hillRng() * 95;
      var hHeight = 20 + hillRng() * 34;
      var hill = new THREE.Mesh(new THREE.ConeGeometry(hSize, hHeight, 8), hillMat);
      hill.position.set(115 + Math.cos(ha) * hr, hHeight * 0.32 - 5.5, 10 + Math.sin(ha) * hr);
      hill.scale.set(1.55, 1, 1.0 + hillRng() * 0.55);
      hill.rotation.y = hillRng() * Math.PI;
      oldHillsGroup.add(hill);
    }
    root.add(oldHillsGroup);

    // 2. GRAVEL / SAND RUNOFF — strictly left & right strips OUTSIDE asphalt edges
    var gravelMaps = safeTex(T.createGravelMaps, maxAniso) || { map: safeTex(T.createGravelTexture, maxAniso) };
    var gravelMat = new THREE.MeshStandardMaterial({
      color: gravelMaps.map ? 0xffffff : 0xb4a58d,
      map: gravelMaps.map || null,
      normalMap: (!isSoftwareGl && gravelMaps.normalMap) || null,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.FrontSide,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    });
    if (gravelMat.normalMap) gravelMat.normalScale = new THREE.Vector2(0.85, 0.85);

    var gravelLeftMesh = new THREE.Mesh(
      buildRibbonGeometry(samples, -barrierOffset, -trackHalfWidth, GRAVEL_Y, 12),
      gravelMat
    );
    gravelLeftMesh.name = 'terrain_gravel_left';
    gravelLeftMesh.renderOrder = 1;
    gravelLeftMesh.receiveShadow = true;
    root.add(gravelLeftMesh);

    var gravelRightMesh = new THREE.Mesh(
      buildRibbonGeometry(samples, trackHalfWidth, barrierOffset, GRAVEL_Y, 12),
      gravelMat
    );
    gravelRightMesh.name = 'terrain_gravel_right';
    gravelRightMesh.renderOrder = 1;
    gravelRightMesh.receiveShadow = true;
    root.add(gravelRightMesh);

    // 3. ASPHALT RACING SURFACE WITH PBR NORMAL & ROUGHNESS MAPS
    var asphaltMaps = safeTex(T.createAsphaltMaps, maxAniso) || { map: safeTex(T.createAsphaltTexture, maxAniso) };
    var roadGeo = buildRibbonGeometry(samples, -trackHalfWidth, trackHalfWidth, ASPHALT_Y, 18);
    var roadMat = new THREE.MeshStandardMaterial({
      color: asphaltMaps.map ? 0xffffff : 0x353942,
      map: asphaltMaps.map || null,
      normalMap: (!isSoftwareGl && asphaltMaps.normalMap) || null,
      roughnessMap: (!isSoftwareGl && asphaltMaps.roughnessMap) || null,
      roughness: 0.86,
      metalness: 0.08,
      envMapIntensity: 0.72,
      side: THREE.FrontSide,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    if (roadMat.normalMap) roadMat.normalScale = new THREE.Vector2(0.75, 0.75);
    var roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.name = 'track_asphalt';
    roadMesh.renderOrder = 2;
    roadMesh.receiveShadow = true;
    root.add(roadMesh);

    // 4. RACING KERBS WITH NORMAL MAP
    var kerbMaps = safeTex(T.createKerbMaps, maxAniso) || { map: safeTex(T.createKerbTexture, maxAniso) };
    root.add(buildKerbRibbon(samples, -1, trackHalfWidth - 0.15, 1.35, KERB_Y, kerbMaps));
    root.add(buildKerbRibbon(samples, 1, trackHalfWidth - 0.15, 1.35, KERB_Y, kerbMaps));

    // 5. SAFETY BARRIERS (embedded into GRASS_Y)
    var barrierTex = safeTex(T.createBarrierTexture, maxAniso);
    var barrierMat = new THREE.MeshStandardMaterial({
      color: barrierTex ? 0xffffff : 0xd0d4dc,
      map: barrierTex,
      roughness: 0.58,
      metalness: 0.22,
      side: THREE.DoubleSide
    });
    var wallHeight = 1.28 - GRASS_Y;
    var wallL = new THREE.Mesh(buildWallGeometry(samples, -barrierOffset, GRASS_Y, wallHeight, 18), barrierMat);
    wallL.receiveShadow = true;
    root.add(wallL);

    var wallR = new THREE.Mesh(buildWallGeometry(samples, barrierOffset, GRASS_Y, wallHeight, 18), barrierMat);
    wallR.receiveShadow = true;
    root.add(wallR);

    // Catch-fence posts
    var postGeo = new THREE.BoxGeometry(0.14, 2.5, 0.14);
    var postMat = new THREE.MeshStandardMaterial({ color: 0x8a929e, metalness: 0.72, roughness: 0.35 });
    if (supportsInstancing && typeof THREE.InstancedMesh === 'function') {
      var postCount = Math.floor(numSamples / 4) * 2;
      var posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
      var dummy = new THREE.Object3D();
      var pIdx = 0;
      for (var pi = 0; pi < numSamples; pi += 4) {
        if (pIdx + 1 >= postCount) break;
        var ps = samples[pi];
        [-1, 1].forEach(function (side) {
          dummy.position.set(ps.x + ps.nx * side * (barrierOffset + 0.16), 1.15, ps.z + ps.nz * side * (barrierOffset + 0.16));
          dummy.rotation.set(0, ps.angle, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          posts.setMatrixAt(pIdx++, dummy.matrix);
        });
      }
      posts.instanceMatrix.needsUpdate = true;
      root.add(posts);
    }

    // Trackside sponsor boards placed around high-visibility sections
    if (T.createSponsorBoardTexture) {
      var boardConfigs = [
        { label: 'APEX GP', bg: '#11161f', acc: '#d11210', tx: '#f2f5f8' },
        { label: 'CHRONO', bg: '#e2e6ec', acc: '#0d3b8e', tx: '#11161f' },
        { label: 'AERO TECH', bg: '#0c2340', acc: '#00b4d8', tx: '#f2f5f8' },
        { label: 'VORTEX', bg: '#1e1b18', acc: '#f46d12', tx: '#f7f1e3' }
      ];
      var boardMats = boardConfigs.map(function (cfg) {
        var tex = safeTex(function () {
          return T.createSponsorBoardTexture(cfg.label, cfg.bg, cfg.acc, cfg.tx, maxAniso);
        });
        return new THREE.MeshStandardMaterial({
          color: tex ? 0xffffff : 0x1a1f28,
          map: tex,
          roughness: 0.45,
          metalness: 0.15
        });
      });
      var boardGeo = new THREE.BoxGeometry(0.25, 1.45, 7.6);
      for (var bi = 18; bi < numSamples; bi += 26) {
        var bs = samples[bi];
        var bSide = Math.abs(bs.curvature) > 0.004 ? (bs.curvature > 0 ? -1 : 1) : ((bi / 26) % 2 === 0 ? -1 : 1);
        var bm = new THREE.Mesh(boardGeo, boardMats[(bi / 26) % boardMats.length]);
        bm.position.set(
          bs.x + bs.nx * bSide * (barrierOffset + 1.0),
          1.95,
          bs.z + bs.nz * bSide * (barrierOffset + 1.0)
        );
        bm.rotation.y = bs.angle;
        root.add(bm);
      }
    }

    // Floodlight masts flanking the main straight & Turn 1
    var mastMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, metalness: 0.72, roughness: 0.32 });
    var lampMat = new THREE.MeshStandardMaterial({
      color: 0xe8eff8,
      emissive: 0xfff0d4,
      emissiveIntensity: 0.65,
      roughness: 0.2
    });
    [[-19, -78], [-19, 82], [48, -95], [48, 70], [45, -246], [122, -280]].forEach(function (mp) {
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.38, 17, 6), mastMat);
      mast.position.set(mp[0], 8.5 + GRASS_Y, mp[1]);
      root.add(mast);
      var head = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 0.7), mastMat);
      head.position.set(mp[0], 17.0 + GRASS_Y, mp[1]);
      head.lookAt(0, 2, mp[1]);
      root.add(head);
      var bulb = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.72), lampMat);
      bulb.position.set(mp[0], 17.0 + GRASS_Y, mp[1]);
      bulb.lookAt(0, 2, mp[1]);
      bulb.translateZ(0.38);
      root.add(bulb);
    });

    // 6. START/FINISH LINE, GRID BOXES & STARTING LIGHTS GANTRY
    var finishIdx = 0;
    var bestD = Infinity;
    for (var fi = 0; fi < numSamples; fi++) {
      var d0 = Math.hypot(samples[fi].x, samples[fi].z);
      if (d0 < bestD) {
        bestD = d0;
        finishIdx = fi;
      }
    }
    var sf = samples[finishIdx];
    var finishT = sf.t;

    var startTex = safeTex(T.createStartLineTexture, maxAniso);
    var startLine = new THREE.Mesh(
      new THREE.PlaneGeometry(trackHalfWidth * 2, 7.2).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: startTex ? 0xffffff : 0xf4f6f8,
        map: startTex,
        roughness: 0.72,
        side: THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      })
    );
    startLine.position.set(sf.x, ASPHALT_Y + 0.048, sf.z);
    startLine.rotation.y = sf.angle;
    startLine.renderOrder = 4;
    startLine.receiveShadow = true;
    root.add(startLine);

    var gridBoxMat = new THREE.MeshBasicMaterial({
      color: 0xe6ebf0,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });
    for (var g = 0; g < 4; g++) {
      var gx = g % 2 === 0 ? -3.4 : 3.4;
      var gz = 10 + g * 8.5;
      var bracket = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.35).rotateX(-Math.PI / 2), gridBoxMat);
      bracket.position.set(gx, ASPHALT_Y + 0.042, gz);
      bracket.renderOrder = 4;
      root.add(bracket);
      var bl = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.2).rotateX(-Math.PI / 2), gridBoxMat);
      bl.position.set(gx - 1.2, ASPHALT_Y + 0.042, gz + 1.5);
      bl.renderOrder = 4;
      root.add(bl);
      var br = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.2).rotateX(-Math.PI / 2), gridBoxMat);
      br.position.set(gx + 1.2, ASPHALT_Y + 0.042, gz + 1.5);
      br.renderOrder = 4;
      root.add(br);
    }

    var gantry = new THREE.Group();
    gantry.position.set(sf.x, 0, sf.z);
    gantry.rotation.y = sf.angle;
    var pillarMat = new THREE.MeshStandardMaterial({ color: 0x262d38, metalness: 0.65, roughness: 0.34 });
    [-11.8, 11.8].forEach(function (px) {
      var p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.6, 1.4), pillarMat);
      p.position.set(px, 4.3, 0);
      gantry.add(p);
    });
    var crossBar = new THREE.Mesh(new THREE.BoxGeometry(25.0, 1.65, 2.1), new THREE.MeshStandardMaterial({ color: 0x161b23, roughness: 0.38 }));
    crossBar.position.set(0, 8.2, 0);
    gantry.add(crossBar);
    var accentStrip = new THREE.Mesh(new THREE.BoxGeometry(25.1, 0.34, 2.2), new THREE.MeshStandardMaterial({ color: 0xd91210, roughness: 0.28 }));
    accentStrip.position.set(0, 9.0, 0);
    gantry.add(accentStrip);

    var gantryLightMats = [];
    for (var l = 0; l < 5; l++) {
      var pod = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.65, 0.45), new THREE.MeshStandardMaterial({ color: 0x0b0d12 }));
      pod.position.set(-4.2 + l * 2.1, 6.8, 0.6);
      gantry.add(pod);
      var lMat = new THREE.MeshStandardMaterial({
        color: 0x2a0808,
        emissive: 0xff1100,
        emissiveIntensity: 0.0,
        roughness: 0.2
      });
      gantryLightMats.push(lMat);
      var bulb1 = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), lMat);
      bulb1.position.set(-4.2 + l * 2.1, 7.12, 0.85);
      gantry.add(bulb1);
      var bulb2 = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), lMat);
      bulb2.position.set(-4.2 + l * 2.1, 6.42, 0.85);
      gantry.add(bulb2);
    }
    root.add(gantry);

    // 7. PIT LANE, GARAGES, RACE CONTROL TOWER & GRANDSTANDS WITH INSTANCED SPECTATORS
    var pitTex = safeTex(T.createPitAsphaltTexture, maxAniso);
    var pitRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(11.5, 220).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: pitTex ? 0xffffff : 0x3b4048,
        map: pitTex,
        roughness: 0.82,
        side: THREE.FrontSide,
        depthWrite: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      })
    );
    pitRoad.name = 'pit_lane_asphalt';
    pitRoad.position.set(20.5, ASPHALT_Y, 0);
    pitRoad.renderOrder = 2;
    pitRoad.receiveShadow = true;
    root.add(pitRoad);

    var pitWallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1.45, 200),
      new THREE.MeshStandardMaterial({ color: 0xd0d5dc, roughness: 0.58 })
    );
    pitWallMesh.position.set(14.3, 0.46, 0);
    root.add(pitWallMesh);

    var garageStripeColors = ['#c81210', '#0c3c94', '#e36310', '#046b51', '#cdd4de'];
    for (var b = 0; b < 5; b++) {
      var facade = safeTex(function () {
        return T.createBuildingFacadeTexture('#ccd2dc', garageStripeColors[b]);
      });
      var wallMat = new THREE.MeshStandardMaterial({
        color: facade ? 0xffffff : 0xccd2dc,
        map: facade,
        roughness: 0.62,
        metalness: 0.12
      });
      var garage = new THREE.Mesh(
        new THREE.BoxGeometry(16, 10.5, 36),
        [
          wallMat,
          wallMat,
          new THREE.MeshStandardMaterial({ color: 0x3b414d, roughness: 0.8 }),
          new THREE.MeshStandardMaterial({ color: 0x262a33 }),
          new THREE.MeshStandardMaterial({ color: 0xd5dbe3, roughness: 0.68 }),
          new THREE.MeshStandardMaterial({ color: 0xd5dbe3, roughness: 0.68 })
        ]
      );
      garage.position.set(35.5, 5.25 + GRASS_Y, -72 + b * 37);
      garage.receiveShadow = true;
      root.add(garage);

      var awning = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.45, 34),
        new THREE.MeshStandardMaterial({ color: 0x1c222b, metalness: 0.55, roughness: 0.42 })
      );
      awning.position.set(26.5, 4.9, -72 + b * 37);
      root.add(awning);

      // Pit-wall telemetry booth perch
      var booth = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 2.2, 5.8),
        new THREE.MeshStandardMaterial({ color: 0x1e2530, metalness: 0.45, roughness: 0.4 })
      );
      booth.position.set(14.5, 1.9, -62 + b * 32);
      root.add(booth);
    }

    // Race control tower (reflective glass catches PMREM sky!)
    var tower = new THREE.Group();
    tower.position.set(35, GRASS_Y, -114);
    var tCore = new THREE.Mesh(new THREE.BoxGeometry(11, 22, 13), new THREE.MeshStandardMaterial({ color: 0xe0e4eb, roughness: 0.58 }));
    tCore.position.y = 11;
    tower.add(tCore);
    var tGlass = new THREE.Mesh(new THREE.BoxGeometry(14, 5.6, 16), new THREE.MeshStandardMaterial({
      color: 0x1f4568,
      metalness: 0.90,
      roughness: 0.08,
      envMapIntensity: 1.7
    }));
    tGlass.position.y = 22.8;
    tower.add(tGlass);
    var tCap = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 18), new THREE.MeshStandardMaterial({ color: 0xd11210, roughness: 0.34 }));
    tCap.position.y = 26.2;
    tower.add(tCap);
    root.add(tower);

    // Main grandstand
    var stand = new THREE.Group();
    stand.position.set(-28, GRASS_Y, 0);
    var tierMat1 = new THREE.MeshStandardMaterial({ color: 0x242f3e, roughness: 0.80 });
    var tierMat2 = new THREE.MeshStandardMaterial({ color: 0xd0d6e0, roughness: 0.72 });
    for (var tier = 0; tier < 6; tier++) {
      var seatBlock = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 165), tier % 2 === 0 ? tierMat1 : tierMat2);
      seatBlock.position.set(-tier * 2.2, 1.0 + tier * 1.65, 0);
      stand.add(seatBlock);
    }
    var canopy = new THREE.Mesh(
      new THREE.BoxGeometry(19, 0.8, 174),
      new THREE.MeshStandardMaterial({ color: 0xd0d7e2, roughness: 0.52 })
    );
    canopy.position.set(-6.5, 14.5, 0);
    canopy.rotation.z = -0.14;
    stand.add(canopy);
    for (var sp = -78; sp <= 78; sp += 26) {
      var col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 15.6, 8), pillarMat);
      col.position.set(-14.5, 7.8, sp);
      stand.add(col);
    }
    root.add(stand);

    // Secondary corner grandstand
    var t1Stand = new THREE.Mesh(new THREE.BoxGeometry(58, 9.5, 16), new THREE.MeshStandardMaterial({ color: 0x2a3342, roughness: 0.78 }));
    t1Stand.position.set(78, 4.75 + GRASS_Y, -296);
    root.add(t1Stand);
    var t1Roof = new THREE.Mesh(new THREE.BoxGeometry(62, 0.8, 20), new THREE.MeshStandardMaterial({ color: 0xd11210, roughness: 0.42 }));
    t1Roof.position.set(78, 11.2 + GRASS_Y, -296);
    root.add(t1Roof);

    // Instanced animated spectators filling Main Grandstand tiers
    var spectatorsMesh = null;
    var spectatorBaseData = [];
    if (supportsInstancing && typeof THREE.InstancedMesh === 'function') {
      var fanGeo = mergeColoredGeometries([
        { geo: new THREE.BoxGeometry(0.48, 0.92, 0.36).translate(0, 0.46, 0), color: 0xffffff },
        { geo: new THREE.SphereGeometry(0.20, 6, 5).translate(0, 1.12, 0), color: 0xe6c1a0 }
      ]);
      var fanMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0 });
      var fanRng = createSeededRandom(3344);
      var fanColors = [0xd11210, 0xe8edf2, 0x0c3c94, 0xf2bf00, 0x0096d6, 0xf46d12, 0x046b51, 0x2b323d];
      var fanPositions = [];
      for (var stTier = 0; stTier < 6; stTier++) {
        for (var fz = -76; fz <= 76; fz += 2.3) {
          if (fanRng() < 0.14) continue;
          fanPositions.push({
            x: -28 - stTier * 2.2 + 0.72 + (fanRng() - 0.5) * 0.25,
            y: GRASS_Y + 1.9 + stTier * 1.65,
            z: fz + (fanRng() - 0.5) * 0.6,
            phase: fanRng() * Math.PI * 2,
            col: fanColors[Math.floor(fanRng() * fanColors.length)]
          });
        }
      }
      spectatorsMesh = new THREE.InstancedMesh(fanGeo, fanMat, fanPositions.length);
      var fanDummy = new THREE.Object3D();
      var fanColor = new THREE.Color();
      for (var fi2 = 0; fi2 < fanPositions.length; fi2++) {
        var fp = fanPositions[fi2];
        fanDummy.position.set(fp.x, fp.y, fp.z);
        fanDummy.rotation.set(0, Math.PI * 0.5, 0);
        fanDummy.scale.set(1, 1, 1);
        fanDummy.updateMatrix();
        spectatorsMesh.setMatrixAt(fi2, fanDummy.matrix);
        fanColor.setHex(fp.col);
        spectatorsMesh.setColorAt(fi2, fanColor);
        spectatorBaseData.push(fp);
      }
      spectatorsMesh.instanceMatrix.needsUpdate = true;
      if (spectatorsMesh.instanceColor) spectatorsMesh.instanceColor.needsUpdate = true;
      root.add(spectatorsMesh);
    }

    // 8. DENSE GPU-INSTANCED FORESTS (scales dynamically up to 23,000 trees with zero geometry rebuild!)
    var treeRng = createSeededRandom(2026);
    var maxPoolTrees = (supportsInstancing && !isSoftwareGl) ? 23000 : (supportsInstancing ? 420 : 48);
    var pineList = [];
    var broadList = [];

    // Fast grid spatial hash accelerates safe track-clearance checks for 23,000 trees!
    var cellSize = 24;
    var blockedGrid = Object.create(null);
    function markBlocked(x, z, radius) {
      var minCx = Math.floor((x - radius) / cellSize);
      var maxCx = Math.floor((x + radius) / cellSize);
      var minCz = Math.floor((z - radius) / cellSize);
      var maxCz = Math.floor((z + radius) / cellSize);
      for (var cx = minCx; cx <= maxCx; cx++) {
        for (var cz = minCz; cz <= maxCz; cz++) {
          blockedGrid[cx + ',' + cz] = 1;
        }
      }
    }
    for (var tk = 0; tk < numSamples; tk += 1) {
      markBlocked(samples[tk].x, samples[tk].z, 23);
    }

    function isTreeSpotSafe(tx, tz) {
      if (tx > -52 && tx < 58 && tz > -148 && tz < 148) return false;
      if (tx > 38 && tx < 118 && tz > -320 && tz < -270) return false;
      var cx = Math.floor(tx / cellSize);
      var cz = Math.floor(tz / cellSize);
      if (blockedGrid[cx + ',' + cz]) return false;
      return true;
    }

    var attempts = 0;
    var maxAttempts = maxPoolTrees * 2 + 800;
    while (pineList.length + broadList.length < maxPoolTrees && attempts < maxAttempts) {
      attempts++;
      var angle = treeRng() * Math.PI * 2;
      // Distribute naturally from circuit infield out into dense surrounding forest valley
      var u = treeRng();
      var rad = 28 + Math.pow(u, 0.72) * 410;
      var tx = 115 + Math.cos(angle) * rad;
      var tz = 10 + Math.sin(angle) * rad;
      if (!isTreeSpotSafe(tx, tz)) continue;

      var entry = {
        x: tx,
        z: tz,
        s: 0.78 + treeRng() * 1.12,
        rot: treeRng() * Math.PI * 2,
        tint: 0.78 + treeRng() * 0.42
      };
      if (treeRng() < 0.62) pineList.push(entry);
      else broadList.push(entry);
    }

    var pineInst = null;
    var broadInst = null;
    var treeTotalCapacity = pineList.length + broadList.length;

    if (supportsInstancing && typeof THREE.InstancedMesh === 'function') {
      var treeMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.89,
        metalness: 0.0
      });
      var pineGeo = createPineTreeGeometry();
      var broadGeo = createBroadleafTreeGeometry();
      var tDummy = new THREE.Object3D();
      var tCol = new THREE.Color();

      if (pineList.length > 0) {
        pineInst = new THREE.InstancedMesh(pineGeo, treeMat, pineList.length);
        for (var pni = 0; pni < pineList.length; pni++) {
          var pp = pineList[pni];
          tDummy.position.set(pp.x, GRASS_Y, pp.z);
          tDummy.rotation.set(0, pp.rot, 0);
          tDummy.scale.set(pp.s, pp.s * (0.9 + (pni % 5) * 0.06), pp.s);
          tDummy.updateMatrix();
          pineInst.setMatrixAt(pni, tDummy.matrix);
          tCol.setRGB(pp.tint * 0.92, pp.tint * 1.0, pp.tint * 0.90);
          pineInst.setColorAt(pni, tCol);
        }
        pineInst.instanceMatrix.needsUpdate = true;
        if (pineInst.instanceColor) pineInst.instanceColor.needsUpdate = true;
        root.add(pineInst);
      }

      if (broadList.length > 0) {
        broadInst = new THREE.InstancedMesh(broadGeo, treeMat, broadList.length);
        for (var bri = 0; bri < broadList.length; bri++) {
          var bp = broadList[bri];
          tDummy.position.set(bp.x, GRASS_Y, bp.z);
          tDummy.rotation.set(0, bp.rot, 0);
          tDummy.scale.set(bp.s, bp.s, bp.s);
          tDummy.updateMatrix();
          broadInst.setMatrixAt(bri, tDummy.matrix);
          var warm = (bri % 7 === 0) ? 1.12 : 0.96;
          tCol.setRGB(bp.tint * warm, bp.tint * 0.98, bp.tint * 0.84);
          broadInst.setColorAt(bri, tCol);
        }
        broadInst.instanceMatrix.needsUpdate = true;
        if (broadInst.instanceColor) broadInst.instanceColor.needsUpdate = true;
        root.add(broadInst);
      }
    } else {
      // Non-instanced WebGL1 fallback
      var fbGeo = createPineTreeGeometry();
      var fbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
      pineList.slice(0, 48).forEach(function (fp) {
        var m = new THREE.Mesh(fbGeo, fbMat);
        m.position.set(fp.x, GRASS_Y, fp.z);
        m.rotation.y = fp.rot;
        m.scale.setScalar(fp.s);
        root.add(m);
      });
    }

    // GLB Pine Forest state (loaded asynchronously from models/pine_forest.glb)
    var glbPineInstA = null;
    var glbPineInstB = null;
    var glbPineGroup = null;
    var glbPineReady = false;
    var currentTreeQuality = isSoftwareGl ? 'medium' : 'high';
    var glbTreeCapacity = 0;

    function applyGlbTreeCount(quality) {
      if (!glbPineReady || (!glbPineInstA && !glbPineInstB)) return;
      var target = isSoftwareGl ? 180 :
        quality === 'ultra' ? 1850 :
        quality === 'high' ? 950 : 360;
      var cap = Math.max(1, glbTreeCapacity);
      var ratio = Math.min(1, target / cap);
      if (glbPineInstA) glbPineInstA.count = Math.max(1, Math.floor(glbPineInstA.userData.maxCount * ratio));
      if (glbPineInstB) glbPineInstB.count = Math.max(1, Math.floor(glbPineInstB.userData.maxCount * ratio));
    }

    function setTreeQuality(quality) {
      currentTreeQuality = quality || 'high';
      if (glbPineReady) {
        applyGlbTreeCount(currentTreeQuality);
        return;
      }
      if (!pineInst && !broadInst) return;
      var targetTotal = isSoftwareGl ? 320 :
        currentTreeQuality === 'ultra' ? 23000 :
        currentTreeQuality === 'high' ? 8500 : 2400;
      var ratio = Math.min(1, targetTotal / Math.max(1, treeTotalCapacity));
      if (pineInst) pineInst.count = Math.max(1, Math.floor(pineList.length * ratio));
      if (broadInst) broadInst.count = Math.max(1, Math.floor(broadList.length * ratio));
    }
    setTreeQuality(currentTreeQuality);

    // Extract two distinct individual pine trees from pine_forest.glb's foliage mesh (Object_4)
    // so the real GLB pines wrap seamlessly around the entire circuit with zero track overlap.
    function extractPinePrototypes(srcMesh) {
      var g = srcMesh.geometry.clone();
      srcMesh.updateMatrixWorld(true);
      g.applyMatrix4(srcMesh.matrixWorld);
      var pos = g.attributes.position;
      var norm = g.attributes.normal;
      var uv = g.attributes.uv;
      var idxAttr = g.index;
      var vCount = pos.count;

      // Union-find connected components to locate the 40 individual pine trunks
      var parent = new Int32Array(vCount);
      for (var i = 0; i < vCount; i++) parent[i] = i;
      function find(x) {
        while (parent[x] !== x) {
          parent[x] = parent[parent[x]];
          x = parent[x];
        }
        return x;
      }
      function union(a, b) {
        var ra = find(a), rb = find(b);
        if (ra !== rb) parent[ra] = rb;
      }

      var triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(vCount / 3);
      for (var t = 0; t < triCount; t++) {
        var i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        var i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        var i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
        union(i0, i1);
        union(i1, i2);
      }

      var compSums = Object.create(null);
      for (var v = 0; v < vCount; v++) {
        var r = find(v);
        var entry = compSums[r];
        if (!entry) {
          compSums[r] = entry = { count: 0, sx: 0, sz: 0, minY: Infinity };
        }
        entry.count++;
        entry.sx += pos.getX(v);
        entry.sz += pos.getZ(v);
        var vy = pos.getY(v);
        if (vy < entry.minY) entry.minY = vy;
      }

      var trunks = [];
      for (var rk in compSums) {
        var c = compSums[rk];
        if (c.count >= 50) {
          trunks.push({ x: c.sx / c.count, z: c.sz / c.count, minY: c.minY });
        }
      }
      if (trunks.length === 0) {
        g.dispose();
        return [];
      }

      // Pick two well-separated prototype trees for natural silhouette variation
      var pickA = 0;
      var pickB = Math.min(trunks.length - 1, Math.floor(trunks.length / 2));
      var buckets = [[], []];

      for (var tt = 0; tt < triCount; tt++) {
        var a = idxAttr ? idxAttr.getX(tt * 3) : tt * 3;
        var b = idxAttr ? idxAttr.getX(tt * 3 + 1) : tt * 3 + 1;
        var cc = idxAttr ? idxAttr.getX(tt * 3 + 2) : tt * 3 + 2;
        var mx = (pos.getX(a) + pos.getX(b) + pos.getX(cc)) / 3;
        var mz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(cc)) / 3;

        var bestIdx = 0;
        var bestD = Infinity;
        for (var ti = 0; ti < trunks.length; ti++) {
          var dx = mx - trunks[ti].x;
          var dz = mz - trunks[ti].z;
          var dSq = dx * dx + dz * dz;
          if (dSq < bestD) {
            bestD = dSq;
            bestIdx = ti;
          }
        }
        if (bestIdx === pickA) buckets[0].push(a, b, cc);
        else if (bestIdx === pickB) buckets[1].push(a, b, cc);
      }

      var prototypes = [];
      [pickA, pickB].forEach(function (trunkIdx, bi) {
        var indices = buckets[bi];
        if (indices.length < 30) return;
        var tr = trunks[trunkIdx];
        var outPos = new Float32Array(indices.length * 3);
        var outNorm = norm ? new Float32Array(indices.length * 3) : null;
        var outUv = uv ? new Float32Array(indices.length * 2) : null;
        var minY = Infinity;
        for (var k = 0; k < indices.length; k++) {
          var vi = indices[k];
          var py = pos.getY(vi);
          if (py < minY) minY = py;
          outPos[k * 3] = pos.getX(vi) - tr.x;
          outPos[k * 3 + 1] = py;
          outPos[k * 3 + 2] = pos.getZ(vi) - tr.z;
          if (outNorm) {
            outNorm[k * 3] = norm.getX(vi);
            outNorm[k * 3 + 1] = norm.getY(vi);
            outNorm[k * 3 + 2] = norm.getZ(vi);
          }
          if (outUv) {
            outUv[k * 2] = uv.getX(vi);
            outUv[k * 2 + 1] = uv.getY(vi);
          }
        }
        // Seat trunk cleanly at y = 0.00 so every tree rests flush on GRASS_Y
        for (var yk = 0; yk < indices.length; yk++) {
          outPos[yk * 3 + 1] -= minY;
        }
        var pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
        if (outNorm) pGeo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
        if (outUv) pGeo.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
        prototypes.push(pGeo);
      });

      g.dispose();
      return prototypes;
    }

    function installPineForestFromGltf(gltf) {
      var pineMesh = null;
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(function (obj) {
        if (!obj.isMesh || !obj.geometry || !obj.material) return;
        var mName = obj.material.name || '';
        // Use the actual pine tree foliage mesh; skip bundled tiny skybox (mat2) & undulating ground (mat1)
        if (/^pine$/i.test(mName) || (!pineMesh && /pine/i.test(mName))) {
          pineMesh = obj;
        }
      });
      if (!pineMesh) return;

      var prototypes = extractPinePrototypes(pineMesh);
      if (prototypes.length === 0) return;

      // Preserve the GLB's original pine needle texture, normal map, and alpha mask;
      // correct Sketchfab's 0.91 metallic export artifact so needles shade naturally under sunlight.
      var srcMat = pineMesh.material;
      if (srcMat.map) srcMat.map.anisotropy = Math.min(maxAniso, isSoftwareGl ? 2 : 8);
      if (srcMat.normalMap) srcMat.normalMap.anisotropy = Math.min(maxAniso, isSoftwareGl ? 2 : 8);
      var pineMat = new THREE.MeshStandardMaterial({
        map: srcMat.map || null,
        normalMap: srcMat.normalMap || null,
        alphaTest: 0.48,
        transparent: false,
        depthWrite: true,
        side: THREE.DoubleSide,
        metalness: 0.02,
        roughness: 0.88
      });

      // Generate dense forest placements strictly outside track, pit lane, garages & grandstands
      var glbRng = createSeededRandom(9426);
      var maxForest = (supportsInstancing && !isSoftwareGl) ? 1850 : (supportsInstancing ? 220 : 48);
      var spotsA = [];
      var spotsB = [];
      var fAttempts = 0;
      while (spotsA.length + spotsB.length < maxForest && fAttempts < maxForest * 6) {
        fAttempts++;
        var ang = glbRng() * Math.PI * 2;
        var u = glbRng();
        // Inner ring frames track closely (26..170m), outer ring fills horizon (170..480m)
        var rad = 26 + Math.pow(u, 0.80) * 440;
        var fx = 115 + Math.cos(ang) * rad;
        var fz = 10 + Math.sin(ang) * rad;
        if (!isTreeSpotSafe(fx, fz)) continue;
        // Slightly larger trees in far outer ring create seamless dense horizon wall
        var distScale = rad > 210 ? 1.55 + glbRng() * 0.95 : 1.02 + glbRng() * 0.72;
        var spot = {
          x: fx,
          z: fz,
          s: distScale,
          sy: distScale * (0.90 + glbRng() * 0.30),
          rot: glbRng() * Math.PI * 2,
          tint: 0.82 + glbRng() * 0.30
        };
        if (prototypes.length > 1 && glbRng() < 0.48) spotsB.push(spot);
        else spotsA.push(spot);
      }

      glbPineGroup = new THREE.Group();
      glbPineGroup.name = 'pine_forest_glb_env';

      if (supportsInstancing && typeof THREE.InstancedMesh === 'function') {
        var dm = new THREE.Object3D();
        var col = new THREE.Color();

        if (spotsA.length > 0) {
          glbPineInstA = new THREE.InstancedMesh(prototypes[0], pineMat, spotsA.length);
          glbPineInstA.userData.maxCount = spotsA.length;
          for (var ia = 0; ia < spotsA.length; ia++) {
            var sa = spotsA[ia];
            dm.position.set(sa.x, GRASS_Y - 0.08, sa.z);
            dm.rotation.set(0, sa.rot, 0);
            dm.scale.set(sa.s, sa.sy, sa.s);
            dm.updateMatrix();
            glbPineInstA.setMatrixAt(ia, dm.matrix);
            col.setRGB(sa.tint * 0.96, sa.tint, sa.tint * 0.93);
            glbPineInstA.setColorAt(ia, col);
          }
          glbPineInstA.instanceMatrix.needsUpdate = true;
          if (glbPineInstA.instanceColor) glbPineInstA.instanceColor.needsUpdate = true;
          glbPineGroup.add(glbPineInstA);
        }

        if (prototypes.length > 1 && spotsB.length > 0) {
          glbPineInstB = new THREE.InstancedMesh(prototypes[1], pineMat, spotsB.length);
          glbPineInstB.userData.maxCount = spotsB.length;
          for (var ib = 0; ib < spotsB.length; ib++) {
            var sb = spotsB[ib];
            dm.position.set(sb.x, GRASS_Y - 0.08, sb.z);
            dm.rotation.set(0, sb.rot, 0);
            dm.scale.set(sb.s, sb.sy, sb.s);
            dm.updateMatrix();
            glbPineInstB.setMatrixAt(ib, dm.matrix);
            col.setRGB(sb.tint * 0.92, sb.tint * 0.98, sb.tint * 0.90);
            glbPineInstB.setColorAt(ib, col);
          }
          glbPineInstB.instanceMatrix.needsUpdate = true;
          if (glbPineInstB.instanceColor) glbPineInstB.instanceColor.needsUpdate = true;
          glbPineGroup.add(glbPineInstB);
        }
        glbTreeCapacity = spotsA.length + spotsB.length;
      } else {
        spotsA.slice(0, 48).forEach(function (fs) {
          var fm = new THREE.Mesh(prototypes[0], pineMat);
          fm.position.set(fs.x, GRASS_Y - 0.08, fs.z);
          fm.rotation.y = fs.rot;
          fm.scale.set(fs.s, fs.sy, fs.s);
          glbPineGroup.add(fm);
        });
      }

      // Swap seamlessly: hide procedural placeholder trees & cone hills once GLB pine forest is ready
      if (pineInst) pineInst.visible = false;
      if (broadInst) broadInst.visible = false;
      if (oldHillsGroup) oldHillsGroup.visible = false;

      root.add(glbPineGroup);
      glbPineReady = true;
      applyGlbTreeCount(currentTreeQuality);
    }

    (function loadPineForestEnvironment() {
      if (typeof THREE.GLTFLoader !== 'function') return;
      var forestUrl = 'models/pine_forest.glb';
      var loader = new THREE.GLTFLoader();

      try {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', forestUrl, true);
        xhr.responseType = 'arraybuffer';
        xhr.onload = function () {
          if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.response)) {
            loader.parse(xhr.response, '', function (gltf) {
              try {
                installPineForestFromGltf(gltf);
              } catch (err) {
                console.warn('[ApexFormula] pine_forest.glb setup fallback:', err);
              }
            }, function (parseErr) {
              console.warn('[ApexFormula] pine_forest.glb parse failed, keeping fallback trees:', parseErr);
            });
          } else {
            loader.load(forestUrl, installPineForestFromGltf, undefined, function (e) {
              console.warn('[ApexFormula] pine_forest.glb load failed, keeping fallback trees:', e);
            });
          }
        };
        xhr.onerror = function () {
          loader.load(forestUrl, installPineForestFromGltf, undefined, function (e) {
            console.warn('[ApexFormula] pine_forest.glb error, keeping fallback trees:', e);
          });
        };
        xhr.send();
      } catch (e) {
        console.warn('[ApexFormula] pine_forest.glb XHR skipped:', e);
      }
    })();

    // 9. BRAKING MARKER BOARDS (150 / 100 / 50)
    [150, 100, 50].forEach(function (dist) {
      var dTex = safeTex(function () { return T.createDistanceBoardTexture ? T.createDistanceBoardTexture(dist) : null; });
      var board = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, 1.45, 2.3),
        new THREE.MeshStandardMaterial({ color: dTex ? 0xffffff : 0xf4f6f9, map: dTex, roughness: 0.48 })
      );
      board.position.set(-12.2, 1.25, -155 + dist * 0.72);
      root.add(board);
    });

    function sampleClosestPoint(x, z, hintIndex) {
      var bestIdx = 0;
      var bestDistSq = Infinity;

      if (typeof hintIndex === 'number' && hintIndex >= 0 && hintIndex < numSamples) {
        var win = 28;
        for (var o = -win; o <= win; o++) {
          var idx = (hintIndex + o + numSamples) % numSamples;
          var s = samples[idx];
          var dx = x - s.x;
          var dz = z - s.z;
          var dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
      if (bestDistSq > 36 * 36) {
        for (var i = 0; i < numSamples; i++) {
          var sp = samples[i];
          var fx = x - sp.x;
          var fz = z - sp.z;
          var fdSq = fx * fx + fz * fz;
          if (fdSq < bestDistSq) {
            bestDistSq = fdSq;
            bestIdx = i;
          }
        }
      }

      var best = samples[bestIdx];
      var vx = x - best.x;
      var vz = z - best.z;
      var lateral = vx * best.nx + vz * best.nz;
      var absLat = Math.abs(lateral);
      var surface = 'grass';
      if (absLat <= trackHalfWidth - 0.15) {
        surface = 'asphalt';
      } else if (absLat <= trackHalfWidth + 1.2 && Math.abs(best.curvature) > 0.0042) {
        surface = 'kerb';
      } else if (absLat <= barrierOffset) {
        surface = 'runoff';
      }

      return {
        index: bestIdx,
        t: best.t,
        sample: best,
        lateral: lateral,
        absLateral: absLat,
        surface: surface,
        barrierLimit: barrierOffset - 1.15
      };
    }

    function setGantryLights(litCount, greenGo) {
      for (var i = 0; i < gantryLightMats.length; i++) {
        var mat = gantryLightMats[i];
        if (greenGo) {
          mat.emissive.setHex(0x00e676);
          mat.emissiveIntensity = 2.0;
        } else if (i < litCount) {
          mat.emissive.setHex(0xff1100);
          mat.emissiveIntensity = 2.2;
        } else {
          mat.emissive.setHex(0x2a0808);
          mat.emissiveIntensity = 0.0;
        }
      }
    }

    var crowdDummy = new THREE.Object3D();
    var lastCrowdTick = -1;
    function updateEnvironment(elapsedSec, quality) {
      if (!spectatorsMesh || isSoftwareGl) return;
      var step = quality === 'ultra' ? 0.0 : quality === 'high' ? 0.05 : 0.12;
      if (step > 0 && elapsedSec - lastCrowdTick < step) return;
      lastCrowdTick = elapsedSec;
      for (var ci2 = 0; ci2 < spectatorBaseData.length; ci2++) {
        var fd = spectatorBaseData[ci2];
        var bob = Math.sin(elapsedSec * 2.8 + fd.phase) * 0.08;
        crowdDummy.position.set(fd.x, fd.y + Math.max(0, bob), fd.z);
        crowdDummy.rotation.set(0, Math.PI * 0.5, 0);
        crowdDummy.scale.set(1, 1, 1);
        crowdDummy.updateMatrix();
        spectatorsMesh.setMatrixAt(ci2, crowdDummy.matrix);
      }
      spectatorsMesh.instanceMatrix.needsUpdate = true;
    }

    var currentWetness = -1;
    function setWetness(w) {
      w = Math.max(0, Math.min(1, w || 0));
      if (Math.abs(w - currentWetness) < 0.015) return;
      currentWetness = w;
      if (roadMat) {
        // Dark wet tarmac reflects sky, sun & headlights crisply
        var shade = 1.0 - w * 0.42;
        roadMat.color.setRGB(shade, shade * (1.0 + w * 0.02), shade * (1.0 + w * 0.06));
        roadMat.roughness = 0.86 - w * 0.68;
        roadMat.metalness = 0.08 + w * 0.40;
        roadMat.envMapIntensity = 0.72 + w * 1.45;
      }
      if (groundMat) {
        var gShade = 1.0 - w * 0.18;
        groundMat.color.setRGB(gShade, gShade, gShade);
        groundMat.roughness = 0.94 - w * 0.24;
      }
      if (gravelMat) {
        var grShade = 1.0 - w * 0.24;
        gravelMat.color.setRGB(grShade, grShade, grShade);
        gravelMat.roughness = 0.95 - w * 0.18;
      }
    }

    function setFloodlightGlow(intensity) {
      if (lampMat) {
        lampMat.emissiveIntensity = Math.max(0.15, intensity || 0.35);
      }
    }

    return {
      root: root,
      curve: curve,
      samples: samples,
      numSamples: numSamples,
      totalLength: totalLength,
      trackHalfWidth: trackHalfWidth,
      barrierOffset: barrierOffset,
      finishIdx: finishIdx,
      finishT: finishT,
      getTreeCount: function () {
        if (glbPineReady) {
          return (glbPineInstA ? glbPineInstA.count : 0) + (glbPineInstB ? glbPineInstB.count : 0);
        }
        return (pineInst ? pineInst.count : 0) + (broadInst ? broadInst.count : 0);
      },
      isPineForestGlbLoaded: function () { return glbPineReady; },
      setTreeQuality: setTreeQuality,
      setWetness: setWetness,
      setFloodlightGlow: setFloodlightGlow,
      updateEnvironment: updateEnvironment,
      sampleClosestPoint: sampleClosestPoint,
      setGantryLights: setGantryLights
    };
  }

  window.ApexCircuit = {
    createCircuit: createCircuit,
    createSkyDome: createSkyDome
  };
})();
