(function () {
  'use strict';

  /**
   * Lightweight custom Three.js r149 post-processing pipeline:
   * - Offscreen scene render target
   * - Subtle HDR bright-pass + separable 2-pass Gaussian bloom
   * - Speed-sensitive radial motion blur streaks
   * - Subtle cinematic vignette
   * - Balanced ACES Filmic tone mapping + sRGB output
   * Automatically bypasses safely if WebGLRenderTarget fails.
   */
  function createPostFX(renderer) {
    var ready = false;
    var sceneTarget = null;
    var bloomA = null;
    var bloomB = null;
    var orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var quadGeo = new THREE.PlaneGeometry(2, 2);

    var brightScene = new THREE.Scene();
    var blurScene = new THREE.Scene();
    var compScene = new THREE.Scene();

    var brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: 0.86 }
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse;',
        'uniform float uThreshold;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
        '  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));',
        '  float knee = smoothstep(uThreshold, uThreshold + 0.35, luma);',
        '  gl_FragColor = vec4(c * knee, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false,
      depthWrite: false
    });
    brightScene.add(new THREE.Mesh(quadGeo, brightMat));

    var blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uTexel: { value: new THREE.Vector2(1 / 320, 1 / 180) }
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse;',
        'uniform vec2 uDirection;',
        'uniform vec2 uTexel;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec2 stepUv = uDirection * uTexel * 1.8;',
        '  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;',
        '  sum += texture2D(tDiffuse, vUv + stepUv * 1.0).rgb * 0.1945946;',
        '  sum += texture2D(tDiffuse, vUv - stepUv * 1.0).rgb * 0.1945946;',
        '  sum += texture2D(tDiffuse, vUv + stepUv * 2.0).rgb * 0.1216216;',
        '  sum += texture2D(tDiffuse, vUv - stepUv * 2.0).rgb * 0.1216216;',
        '  sum += texture2D(tDiffuse, vUv + stepUv * 3.0).rgb * 0.054054;',
        '  sum += texture2D(tDiffuse, vUv - stepUv * 3.0).rgb * 0.054054;',
        '  sum += texture2D(tDiffuse, vUv + stepUv * 4.0).rgb * 0.016216;',
        '  sum += texture2D(tDiffuse, vUv - stepUv * 4.0).rgb * 0.016216;',
        '  gl_FragColor = vec4(sum, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false,
      depthWrite: false
    });
    blurScene.add(new THREE.Mesh(quadGeo, blurMat));

    var compMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uBloomStrength: { value: 0.22 },
        uMotionStrength: { value: 0.0 },
        uExposure: { value: 0.96 }
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tScene;',
        'uniform sampler2D tBloom;',
        'uniform float uBloomStrength;',
        'uniform float uMotionStrength;',
        'uniform float uExposure;',
        'varying vec2 vUv;',
        'vec3 acesFilm(vec3 x) {',
        '  const float a = 2.51;',
        '  const float b = 0.03;',
        '  const float c = 2.43;',
        '  const float d = 0.59;',
        '  const float e = 0.14;',
        '  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);',
        '}',
        'void main() {',
        '  vec3 col;',
        '  if (uMotionStrength > 0.002) {',
        '    vec2 fromCenter = vUv - vec2(0.5);',
        '    float edge = clamp(length(fromCenter) * 1.45, 0.0, 1.0);',
        '    vec2 dir = fromCenter * uMotionStrength * edge;',
        '    col  = texture2D(tScene, vUv).rgb * 0.40;',
        '    col += texture2D(tScene, vUv - dir * 0.5).rgb * 0.22;',
        '    col += texture2D(tScene, vUv - dir * 1.0).rgb * 0.18;',
        '    col += texture2D(tScene, vUv - dir * 1.6).rgb * 0.12;',
        '    col += texture2D(tScene, vUv - dir * 2.2).rgb * 0.08;',
        '  } else {',
        '    col = texture2D(tScene, vUv).rgb;',
        '  }',
        '  vec3 bloom = texture2D(tBloom, vUv).rgb;',
        '  col += bloom * uBloomStrength;',
        '  // Subtle cinematic vignette',
        '  float vig = smoothstep(0.95, 0.35, length(vUv - vec2(0.5)));',
        '  col *= mix(0.86, 1.0, vig);',
        '  // ACES Filmic tone mapping + crisp sRGB output',
        '  col = acesFilm(col * uExposure);',
        '  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n'),
      depthTest: false,
      depthWrite: false
    });
    compScene.add(new THREE.Mesh(quadGeo, compMat));

    function setSize(pixelW, pixelH) {
      var w = Math.max(2, Math.floor(pixelW));
      var h = Math.max(2, Math.floor(pixelH));
      var bw = Math.max(2, Math.floor(w * 0.25));
      var bh = Math.max(2, Math.floor(h * 0.25));
      try {
        if (sceneTarget) sceneTarget.dispose();
        if (bloomA) bloomA.dispose();
        if (bloomB) bloomB.dispose();

        var rtOpts = {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          depthBuffer: true,
          stencilBuffer: false
        };
        var bOpts = {
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          format: THREE.RGBAFormat,
          depthBuffer: false,
          stencilBuffer: false
        };

        sceneTarget = new THREE.WebGLRenderTarget(w, h, rtOpts);
        bloomA = new THREE.WebGLRenderTarget(bw, bh, bOpts);
        bloomB = new THREE.WebGLRenderTarget(bw, bh, bOpts);
        blurMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
        ready = true;
      } catch (_) {
        ready = false;
      }
    }

    function render(scene, camera, opts) {
      opts = opts || {};
      var usePost = ready && (opts.bloom || opts.motionBlur);
      if (!usePost) {
        if (THREE.ACESFilmicToneMapping) renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = opts.exposure || 0.96;
        if (THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }

      // Render raw linear scene into offscreen target (tone-map ONCE in final composite)
      var prevTone = renderer.toneMapping;
      var prevEnc = renderer.outputEncoding;
      renderer.toneMapping = THREE.NoToneMapping;
      if (THREE.LinearEncoding) renderer.outputEncoding = THREE.LinearEncoding;

      renderer.setRenderTarget(sceneTarget);
      renderer.clear();
      renderer.render(scene, camera);

      if (opts.bloom) {
        brightMat.uniforms.tDiffuse.value = sceneTarget.texture;
        renderer.setRenderTarget(bloomA);
        renderer.render(brightScene, orthoCam);

        blurMat.uniforms.tDiffuse.value = bloomA.texture;
        blurMat.uniforms.uDirection.value.set(1, 0);
        renderer.setRenderTarget(bloomB);
        renderer.render(blurScene, orthoCam);

        blurMat.uniforms.tDiffuse.value = bloomB.texture;
        blurMat.uniforms.uDirection.value.set(0, 1);
        renderer.setRenderTarget(bloomA);
        renderer.render(blurScene, orthoCam);
      }

      compMat.uniforms.tScene.value = sceneTarget.texture;
      compMat.uniforms.tBloom.value = bloomA.texture;
      compMat.uniforms.uBloomStrength.value = opts.bloom ? (opts.bloomStrength || 0.22) : 0.0;
      compMat.uniforms.uMotionStrength.value = opts.motionBlur ? (opts.motionStrength || 0.0) : 0.0;
      compMat.uniforms.uExposure.value = opts.exposure || 0.96;

      renderer.setRenderTarget(null);
      renderer.render(compScene, orthoCam);

      renderer.toneMapping = prevTone;
      renderer.outputEncoding = prevEnc;
    }

    return {
      isReady: function () { return ready; },
      setSize: setSize,
      render: render
    };
  }

  window.ApexPostFX = {
    createPostFX: createPostFX
  };
})();
