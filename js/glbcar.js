(function () {
  'use strict';

  var MODEL_URL = 'models/2026_redbull_rb22.glb';

  var sharedContactShadowTex = null;
  function getContactShadowTexture() {
    if (sharedContactShadowTex) return sharedContactShadowTex;
    try {
      var c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      var ctx = c.getContext('2d');
      var g = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
      g.addColorStop(0.0, 'rgba(0, 0, 0, 0.64)');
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

  function isWheelMaterial(matName) {
    return /sidewall|redbull_wheel_hub|wheel_hub|tyre|tire/i.test(matName || '');
  }

  function isBrakeDiscMaterial(matName) {
    return /discs|brake_disc/i.test(matName || '');
  }

  function isRearLightMaterial(matName) {
    return /rear_light/i.test(matName || '');
  }

  /**
   * Splits a combined mesh (whose vertices are already transformed into car -Z-forward space)
   * into 4 quadrant geometries: [FL, FR, RL, RR].
   */
  function splitGeometryByQuadrant(srcGeo, worldMatrix) {
    var g = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    g.applyMatrix4(worldMatrix);

    var pos = g.attributes.position;
    var norm = g.attributes.normal;
    var uv = g.attributes.uv;
    var uv2 = g.attributes.uv2 || null;

    var buckets = [[], [], [], []]; // 0=FL, 1=FR, 2=RL, 3=RR
    var triCount = Math.floor(pos.count / 3);

    for (var t = 0; t < triCount; t++) {
      var i0 = t * 3;
      var cx = (pos.getX(i0) + pos.getX(i0 + 1) + pos.getX(i0 + 2)) / 3;
      var cz = (pos.getZ(i0) + pos.getZ(i0 + 1) + pos.getZ(i0 + 2)) / 3;
      // Car faces -Z: z < 0 is FRONT, z >= 0 is REAR; x < 0 is LEFT, x >= 0 is RIGHT
      var isFront = cz < 0;
      var isRight = cx >= 0;
      var bIdx = isFront ? (isRight ? 1 : 0) : (isRight ? 3 : 2);
      buckets[bIdx].push(i0, i0 + 1, i0 + 2);
    }

    var results = buckets.map(function (indices) {
      if (indices.length === 0) return null;
      var outPos = new Float32Array(indices.length * 3);
      var outNorm = norm ? new Float32Array(indices.length * 3) : null;
      var outUv = uv ? new Float32Array(indices.length * 2) : null;
      var outUv2 = uv2 ? new Float32Array(indices.length * 2) : null;
      for (var k = 0; k < indices.length; k++) {
        var vi = indices[k];
        outPos[k * 3] = pos.getX(vi);
        outPos[k * 3 + 1] = pos.getY(vi);
        outPos[k * 3 + 2] = pos.getZ(vi);
        if (outNorm) {
          outNorm[k * 3] = norm.getX(vi);
          outNorm[k * 3 + 1] = norm.getY(vi);
          outNorm[k * 3 + 2] = norm.getZ(vi);
        }
        if (outUv) {
          outUv[k * 2] = uv.getX(vi);
          outUv[k * 2 + 1] = uv.getY(vi);
        }
        if (outUv2) {
          outUv2[k * 2] = uv2.getX(vi);
          outUv2[k * 2 + 1] = uv2.getY(vi);
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
      if (outNorm) geo.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
      if (outUv) geo.setAttribute('uv', new THREE.BufferAttribute(outUv, 2));
      if (outUv2) geo.setAttribute('uv2', new THREE.BufferAttribute(outUv2, 2));
      geo.computeBoundingBox();
      return geo;
    });

    g.dispose();
    return results;
  }

  function enhanceMaterial(mat, castShadow, maxAniso, isSoftwareGl) {
    if (!mat) return mat;
    if (mat.map && maxAniso) mat.map.anisotropy = Math.min(maxAniso, isSoftwareGl ? 2 : 8);
    if (mat.normalMap && maxAniso) mat.normalMap.anisotropy = Math.min(maxAniso, isSoftwareGl ? 2 : 8);
    if (mat.roughnessMap && maxAniso) mat.roughnessMap.anisotropy = Math.min(maxAniso, isSoftwareGl ? 2 : 8);
    if (typeof mat.envMapIntensity === 'number') {
      mat.envMapIntensity = isSoftwareGl ? 0.5 : 1.2;
    }
    return mat;
  }

  /**
   * Builds a fully articulated Apex Formula car wrapper from the parsed RB22 GLTF scene.
   * Preserves original PBR materials, aligns nose to -Z, seats tyres flush on y = 0,
   * and separates FL/FR/RL/RR wheels for real steering and spin animation.
   */
  function buildCarFromGltf(gltf, options) {
    options = options || {};
    var castShadow = options.castShadow !== false;
    var maxAniso = options.maxAniso || 4;
    var isSoftwareGl = !!options.isSoftwareGl;

    var root = new THREE.Group();
    root.name = 'rb22_car_root';

    var bodyGroup = new THREE.Group();
    bodyGroup.name = 'rb22_car_body';
    root.add(bodyGroup);

    // Lightweight contact shadow quad grounds the RB22 cleanly on track & kerbs
    var csTex = getContactShadowTexture();
    if (csTex) {
      var contactShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.85, 6.2).rotateX(-Math.PI / 2),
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
      contactShadow.position.set(0, 0.024, 0.0);
      contactShadow.renderOrder = 3;
      root.add(contactShadow);
    }

    // Wrap loaded scene so nose points straight along -Z (raw RB22 faces +Z)
    var alignedWrap = new THREE.Group();
    alignedWrap.rotation.y = Math.PI;
    alignedWrap.add(gltf.scene);
    alignedWrap.updateMatrixWorld(true);

    // Compute native bounding box to ground tyres cleanly at y = 0 and center XZ
    var box = new THREE.Box3().setFromObject(alignedWrap);
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());

    // Preserve authentic 1:1 scale (5.40m length); only normalize if model came in unexpected units
    var scaleFactor = 1.0;
    if (size.z > 9.0 || size.z < 1.2) {
      scaleFactor = 5.38 / Math.max(0.01, size.z);
      alignedWrap.scale.setScalar(scaleFactor);
      alignedWrap.updateMatrixWorld(true);
      box.setFromObject(alignedWrap);
      center = box.getCenter(new THREE.Vector3());
    }

    var offsetMat = new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z);
    var brakeLightMat = null;
    var brakeDiscMat = null;
    var wheelMeshesToRemove = [];
    var wheelSpinParts = [[], [], [], []]; // { geo, mat }
    var wheelDiscParts = [[], [], [], []];

    gltf.scene.updateMatrixWorld(true);
    alignedWrap.updateMatrixWorld(true);

    gltf.scene.traverse(function (obj) {
      if (!obj.isMesh || !obj.geometry) return;
      var mat = obj.material;
      var matName = (mat && mat.name) || obj.name || '';
      enhanceMaterial(mat, castShadow, maxAniso, isSoftwareGl);

      if (isRearLightMaterial(matName)) {
        brakeLightMat = mat;
        if (mat.emissive) {
          mat.emissive.setHex(0xff1400);
          mat.emissiveIntensity = 0.6;
        }
      }

      if (isBrakeDiscMaterial(matName)) {
        brakeDiscMat = mat;
        if (mat.emissive) {
          mat.emissive.setHex(0xff4200);
          mat.emissiveIntensity = 0.0;
        }
        var dWorld = new THREE.Matrix4().multiplyMatrices(offsetMat, obj.matrixWorld);
        var dQuads = splitGeometryByQuadrant(obj.geometry, dWorld);
        for (var di = 0; di < 4; di++) {
          if (dQuads[di]) wheelDiscParts[di].push({ geo: dQuads[di], mat: mat });
        }
        wheelMeshesToRemove.push(obj);
        return;
      }

      if (isWheelMaterial(matName)) {
        var wWorld = new THREE.Matrix4().multiplyMatrices(offsetMat, obj.matrixWorld);
        var wQuads = splitGeometryByQuadrant(obj.geometry, wWorld);
        for (var wi = 0; wi < 4; wi++) {
          if (wQuads[wi]) wheelSpinParts[wi].push({ geo: wQuads[wi], mat: mat });
        }
        wheelMeshesToRemove.push(obj);
        return;
      }

      obj.castShadow = castShadow;
      obj.receiveShadow = true;
    });

    // Remove combined original wheel meshes so articulated individual wheels replace them seamlessly
    wheelMeshesToRemove.forEach(function (m) {
      if (m.parent) m.parent.remove(m);
    });

    // Position the static chassis centered and grounded flush at y = 0
    alignedWrap.position.set(-center.x, -box.min.y, -center.z);
    bodyGroup.add(alignedWrap);

    // Create 4 articulated wheel pivot hierarchies: [FL, FR, RL, RR]
    var wheelHubGroups = [];
    var wheelSteerPivots = [];
    var wheelSpinGroups = [];
    var wheelBaseY = [];

    for (var qi = 0; qi < 4; qi++) {
      var spinItems = wheelSpinParts[qi];
      var discItems = wheelDiscParts[qi];

      var qBox = new THREE.Box3();
      spinItems.forEach(function (item) {
        if (item.geo.boundingBox) qBox.union(item.geo.boundingBox);
      });
      var pivot = qBox.isEmpty()
        ? new THREE.Vector3(qi % 2 === 0 ? -0.78 : 0.78, 0.355, qi < 2 ? -1.7 : 1.7)
        : qBox.getCenter(new THREE.Vector3());

      var hubGroup = new THREE.Group();
      hubGroup.position.copy(pivot);
      root.add(hubGroup);

      var steerPivot = new THREE.Group();
      hubGroup.add(steerPivot);

      var spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      spinItems.forEach(function (item) {
        item.geo.translate(-pivot.x, -pivot.y, -pivot.z);
        var mesh = new THREE.Mesh(item.geo, item.mat);
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
        spinGroup.add(mesh);
      });

      discItems.forEach(function (item) {
        item.geo.translate(-pivot.x, -pivot.y, -pivot.z);
        var dMesh = new THREE.Mesh(item.geo, item.mat);
        dMesh.castShadow = false;
        dMesh.receiveShadow = true;
        steerPivot.add(dMesh);
      });

      wheelHubGroups.push(hubGroup);
      wheelSteerPivots.push(steerPivot);
      wheelSpinGroups.push(spinGroup);
      wheelBaseY.push(pivot.y);
    }

    return {
      root: root,
      bodyGroup: bodyGroup,
      helmetGroup: null,
      steeringWheel: null,
      wheelHubGroups: wheelHubGroups,
      wheelSteerPivots: wheelSteerPivots,
      wheelSpinGroups: wheelSpinGroups,
      wheelBaseY: wheelBaseY,
      brakeLightMat: brakeLightMat,
      brakeDiscMat: brakeDiscMat,
      isGlb: true,
      // Keep original RB22 livery untouched when switching UI swatches
      setLivery: function () {}
    };
  }

  /**
   * Loads the bundled Red Bull RB22 GLB via Three.js GLTFLoader with accurate XHR byte progress
   * and safe error handling.
   */
  function loadRedBullRB22(options, onProgress, onLoaded, onError) {
    options = options || {};
    var url = options.url || MODEL_URL;

    if (typeof THREE.GLTFLoader !== 'function') {
      if (onError) onError(new Error('THREE.GLTFLoader is unavailable'));
      return;
    }

    var loader = new THREE.GLTFLoader();

    function handleParsed(gltf) {
      try {
        if (onProgress) onProgress(100, 'Assembling RB22...');
        var car = buildCarFromGltf(gltf, options);
        if (onLoaded) onLoaded(car);
      } catch (err) {
        if (onError) onError(err);
      }
    }

    // Use XHR ArrayBuffer -> GLTFLoader.parse for exact progress percentage across Android WebView
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'arraybuffer';
      xhr.onprogress = function (ev) {
        if (!onProgress) return;
        if (ev.lengthComputable && ev.total > 0) {
          var pct = Math.min(95, Math.round((ev.loaded / ev.total) * 95));
          onProgress(pct, 'Loading RB22 (' + pct + '%)');
        } else {
          var mb = (ev.loaded / (1024 * 1024)).toFixed(1);
          onProgress(50, 'Loading RB22 (' + mb + ' MB)');
        }
      };
      xhr.onload = function () {
        if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.response)) {
          if (onProgress) onProgress(96, 'Building PBR shaders...');
          loader.parse(xhr.response, '', handleParsed, function (parseErr) {
            if (onError) onError(parseErr || new Error('GLB parse failed'));
          });
        } else {
          // Secondary fallback via loader.load
          loader.load(url, handleParsed, function (e) {
            if (onProgress && e.total > 0) {
              var pct = Math.min(95, Math.round((e.loaded / e.total) * 95));
              onProgress(pct, 'Loading RB22 (' + pct + '%)');
            }
          }, function (loadErr) {
            if (onError) onError(loadErr || new Error('HTTP ' + xhr.status));
          });
        }
      };
      xhr.onerror = function () {
        loader.load(url, handleParsed, undefined, function (loadErr) {
          if (onError) onError(loadErr || new Error('Failed to fetch ' + url));
        });
      };
      xhr.send();
    } catch (e) {
      if (onError) onError(e);
    }
  }

  window.ApexGlbCar = {
    MODEL_URL: MODEL_URL,
    loadRedBullRB22: loadRedBullRB22,
    buildCarFromGltf: buildCarFromGltf
  };
})();
