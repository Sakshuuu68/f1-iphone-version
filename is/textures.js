(function () {
  'use strict';

  function createCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function makeRng(seed) {
    var s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function configureTexture(tex, rx, ry, maxAniso, isColor) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx || 1, ry || 1);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (isColor !== false && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    } else if (THREE.LinearEncoding) {
      tex.encoding = THREE.LinearEncoding;
    }
    tex.anisotropy = maxAniso || 4;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Generates a tangent-space normal map from a grayscale height canvas using Sobel gradients.
   * Returned texture stays in linear encoding as required for normal maps.
   */
  function createNormalMapFromHeight(heightCanvas, strength, rx, ry, maxAniso) {
    var w = heightCanvas.width;
    var h = heightCanvas.height;
    var srcCtx = heightCanvas.getContext('2d');
    var srcData = srcCtx.getImageData(0, 0, w, h).data;

    var outCanvas = createCanvas(w, h);
    var outCtx = outCanvas.getContext('2d');
    var outImg = outCtx.createImageData(w, h);
    var dst = outImg.data;
    var s = typeof strength === 'number' ? strength : 2.0;

    function sample(x, y) {
      var wx = ((x % w) + w) % w;
      var wy = ((y % h) + h) % h;
      return srcData[(wy * w + wx) * 4] / 255;
    }

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var tl = sample(x - 1, y - 1);
        var tc = sample(x, y - 1);
        var tr = sample(x + 1, y - 1);
        var ml = sample(x - 1, y);
        var mr = sample(x + 1, y);
        var bl = sample(x - 1, y + 1);
        var bc = sample(x, y + 1);
        var br = sample(x + 1, y + 1);

        var dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * s;
        var dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * s;
        var nx = -dx;
        var ny = -dy;
        var nz = 1.0;
        var invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);

        var idx = (y * w + x) * 4;
        dst[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }
    outCtx.putImageData(outImg, 0, 0);
    return configureTexture(new THREE.CanvasTexture(outCanvas), rx, ry, maxAniso, false);
  }

  function createAsphaltMaps(maxAniso) {
    var size = 512;
    var c = createCanvas(size, size);
    var ctx = c.getContext('2d');
    var hc = createCanvas(size, size);
    var hCtx = hc.getContext('2d');
    var rc = createCanvas(size, size);
    var rCtx = rc.getContext('2d');

    var img = ctx.createImageData(size, size);
    var hImg = hCtx.createImageData(size, size);
    var rImg = rCtx.createImageData(size, size);
    var data = img.data;
    var hData = hImg.data;
    var rData = rImg.data;
    var rand = makeRng(1337);

    for (var y = 0; y < size; y++) {
      var seam = (y % 256 < 2) ? -14 : 0;
      for (var x = 0; x < size; x++) {
        var idx = (y * size + x) * 4;
        var fine = (rand() - 0.5) * 24;
        var chip = rand() > 0.94 ? (rand() - 0.35) * 32 : 0;
        var micro = Math.sin(x * 0.08 + y * 0.03) * 3 + Math.cos(y * 0.07) * 2;
        var g = fine + chip + micro + seam;

        // Track-width rubber groove profile (0..1 across X)
        var u = x / size;
        var distCenter = Math.abs(u - 0.5) * 2;
        var rubber = Math.max(0, 1 - Math.abs(u - 0.37) / 0.10) +
          Math.max(0, 1 - Math.abs(u - 0.63) / 0.10);
        rubber = Math.min(1, rubber) * 0.65 + (1 - Math.min(1, distCenter)) * 0.16;

        // Edge marbles/dust darkening near shoulders
        var shoulder = distCenter > 0.84 ? (distCenter - 0.84) / 0.16 : 0;

        var baseR = 40 + g * 0.85 - rubber * 12 - shoulder * 6;
        var baseG = 43 + g * 0.85 - rubber * 13 - shoulder * 5;
        var baseB = 49 + g * 0.88 - rubber * 11 - shoulder * 8;

        data[idx] = Math.max(16, Math.min(92, baseR));
        data[idx + 1] = Math.max(18, Math.min(96, baseG));
        data[idx + 2] = Math.max(22, Math.min(104, baseB));
        data[idx + 3] = 255;

        // Aggregate heightfield for normal map
        var hv = Math.max(0, Math.min(255, 128 + fine * 3.0 + chip * 2.2 + seam * 3.5));
        hData[idx] = hv;
        hData[idx + 1] = hv;
        hData[idx + 2] = hv;
        hData[idx + 3] = 255;

        // Roughness: rubbered racing line is sleeker (glints subtly at low sun), edges rougher
        var rv = 212 - rubber * 62 + shoulder * 28 + (rand() - 0.5) * 18;
        rv = Math.max(115, Math.min(248, rv));
        rData[idx] = rv;
        rData[idx + 1] = rv;
        rData[idx + 2] = rv;
        rData[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    hCtx.putImageData(hImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    // Subtle tar repair seams for photorealism
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 120);
    ctx.bezierCurveTo(130, 140, 170, 210, 210, 310);
    ctx.stroke();

    // Weathered crisp white track-limit edge lines
    ctx.fillStyle = 'rgba(220, 224, 232, 0.88)';
    ctx.fillRect(10, 0, 10, size);
    ctx.fillRect(size - 20, 0, 10, size);
    // Subtle paint wear speckles on white line
    ctx.fillStyle = 'rgba(38, 42, 48, 0.25)';
    for (var w = 0; w < 180; w++) {
      ctx.fillRect(10 + rand() * 10, rand() * size, 2, 2);
      ctx.fillRect(size - 20 + rand() * 10, rand() * size, 2, 2);
    }
    // Paint lines slightly raised in roughness/height
    rCtx.fillStyle = 'rgb(168,168,168)';
    rCtx.fillRect(10, 0, 10, size);
    rCtx.fillRect(size - 20, 0, 10, size);

    return {
      map: configureTexture(new THREE.CanvasTexture(c), 1, 1, maxAniso, true),
      normalMap: createNormalMapFromHeight(hc, 2.6, 1, 1, maxAniso),
      roughnessMap: configureTexture(new THREE.CanvasTexture(rc), 1, 1, maxAniso, false)
    };
  }

  function createAsphaltTexture(maxAniso) {
    return createAsphaltMaps(maxAniso).map;
  }

  function createPitAsphaltTexture(maxAniso) {
    var c = createCanvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#2d323a';
    ctx.fillRect(0, 0, 256, 256);
    var rand = makeRng(3141);
    for (var i = 0; i < 4200; i++) {
      var x = rand() * 256;
      var y = rand() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.10)';
      ctx.fillRect(x, y, 2, 2);
    }
    // Oil stains in pit boxes
    ctx.fillStyle = 'rgba(10, 12, 16, 0.25)';
    ctx.beginPath();
    ctx.ellipse(180, 96, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4dae4';
    ctx.fillRect(8, 0, 6, 256);
    ctx.fillRect(242, 0, 6, 256);
    ctx.fillStyle = '#dfa300';
    ctx.fillRect(124, 0, 8, 128);
    return configureTexture(new THREE.CanvasTexture(c), 1, 8, maxAniso, true);
  }

  function createKerbMaps(maxAniso) {
    var w = 128;
    var h = 256;
    var c = createCanvas(w, h);
    var ctx = c.getContext('2d');
    var hc = createCanvas(w, h);
    var hCtx = hc.getContext('2d');

    // Deep crimson FIA red & weathered concrete off-white
    ctx.fillStyle = '#bf1814';
    ctx.fillRect(0, 0, w, 128);
    ctx.fillStyle = '#dadfe6';
    ctx.fillRect(0, 128, w, 128);

    // Subtle tyre scrub marks across inner edge
    var rand = makeRng(7711);
    for (var i = 0; i < 30; i++) {
      ctx.fillStyle = 'rgba(20, 22, 26, ' + (0.06 + rand() * 0.14).toFixed(2) + ')';
      ctx.fillRect(rand() * 38, rand() * h, 14 + rand() * 24, 3 + rand() * 5);
    }

    // Serrated bevel ribs for normal map
    hCtx.fillStyle = 'rgb(128,128,128)';
    hCtx.fillRect(0, 0, w, h);
    for (var y = 0; y < h; y += 32) {
      var g = hCtx.createLinearGradient(0, y, 0, y + 32);
      g.addColorStop(0.0, 'rgb(70,70,70)');
      g.addColorStop(0.25, 'rgb(215,215,215)');
      g.addColorStop(0.85, 'rgb(195,195,195)');
      g.addColorStop(1.0, 'rgb(70,70,70)');
      hCtx.fillStyle = g;
      hCtx.fillRect(0, y, w, 32);
    }

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 0, 12, h);
    ctx.fillRect(w - 12, 0, 12, h);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 124, w, 6);
    ctx.fillRect(0, 250, w, 6);

    return {
      map: configureTexture(new THREE.CanvasTexture(c), 1, 1, maxAniso, true),
      normalMap: createNormalMapFromHeight(hc, 2.2, 1, 1, maxAniso)
    };
  }

  function createKerbTexture(maxAniso) {
    return createKerbMaps(maxAniso).map;
  }

  function createGrassMaps(maxAniso) {
    var size = 512;
    var c = createCanvas(size, size);
    var ctx = c.getContext('2d');
    var hc = createCanvas(size, size);
    var hCtx = hc.getContext('2d');

    ctx.fillStyle = '#2c5627';
    ctx.fillRect(0, 0, size, size);

    // Subtle natural circuit mowing bands
    for (var i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 120, 48, 0.22)' : 'rgba(20, 46, 18, 0.20)';
      ctx.fillRect(i * (size / 8), 0, size / 8, size);
    }

    hCtx.fillStyle = 'rgb(128,128,128)';
    hCtx.fillRect(0, 0, size, size);

    var rand = makeRng(4242);
    // Soft soil/clover patches break up repetition
    for (var p = 0; p < 55; p++) {
      var px = rand() * size;
      var py = rand() * size;
      var pr = 18 + rand() * 44;
      var pg = ctx.createRadialGradient(px, py, 2, px, py, pr);
      if (rand() > 0.45) {
        pg.addColorStop(0, 'rgba(66, 98, 40, 0.22)');
      } else {
        pg.addColorStop(0, 'rgba(32, 52, 22, 0.22)');
      }
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }

    // Fine grass blades in albedo & height
    for (var b = 0; b < 11000; b++) {
      var x = rand() * size;
      var y = rand() * size;
      var light = rand() > 0.52;
      ctx.fillStyle = light ? 'rgba(86, 134, 52, 0.18)' : 'rgba(18, 40, 16, 0.24)';
      ctx.fillRect(x, y, 2, 4);

      hCtx.fillStyle = light ? 'rgb(176,176,176)' : 'rgb(88,88,88)';
      hCtx.fillRect(x, y, 2, 3);
    }

    return {
      map: configureTexture(new THREE.CanvasTexture(c), 48, 48, maxAniso, true),
      normalMap: createNormalMapFromHeight(hc, 1.9, 48, 48, maxAniso)
    };
  }

  function createGrassTexture(maxAniso) {
    return createGrassMaps(maxAniso).map;
  }

  function createGravelMaps(maxAniso) {
    var size = 256;
    var c = createCanvas(size, size);
    var ctx = c.getContext('2d');
    var hc = createCanvas(size, size);
    var hCtx = hc.getContext('2d');

    ctx.fillStyle = '#9f8b6d';
    ctx.fillRect(0, 0, size, size);
    hCtx.fillStyle = 'rgb(128,128,128)';
    hCtx.fillRect(0, 0, size, size);

    // Distinct raked FIA gravel-trap furrows
    for (var x = 0; x < size; x += 16) {
      ctx.fillStyle = 'rgba(66, 52, 36, 0.18)';
      ctx.fillRect(x, 0, 5, size);
      ctx.fillStyle = 'rgba(218, 200, 172, 0.12)';
      ctx.fillRect(x + 6, 0, 4, size);

      hCtx.fillStyle = 'rgb(64,64,64)';
      hCtx.fillRect(x, 0, 6, size);
      hCtx.fillStyle = 'rgb(208,208,208)';
      hCtx.fillRect(x + 6, 0, 5, size);
    }

    var rand = makeRng(9001);
    for (var i = 0; i < 6400; i++) {
      var gx = rand() * size;
      var gy = rand() * size;
      var v = rand();
      ctx.fillStyle = v > 0.68 ? '#baa584' : v > 0.32 ? '#8a785c' : '#6c5c46';
      ctx.fillRect(gx, gy, 2, 2);

      var hv = Math.round(90 + v * 120);
      hCtx.fillStyle = 'rgb(' + hv + ',' + hv + ',' + hv + ')';
      hCtx.fillRect(gx, gy, 2, 2);
    }

    return {
      map: configureTexture(new THREE.CanvasTexture(c), 1, 1, maxAniso, true),
      normalMap: createNormalMapFromHeight(hc, 2.5, 1, 1, maxAniso)
    };
  }

  function createGravelTexture(maxAniso) {
    return createGravelMaps(maxAniso).map;
  }

  function createStartLineTexture(maxAniso) {
    var c = createCanvas(512, 256);
    var ctx = c.getContext('2d');
    var cols = 16;
    var rows = 4;
    var cw = 512 / cols;
    var ch = 128 / rows;
    ctx.fillStyle = '#252930';
    ctx.fillRect(0, 0, 512, 256);
    for (var r = 0; r < rows; r++) {
      for (var col = 0; col < cols; col++) {
        ctx.fillStyle = (r + col) % 2 === 0 ? '#e8ecf0' : '#12151a';
        ctx.fillRect(col * cw, 64 + r * ch, cw, ch);
      }
    }
    ctx.fillStyle = '#d11210';
    ctx.fillRect(0, 52, 512, 10);
    ctx.fillRect(0, 194, 512, 10);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = maxAniso || 4;
    return tex;
  }

  function createBarrierTexture(maxAniso) {
    var c = createCanvas(512, 128);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#aeb6c2';
    ctx.fillRect(0, 0, 512, 128);

    // Alternating Tecpro-style safety blocks
    ctx.fillStyle = '#be1914';
    ctx.fillRect(0, 20, 128, 72);
    ctx.fillStyle = '#d8dde5';
    ctx.fillRect(128, 20, 128, 72);
    ctx.fillStyle = '#141923';
    ctx.fillRect(256, 20, 128, 72);
    ctx.fillStyle = '#be1914';
    ctx.fillRect(384, 20, 128, 72);

    // Concrete base plinth & shadow seams
    ctx.fillStyle = '#474e58';
    ctx.fillRect(0, 92, 512, 36);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (var x = 0; x < 512; x += 128) {
      ctx.fillRect(x, 0, 5, 128);
    }

    // Fictional motorsport sponsor chevrons
    ctx.fillStyle = '#e5e8ee';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('APEX', 26, 65);
    ctx.fillStyle = '#be1914';
    ctx.fillText('CHRONO', 142, 65);
    ctx.fillStyle = '#e5e8ee';
    ctx.fillText('AERO', 284, 65);
    ctx.fillStyle = '#e6b832';
    ctx.fillText('VORTEX', 396, 65);

    // Top metallic rail highlight
    ctx.fillStyle = '#c8cfd9';
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, 10, 512, 5);

    return configureTexture(new THREE.CanvasTexture(c), 1, 1, maxAniso, true);
  }

  function createCarbonMaps(maxAniso) {
    var size = 128;
    var c = createCanvas(size, size);
    var ctx = c.getContext('2d');
    var hc = createCanvas(size, size);
    var hCtx = hc.getContext('2d');
    var rc = createCanvas(size, size);
    var rCtx = rc.getContext('2d');

    ctx.fillStyle = '#15181d';
    ctx.fillRect(0, 0, size, size);
    hCtx.fillStyle = 'rgb(110,110,110)';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = 'rgb(122,122,122)';
    rCtx.fillRect(0, 0, size, size);

    var step = 8;
    for (var y = 0; y < size; y += step) {
      for (var x = 0; x < size; x += step) {
        var diag = ((x / step) + (y / step)) % 4;
        var warp = diag < 2;
        ctx.fillStyle = warp ? '#252a34' : '#0f1116';
        ctx.fillRect(x, y, step - 1, step - 1);
        ctx.fillStyle = warp ? '#313744' : '#181c23';
        ctx.fillRect(x + 1, y + 1, step - 3, 2);

        hCtx.fillStyle = warp ? 'rgb(210,210,210)' : 'rgb(70,70,70)';
        hCtx.fillRect(x + 1, y + 1, step - 2, step - 2);

        // Weave direction gives subtle anisotropic-like sheen shift
        rCtx.fillStyle = warp ? 'rgb(88,88,88)' : 'rgb(142,142,142)';
        rCtx.fillRect(x, y, step, step);
      }
    }

    return {
      map: configureTexture(new THREE.CanvasTexture(c), 4, 4, maxAniso, true),
      normalMap: createNormalMapFromHeight(hc, 1.5, 4, 4, maxAniso),
      roughnessMap: configureTexture(new THREE.CanvasTexture(rc), 4, 4, maxAniso, false)
    };
  }

  function createCarbonTexture(maxAniso) {
    return createCarbonMaps(maxAniso).map;
  }

  function createTyreSidewallTexture(compoundColor) {
    var size = 512;
    var c = createCanvas(size, size);
    var ctx = c.getContext('2d');
    var cx = size / 2;
    var cy = size / 2;

    ctx.fillStyle = '#14161a';
    ctx.fillRect(0, 0, size, size);

    // Subtle molded radial sidewall rings
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 4;
    [224, 210, 174, 156].forEach(function (r) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Iconic compound color ring
    ctx.strokeStyle = compoundColor || '#d91616';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 194, 0.25, Math.PI - 0.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 194, Math.PI + 0.25, Math.PI * 2 - 0.25);
    ctx.stroke();

    // Fictional crisp white tyre spec arc markings
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(232,236,242,0.85)';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('APEX ZERO', 0, -168);
    ctx.fillStyle = compoundColor || '#d91616';
    ctx.fillText('GP SPEC', 0, 190);
    ctx.restore();

    var tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    return tex;
  }

  function createTyreTreadTexture(maxAniso) {
    var size = 256;
    var c = createCanvas(size, size);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#15171b';
    ctx.fillRect(0, 0, size, size);
    var rand = makeRng(6262);
    for (var i = 0; i < 4000; i++) {
      var x = rand() * size;
      var y = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(42,45,52,0.28)' : 'rgba(8,9,12,0.34)';
      ctx.fillRect(x, y, 2, 1);
    }
    // Subtle circumferential heat-graining streaks
    for (var s = 0; s < 16; s++) {
      var sy = (s / 16) * size;
      ctx.fillStyle = s % 2 === 0 ? 'rgba(28,30,36,0.20)' : 'rgba(8,8,10,0.25)';
      ctx.fillRect(0, sy, size, 4);
    }
    return configureTexture(new THREE.CanvasTexture(c), 2, 1, maxAniso, true);
  }

  function createBrakeDiscTexture() {
    var size = 256;
    var c = createCanvas(size, size);
    var ctx = c.getContext('2d');
    var cx = size / 2;
    var cy = size / 2;
    ctx.fillStyle = '#383431';
    ctx.fillRect(0, 0, size, size);

    // Brushed carbon-ceramic rings
    for (var r = 46; r < 116; r += 6) {
      ctx.strokeStyle = r % 12 === 0 ? '#4a4540' : '#2a2624';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Drilled cooling perforations
    ctx.fillStyle = '#111112';
    for (var a = 0; a < 16; a++) {
      var ang = (a / 16) * Math.PI * 2;
      for (var d = 0; d < 3; d++) {
        var rr = 58 + d * 19;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ang + d * 0.14) * rr, cy + Math.sin(ang + d * 0.14) * rr, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    var tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSponsorBoardTexture(label, bgHex, accentHex, textHex, maxAniso) {
    var c = createCanvas(512, 128);
    var ctx = c.getContext('2d');
    ctx.fillStyle = bgHex || '#161b24';
    ctx.fillRect(0, 0, 512, 128);

    // Diagonal motorsport stripe accent
    ctx.fillStyle = accentHex || '#d11210';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(108, 0);
    ctx.lineTo(68, 128);
    ctx.lineTo(0, 128);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(476, 0);
    ctx.lineTo(512, 0);
    ctx.lineTo(512, 128);
    ctx.lineTo(444, 128);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = textHex || '#f0f3f7';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label || 'APEX', 268, 66);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 508, 124);

    return configureTexture(new THREE.CanvasTexture(c), 1, 1, maxAniso, true);
  }

  function createDistanceBoardTexture(dist) {
    var c = createCanvas(256, 160);
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#0d1118';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#e10600';
    ctx.fillRect(0, 0, 256, 18);
    ctx.fillRect(0, 142, 256, 18);
    ctx.fillStyle = '#f2f5f8';
    ctx.font = 'bold 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(dist), 128, 84);
    var tex = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createBuildingFacadeTexture(baseHex, stripeHex) {
    var c = createCanvas(256, 256);
    var ctx = c.getContext('2d');
    ctx.fillStyle = baseHex || '#cfd5de';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle panel seams
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 2;
    for (var sx = 0; sx < 256; sx += 32) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, 256);
      ctx.stroke();
    }

    // Garage bay doors bottom with slatted texture
    for (var i = 0; i < 4; i++) {
      var bx = 12 + i * 62;
      ctx.fillStyle = '#181e28';
      ctx.fillRect(bx, 148, 48, 108);
      ctx.fillStyle = '#252e3d';
      for (var sy = 154; sy < 248; sy += 10) {
        ctx.fillRect(bx + 3, sy, 42, 4);
      }
      ctx.fillStyle = 'rgba(255, 224, 150, 0.25)';
      ctx.fillRect(bx + 8, 160, 32, 6);
    }

    // Team stripe
    ctx.fillStyle = stripeHex || '#c81410';
    ctx.fillRect(0, 120, 256, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, 120, 256, 3);

    // Upper hospitality glass windows with subtle sky reflection gradient
    for (var j = 0; j < 4; j++) {
      var wx = 14 + j * 62;
      var wg = ctx.createLinearGradient(wx, 42, wx + 48, 98);
      wg.addColorStop(0, '#3a648c');
      wg.addColorStop(0.5, '#203850');
      wg.addColorStop(1, '#182636');
      ctx.fillStyle = wg;
      ctx.fillRect(wx, 42, 48, 56);
      ctx.fillStyle = 'rgba(210, 234, 255, 0.20)';
      ctx.fillRect(wx + 4, 46, 12, 48);
    }

    // Roof trim
    ctx.fillStyle = '#232934';
    ctx.fillRect(0, 0, 256, 18);
    return configureTexture(new THREE.CanvasTexture(c), 1, 1, 4, true);
  }

  window.ApexTextures = {
    createAsphaltMaps: createAsphaltMaps,
    createAsphaltTexture: createAsphaltTexture,
    createPitAsphaltTexture: createPitAsphaltTexture,
    createKerbMaps: createKerbMaps,
    createKerbTexture: createKerbTexture,
    createGrassMaps: createGrassMaps,
    createGrassTexture: createGrassTexture,
    createGravelMaps: createGravelMaps,
    createGravelTexture: createGravelTexture,
    createStartLineTexture: createStartLineTexture,
    createBarrierTexture: createBarrierTexture,
    createCarbonMaps: createCarbonMaps,
    createCarbonTexture: createCarbonTexture,
    createTyreSidewallTexture: createTyreSidewallTexture,
    createTyreTreadTexture: createTyreTreadTexture,
    createBrakeDiscTexture: createBrakeDiscTexture,
    createSponsorBoardTexture: createSponsorBoardTexture,
    createDistanceBoardTexture: createDistanceBoardTexture,
    createBuildingFacadeTexture: createBuildingFacadeTexture
  };
})();
