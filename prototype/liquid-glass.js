'use strict';

/* =========================================================================
   LiquidGlass Clear Optical Engine v3.0 (Inspired by 0kzh/glisse & iOS 26)
   - Locked exclusively to Apple Clear Liquid Glass (通透液态玻璃)
   - Analytical SDF Bevel Refraction: pull = bend * (1 - sqrt((2 - x) * x))
   - 3-Channel RGB Chromatic Dispersion via SVG <feDisplacementMap>
   - Real WebGL2 GLSL (#version 300 es) Specular Key/Fill Rim & Pointer Glint
   - Continuous Between-Options Liquid Glass Scrub Lens (Horizontal & Vertical)
   - Zero native <select> popups: Custom Clear Liquid Glass Popover Menus
   ========================================================================= */

(function (global) {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Exclusively Clear Liquid Glass (通透玻璃) optical parameters
  const CLEAR_OPTICS = Object.freeze({
    id: 'clear',
    label: '通透玻璃',
    blur: 5,
    bend: 24,
    depth: 20,
    dispersion: 0.34,
    saturate: 1.92,
    gain: 1.05,
    rimShine: 0.74,
    tintLight: 'rgba(255, 255, 255, 0.28)',
    tintDark: 'rgba(28, 28, 34, 0.36)'
  });

  let svgHost = null;
  let filterCounter = 0;
  const filterCache = new Map();
  const rimCache = new Map();
  const openDropdowns = new Set();

  /* -----------------------------------------------------------------------
     1. Exact Glisse SDF Geometry & Convex Bevel Optics
     ----------------------------------------------------------------------- */
  function signedBoxEdge(px, py, halfW, halfH, radius) {
    const r = Math.min(radius, halfW, halfH);
    const qx = Math.abs(px) - (halfW - r);
    const qy = Math.abs(py) - (halfH - r);
    const outLen = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    const inDist = Math.min(Math.max(qx, qy), 0);
    return outLen + inDist - r;
  }

  function outwardNormal(px, py, halfW, halfH, radius) {
    const r = Math.min(radius, halfW, halfH);
    const rx = Math.abs(px) - (halfW - r);
    const ry = Math.abs(py) - (halfH - r);
    const sx = px < 0 ? -1 : 1;
    const sy = py < 0 ? -1 : 1;
    if (rx > 0 && ry > 0) {
      const len = Math.hypot(rx, ry) || 1;
      return [sx * (rx / len), sy * (ry / len)];
    }
    return rx > ry ? [sx, 0] : [0, sy];
  }

  function buildDisplacementMaps(width, height, radius, depth) {
    const w = Math.max(32, Math.min(320, Math.round(width)));
    const h = Math.max(24, Math.min(320, Math.round(height)));
    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const clampedR = Math.min(radius, width * 0.5, height * 0.5);
    const scaleMin = Math.min(w / Math.max(width, 1), h / Math.max(height, 1));
    const r = Math.min(clampedR * scaleMin, halfW, halfH);
    const d = Math.max(4, Math.min(depth, Math.min(halfW, halfH)));

    const cX = document.createElement('canvas');
    cX.width = w;
    cX.height = h;
    const ctxX = cX.getContext('2d');
    const imgX = ctxX.createImageData(w, h);

    const cY = document.createElement('canvas');
    cY.width = w;
    cY.height = h;
    const ctxY = cY.getContext('2d');
    const imgY = ctxY.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - halfW;
        const py = y + 0.5 - halfH;
        const edge = signedBoxEdge(px, py, halfW, halfH, r);
        const idx = (y * w + x) * 4;
        if (edge > 0) {
          imgX.data[idx] = 128; imgX.data[idx + 1] = 128; imgX.data[idx + 2] = 128; imgX.data[idx + 3] = 255;
          imgY.data[idx] = 128; imgY.data[idx + 1] = 128; imgY.data[idx + 2] = 128; imgY.data[idx + 3] = 255;
          continue;
        }
        const t = Math.min(1, Math.max(0, -edge / d));
        const pull = 1 - Math.sqrt((2 - t) * t);
        const [nx, ny] = outwardNormal(px, py, halfW, halfH, r);
        const dx = Math.round(128 - nx * pull * 127);
        const dy = Math.round(128 - ny * pull * 127);
        imgX.data[idx] = Math.max(0, Math.min(255, dx));
        imgX.data[idx + 1] = 128; imgX.data[idx + 2] = 128; imgX.data[idx + 3] = 255;
        imgY.data[idx] = Math.max(0, Math.min(255, dy));
        imgY.data[idx + 1] = 128; imgY.data[idx + 2] = 128; imgY.data[idx + 3] = 255;
      }
    }

    ctxX.putImageData(imgX, 0, 0);
    ctxY.putImageData(imgY, 0, 0);
    return { acrossUrl: cX.toDataURL('image/png'), downUrl: cY.toDataURL('image/png') };
  }

  function buildRimTexture(width, height, radius, intensity, isDark) {
    const clampedR = Math.min(radius, width * 0.5, height * 0.5);
    const key = `${Math.round(width / 12)}x${Math.round(height / 12)}_${Math.round(clampedR)}_${Math.round(intensity * 100)}_${isDark ? 'd' : 'l'}`;
    if (rimCache.has(key)) return rimCache.get(key);

    const w = Math.max(48, Math.min(360, Math.round(width)));
    const h = Math.max(28, Math.min(360, Math.round(height)));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);

    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const scaleMin = Math.min(w / Math.max(width, 1), h / Math.max(height, 1));
    const r = Math.min(clampedR * scaleMin, halfW, halfH);
    const lineW = 1.9;
    const glowW = Math.max(6, Math.min(18, Math.min(w, h) * 0.16));

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - halfW;
        const py = y + 0.5 - halfH;
        const edge = signedBoxEdge(px, py, halfW, halfH, r);
        const idx = (y * w + x) * 4;
        if (edge > 0.5) continue;

        const [nx, ny] = outwardNormal(px, py, halfW, halfH, r);
        const keyLit = Math.max(0, nx * -0.7071 + ny * -0.7071);
        const fillLit = Math.max(0, nx * 0.7071 + ny * 0.7071);
        const line = Math.max(0, Math.min(1, 1 + edge / lineW));
        const glow = Math.max(0, Math.min(1, 1 + edge / glowW));
        const spec = intensity * (0.32 + 0.68 * Math.max(keyLit, 0.62 * fillLit)) * Math.max(line * line, 0.4 * glow * glow);
        const alpha = Math.min(1, spec * (isDark ? 0.92 : 1.08));

        if (!isDark && edge > -1.3 && alpha < 0.25) {
          img.data[idx] = 15; img.data[idx + 1] = 23; img.data[idx + 2] = 42;
          img.data[idx + 3] = Math.round(30 * (1 - Math.abs(edge) / 1.3));
        } else {
          img.data[idx] = 255; img.data[idx + 1] = 255; img.data[idx + 2] = 255;
          img.data[idx + 3] = Math.round(alpha * 255);
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    const dataUrl = `url("${canvas.toDataURL('image/png')}")`;
    if (rimCache.size > 90) rimCache.clear();
    rimCache.set(key, dataUrl);
    return dataUrl;
  }

  /* -----------------------------------------------------------------------
     2. SVG 3-Channel RGB Chromatic Refraction Filter Graph
     ----------------------------------------------------------------------- */
  function ensureSvgHost() {
    if (svgHost && svgHost.isConnected) return svgHost;
    svgHost = document.createElementNS(SVG_NS, 'svg');
    svgHost.setAttribute('aria-hidden', 'true');
    svgHost.setAttribute('width', '0');
    svgHost.setAttribute('height', '0');
    svgHost.style.cssText = 'position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;';
    svgHost.appendChild(document.createElementNS(SVG_NS, 'defs'));
    document.body.appendChild(svgHost);
    return svgHost;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function getOrCreateRefractionFilter(width, height, radius) {
    const wKey = Math.max(40, Math.round(width / 24) * 24);
    const hKey = Math.max(32, Math.round(height / 20) * 20);
    const rKey = Math.round(radius);
    const cacheKey = `clear_${wKey}x${hKey}_r${rKey}`;
    if (filterCache.has(cacheKey)) return filterCache.get(cacheKey);

    const defs = ensureSvgHost().firstChild;
    const id = `lg-refract-${++filterCounter}`;
    const maps = buildDisplacementMaps(wKey, hKey, rKey, CLEAR_OPTICS.depth);

    const filter = svgEl('filter', {
      id, x: '0%', y: '0%', width: '100%', height: '100%',
      primitiveUnits: 'objectBoundingBox',
      'color-interpolation-filters': 'sRGB'
    });

    filter.append(
      svgEl('feImage', { href: maps.acrossUrl, preserveAspectRatio: 'none', x: '0', y: '0', width: '1', height: '1', result: 'mapX' }),
      svgEl('feImage', { href: maps.downUrl, preserveAspectRatio: 'none', x: '0', y: '0', width: '1', height: '1', result: 'mapY' })
    );

    const disp = CLEAR_OPTICS.dispersion;
    const scales = [1 + 0.24 * disp, 1 + 0.11 * disp, 1];
    const masks = [
      '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
      '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
      '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'
    ];

    scales.forEach((mul, i) => {
      const sx = (CLEAR_OPTICS.bend / Math.max(wKey, 60)) * mul;
      const sy = (CLEAR_OPTICS.bend / Math.max(hKey, 40)) * mul;
      filter.append(
        svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'mapX', scale: sx.toFixed(4), xChannelSelector: 'R', yChannelSelector: 'G', result: `dx-${i}` }),
        svgEl('feDisplacementMap', { in: `dx-${i}`, in2: 'mapY', scale: sy.toFixed(4), xChannelSelector: 'G', yChannelSelector: 'R', result: `dxy-${i}` }),
        svgEl('feColorMatrix', { in: `dxy-${i}`, type: 'matrix', values: masks[i], result: `ch-${i}` })
      );
    });

    filter.append(
      svgEl('feBlend', { in: 'ch-0', in2: 'ch-1', mode: 'screen', result: 'rg' }),
      svgEl('feBlend', { in: 'rg', in2: 'ch-2', mode: 'screen', result: 'refracted' })
    );

    defs.appendChild(filter);
    filterCache.set(cacheKey, id);
    return id;
  }

  /* -----------------------------------------------------------------------
     3. WebGL2 GLSL (#version 300 es) Clear Specular & Dispersion Rim Shader
     ----------------------------------------------------------------------- */
  const GLSL_VERT = `#version 300 es
    out vec2 vUv;
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
      vUv = vec2(p.x + 1.0, 1.0 - p.y) * 0.5;
      gl_Position = vec4(p, 0.0, 1.0);
    }`;

  const GLSL_FRAG = `#version 300 es
    precision highp float;
    uniform vec2 uSize;
    uniform float uRadius;
    uniform float uDepth;
    uniform float uSplit;
    uniform float uShine;
    uniform vec2 uPointer;
    uniform float uTime;
    uniform float uDark;
    in vec2 vUv;
    out vec4 outColor;

    float sdRoundBox(vec2 p, vec2 b, float r) {
      vec2 q = abs(p) - b + r;
      return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    }

    void main() {
      vec2 pt = vUv * uSize;
      vec2 center = uSize * 0.5;
      vec2 from = pt - center;
      float r = min(uRadius, min(center.x, center.y));
      float edge = sdRoundBox(from, center, r);
      if (edge > 0.5) discard;

      vec2 q = abs(from) - center + r;
      vec2 outN = (q.x > 0.0 && q.y > 0.0)
        ? sign(from) * normalize(q)
        : (q.x > q.y ? vec2(sign(from.x), 0.0) : vec2(0.0, sign(from.y)));

      float x = clamp(-edge / max(uDepth, 1.0), 0.0, 1.0);
      float pull = 1.0 - sqrt((2.0 - x) * x);

      float line = clamp(1.0 + edge / 1.9, 0.0, 1.0);
      float glow = clamp(1.0 + edge / max(uDepth * 0.72, 8.0), 0.0, 1.0);
      float keyL = clamp(dot(outN, vec2(-0.7071, -0.7071)), 0.0, 1.0);
      float fillL = clamp(dot(outN, vec2(0.7071, 0.7071)), 0.0, 1.0);

      vec2 toPtr = normalize(uPointer - pt + vec2(0.0001));
      float ptrDist = length(uPointer - pt) / max(uSize.x, uSize.y);
      float ptrGlow = exp(-ptrDist * 3.6) * 0.44;
      float ptrRim = clamp(dot(outN, -toPtr), 0.0, 1.0) * exp(-ptrDist * 2.1) * 0.72;

      float lit = uShine * (0.30 + 0.70 * max(keyL, 0.62 * fillL) + ptrRim) * max(line * line, 0.44 * glow * glow);
      float band = pull * (1.0 - x) * uSplit * 0.36;
      vec3 prism = vec3(
        0.92 + band * (0.85 + 0.15 * sin(uTime * 0.7)),
        0.97 + band * 0.4,
        1.00 + band * (1.15 + 0.15 * cos(uTime * 0.7))
      );

      vec3 sheenCol = mix(prism, vec3(1.0), 0.52);
      float a = clamp(lit + ptrGlow * 0.25 + band * 0.3, 0.0, uDark > 0.5 ? 0.62 : 0.76);
      float aa = clamp(0.5 - edge, 0.0, 1.0);
      outColor = vec4(sheenCol * a * aa, a * aa);
    }`;

  let sharedGL = undefined;
  function getWebGLContext() {
    if (sharedGL !== undefined) return sharedGL;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
      if (!gl) { sharedGL = null; return null; }
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
      };
      const vs = compile(gl.VERTEX_SHADER, GLSL_VERT);
      const fs = compile(gl.FRAGMENT_SHADER, GLSL_FRAG);
      if (!vs || !fs) { sharedGL = null; return null; }
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { sharedGL = null; return null; }
      gl.useProgram(prog);
      const uniforms = {};
      for (const u of ['uSize', 'uRadius', 'uDepth', 'uSplit', 'uShine', 'uPointer', 'uTime', 'uDark']) {
        uniforms[u] = gl.getUniformLocation(prog, u);
      }
      sharedGL = { canvas, gl, prog, uniforms };
      return sharedGL;
    } catch {
      sharedGL = null;
      return null;
    }
  }

  function renderWebGLRimOverlay(targetCanvas, rect, radius, pointer, isDark) {
    const engine = getWebGLContext();
    if (!engine) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(rect.width * dpr));
    const ph = Math.max(1, Math.round(rect.height * dpr));
    if (targetCanvas.width !== pw || targetCanvas.height !== ph) {
      targetCanvas.width = pw;
      targetCanvas.height = ph;
    }
    const { canvas: glCanvas, gl, uniforms } = engine;
    if (glCanvas.width < pw || glCanvas.height < ph) {
      glCanvas.width = Math.max(glCanvas.width, pw);
      glCanvas.height = Math.max(glCanvas.height, ph);
    }
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.uSize, rect.width, rect.height);
    gl.uniform1f(uniforms.uRadius, radius);
    gl.uniform1f(uniforms.uDepth, CLEAR_OPTICS.depth);
    gl.uniform1f(uniforms.uSplit, CLEAR_OPTICS.dispersion);
    gl.uniform1f(uniforms.uShine, CLEAR_OPTICS.rimShine);
    gl.uniform2f(uniforms.uPointer, pointer ? pointer.x : rect.width * 0.24, pointer ? pointer.y : rect.height * 0.2);
    gl.uniform1f(uniforms.uTime, performance.now() * 0.001);
    gl.uniform1f(uniforms.uDark, isDark ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const ctx2d = targetCanvas.getContext('2d');
    if (!ctx2d) return false;
    ctx2d.clearRect(0, 0, pw, ph);
    ctx2d.drawImage(glCanvas, 0, glCanvas.height - ph, pw, ph, 0, 0, pw, ph);
    return true;
  }

  /* -----------------------------------------------------------------------
     4. Apply Clear Liquid Glass Optics to DOM Surfaces
     ----------------------------------------------------------------------- */
  function decorateGlassSurface(el) {
    if (!el || !el.isConnected) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 12 || rect.height < 12) return;

    const style = getComputedStyle(el);
    const parsedR = parseFloat(style.borderTopLeftRadius);
    const radius = Number.isFinite(parsedR) ? Math.min(parsedR, rect.width * 0.5, rect.height * 0.5) : 0;
    const isDark = el.dataset.glassTone === 'dark' || el.classList.contains('lg-dark');

    if (el.dataset.noRefract !== '1') {
      const filterId = getOrCreateRefractionFilter(rect.width, rect.height, radius);
      el.style.setProperty('--lg-refract-url', `url(#${filterId})`);
    }
    if (el.dataset.noRim !== '1' && radius >= 4) {
      el.style.setProperty('--lg-rim-img', buildRimTexture(rect.width, rect.height, radius, CLEAR_OPTICS.rimShine, isDark));
    } else {
      el.style.setProperty('--lg-rim-img', 'none');
    }
    el.dataset.lgReady = '1';

    if (el.dataset.glShader === '1') {
      let c = el.querySelector(':scope > canvas.lg-gl-canvas');
      if (!c) {
        c = document.createElement('canvas');
        c.className = 'lg-gl-canvas';
        c.setAttribute('aria-hidden', 'true');
        el.prepend(c);
      }
      renderWebGLRimOverlay(c, rect, radius, null, isDark);
      if (!el.dataset.glBound) {
        el.dataset.glBound = '1';
        let raf = 0;
        el.addEventListener('pointermove', (ev) => {
          const r2 = el.getBoundingClientRect();
          const px = ev.clientX - r2.left;
          const py = ev.clientY - r2.top;
          el.style.setProperty('--lg-mx', `${((px / Math.max(r2.width, 1)) * 100).toFixed(1)}%`);
          el.style.setProperty('--lg-my', `${((py / Math.max(r2.height, 1)) * 100).toFixed(1)}%`);
          if (!raf) {
            raf = requestAnimationFrame(() => {
              raf = 0;
              renderWebGLRimOverlay(c, r2, radius, { x: px, y: py }, isDark);
            });
          }
        });
      }
    }
  }

  function applyClearTokens() {
    const html = document.documentElement;
    html.dataset.glassStyle = 'clear';
    html.style.setProperty('--lg-blur', `${CLEAR_OPTICS.blur}px`);
    html.style.setProperty('--lg-saturate', String(CLEAR_OPTICS.saturate));
    html.style.setProperty('--lg-gain', String(CLEAR_OPTICS.gain));
    html.style.setProperty('--lg-tint-light', CLEAR_OPTICS.tintLight);
    html.style.setProperty('--lg-tint-dark', CLEAR_OPTICS.tintDark);
  }

  /* -----------------------------------------------------------------------
     5. Custom Clear Liquid Glass Select Popover (Replaces ALL native <select>)
     ----------------------------------------------------------------------- */
  function closeAllDropdowns(except = null) {
    for (const ctrl of Array.from(openDropdowns)) {
      if (ctrl !== except) ctrl.close();
    }
  }

  function enhanceSelect(selectEl) {
    if (!selectEl || selectEl.dataset.lgEnhanced === '1') return;
    selectEl.dataset.lgEnhanced = '1';

    const isDark = selectEl.classList.contains('ub-demo-select') || selectEl.dataset.glassTone === 'dark';
    const isHeroLoc = selectEl.id === 'heroLocation';
    const isCompact = selectEl.dataset.size === 'sm' || selectEl.classList.contains('lg-select-sm');

    const wrap = document.createElement('div');
    wrap.className = `lg-select-wrap ${isDark ? 'lg-dark' : ''} ${isHeroLoc ? 'lg-select-hero' : ''} ${isCompact ? 'lg-select-compact' : ''}`;
    if (selectEl.style.width) wrap.style.width = selectEl.style.width;

    selectEl.parentNode.insertBefore(wrap, selectEl);
    selectEl.classList.add('lg-native-select-hidden');
    selectEl.tabIndex = -1;
    wrap.appendChild(selectEl);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = `lg-select-trigger lg-surface ${isDark ? 'lg-dark' : ''}`;
    trigger.dataset.glShader = '1';
    if (isDark) trigger.dataset.glassTone = 'dark';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (selectEl.getAttribute('aria-label')) trigger.setAttribute('aria-label', selectEl.getAttribute('aria-label'));
    if (selectEl.id) trigger.dataset.forSelect = selectEl.id;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'lg-select-value';

    const chev = document.createElement('span');
    chev.className = 'lg-select-chev';
    chev.setAttribute('aria-hidden', 'true');
    chev.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.25L8 9.75L11.5 6.25"/></svg>`;

    trigger.append(labelSpan, chev);
    wrap.appendChild(trigger);

    let popover = null;
    let isOpen = false;

    const getOptions = () => Array.from(selectEl.options).map((opt, index) => ({
      index, value: opt.value, label: opt.textContent, disabled: opt.disabled, selected: opt.selected
    }));

    const syncLabel = () => {
      const selected = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
      labelSpan.textContent = selected ? selected.textContent : '请选择';
      trigger.classList.toggle('is-placeholder', !selectEl.value);
    };

    const positionPopover = () => {
      if (!popover) return;
      const r = trigger.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const popWidth = Math.max(r.width, 184);
      const maxH = Math.min(310, vh - 32);
      popover.style.width = `${Math.min(popWidth, vw - 20)}px`;
      popover.style.maxHeight = `${maxH}px`;

      const popRect = popover.getBoundingClientRect();
      const popH = Math.min(popRect.height || 240, maxH);
      const spaceBelow = vh - r.bottom - 12;
      const spaceAbove = r.top - 12;
      const openUp = spaceBelow < popH && spaceAbove > spaceBelow;

      let left = r.left;
      if (left + popWidth > vw - 10) left = Math.max(10, vw - popWidth - 10);

      popover.style.left = `${Math.round(left)}px`;
      if (openUp) {
        popover.style.top = `${Math.max(10, Math.round(r.top - popH - 8))}px`;
        popover.dataset.side = 'top';
      } else {
        popover.style.top = `${Math.round(r.bottom + 8)}px`;
        popover.dataset.side = 'bottom';
      }
      decorateGlassSurface(popover);
    };

    const controller = {
      syncLabel,
      close() {
        if (!isOpen) return;
        isOpen = false;
        openDropdowns.delete(controller);
        trigger.setAttribute('aria-expanded', 'false');
        trigger.classList.remove('is-open');
        if (popover) {
          const pRef = popover;
          popover = null;
          pRef.classList.remove('is-visible');
          pRef.classList.add('is-closing');
          setTimeout(() => pRef.remove(), 180);
        }
      },
      open() {
        if (isOpen || selectEl.disabled) return;
        closeAllDropdowns(controller);
        isOpen = true;
        openDropdowns.add(controller);
        trigger.setAttribute('aria-expanded', 'true');
        trigger.classList.add('is-open');

        const hostDialog = selectEl.closest('dialog[open]');
        const mountParent = hostDialog || document.body;

        popover = document.createElement('div');
        popover.className = `lg-menu-popover lg-surface ${isDark ? 'lg-dark' : ''}`;
        popover.dataset.glShader = '1';
        if (isDark) popover.dataset.glassTone = 'dark';
        popover.setAttribute('role', 'listbox');
        if (selectEl.id) popover.dataset.popoverFor = selectEl.id;

        const list = document.createElement('div');
        list.className = 'lg-menu-list';

        const slider = document.createElement('div');
        slider.className = 'lg-menu-hover-lens';
        slider.setAttribute('aria-hidden', 'true');
        list.appendChild(slider);

        const opts = getOptions();
        const selectedIdx = Math.max(0, selectEl.selectedIndex);

        const moveSliderTo = (btn) => {
          if (!btn) { slider.style.opacity = '0'; return; }
          slider.style.opacity = '1';
          slider.style.transform = `translateY(${btn.offsetTop}px)`;
          slider.style.height = `${btn.offsetHeight}px`;
        };

        const itemButtons = opts.map((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `lg-menu-option ${opt.selected ? 'is-selected' : ''}`;
          btn.setAttribute('role', 'option');
          btn.setAttribute('aria-selected', String(opt.selected));
          btn.dataset.value = opt.value;
          btn.disabled = opt.disabled;

          const check = document.createElement('span');
          check.className = 'lg-option-check';
          check.innerHTML = opt.selected
            ? `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5L6.5 11.5L12.5 4.8"/></svg>`
            : '';

          const txt = document.createElement('span');
          txt.className = 'lg-option-label';
          txt.textContent = opt.label;

          btn.append(check, txt);

          btn.addEventListener('pointerenter', () => moveSliderTo(btn));
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (opt.disabled) return;
            const changed = selectEl.value !== opt.value;
            selectEl.value = opt.value;
            selectEl.selectedIndex = opt.index;
            syncLabel();
            controller.close();
            if (changed) {
              selectEl.dispatchEvent(new Event('input', { bubbles: true }));
              selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            }
            trigger.focus();
          });

          list.appendChild(btn);
          return btn;
        });

        // Smooth continuous vertical glide even between menu options
        list.addEventListener('pointermove', (ev) => {
          const lr = list.getBoundingClientRect();
          const py = ev.clientY - lr.top;
          if (!itemButtons.length) return;
          let prev = itemButtons[0];
          let next = itemButtons[itemButtons.length - 1];
          for (let i = 0; i < itemButtons.length; i++) {
            const b = itemButtons[i];
            const mid = b.offsetTop + b.offsetHeight * 0.5;
            if (mid <= py) prev = b;
            if (mid >= py) { next = b; break; }
          }
          if (prev === next) {
            moveSliderTo(prev);
          } else {
            const m1 = prev.offsetTop + prev.offsetHeight * 0.5;
            const m2 = next.offsetTop + next.offsetHeight * 0.5;
            const t = Math.max(0, Math.min(1, (py - m1) / Math.max(m2 - m1, 1)));
            const h = prev.offsetHeight + (next.offsetHeight - prev.offsetHeight) * t;
            const top = prev.offsetTop + (next.offsetTop - prev.offsetTop) * t;
            slider.style.opacity = '1';
            slider.style.transform = `translateY(${top.toFixed(1)}px)`;
            slider.style.height = `${h.toFixed(1)}px`;
          }
        });

        popover.appendChild(list);
        mountParent.appendChild(popover);
        positionPopover();

        requestAnimationFrame(() => {
          if (!popover) return;
          popover.classList.add('is-visible');
          const activeBtn = itemButtons[selectedIdx] || itemButtons[0];
          if (activeBtn) {
            moveSliderTo(activeBtn);
            activeBtn.scrollIntoView({ block: 'nearest' });
          }
          decorateGlassSurface(popover);
        });
      }
    };

    trigger.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (isOpen) controller.close();
      else controller.open();
    });
    trigger.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (!isOpen) controller.open();
      } else if (ev.key === 'Escape') {
        controller.close();
      }
    });

    selectEl.addEventListener('change', syncLabel);
    new MutationObserver(() => syncLabel()).observe(selectEl, { childList: true, subtree: true, attributes: true });
    selectEl._lgController = controller;
    syncLabel();
    requestAnimationFrame(() => decorateGlassSurface(trigger));
  }

  function enhanceAllSelects(root = document) {
    root.querySelectorAll('select:not([data-lg-enhanced="1"])').forEach((sel) => enhanceSelect(sel));
  }

  /* -----------------------------------------------------------------------
     6. Continuous Between-Options Clear Liquid Glass Scrub Lens
        Matches Image 2's translucent glowing clear-glass hover capsule when
        gliding mouse across & BETWEEN any two options in a tab bar / segmented
        control / sidebar nav!
     ----------------------------------------------------------------------- */
  function bindInteractiveScrubLens(container) {
    if (!container || container.dataset.lgScrubBound === '1') return;
    container.dataset.lgScrubBound = '1';

    const isVertical = container.classList.contains('lg-segmented-vertical');
    const isDark = container.classList.contains('lg-dark');

    const ensureHoverLens = () => {
      let lens = container.querySelector(':scope > .lg-seg-hover-lens');
      if (!lens) {
        lens = document.createElement('div');
        lens.className = `lg-seg-hover-lens lg-surface ${isDark ? 'lg-dark' : ''}`;
        if (isDark) lens.dataset.glassTone = 'dark';
        lens.setAttribute('aria-hidden', 'true');
        container.prepend(lens);
      }
      return lens;
    };

    const getItems = () => Array.from(container.querySelectorAll(':scope > button, :scope > .lg-seg-btn, :scope > .ub-nav-btn, :scope > .plat-nav-item'));

    let raf = 0;
    let lastEvent = null;

    const updateScrub = () => {
      raf = 0;
      if (!lastEvent) return;
      const items = getItems();
      if (!items.length) return;

      const lens = ensureHoverLens();
      const cRect = container.getBoundingClientRect();

      if (isVertical) {
        const py = lastEvent.clientY - cRect.top + container.scrollTop;
        let prev = items[0];
        let next = items[items.length - 1];
        for (let i = 0; i < items.length; i++) {
          const el = items[i];
          const mid = el.offsetTop + el.offsetHeight * 0.5;
          if (mid <= py) prev = el;
          if (mid >= py) { next = el; break; }
        }
        let top, h, stretch = 0;
        if (prev === next) {
          top = prev.offsetTop;
          h = prev.offsetHeight;
        } else {
          const m1 = prev.offsetTop + prev.offsetHeight * 0.5;
          const m2 = next.offsetTop + next.offsetHeight * 0.5;
          const t = Math.max(0, Math.min(1, (py - m1) / Math.max(m2 - m1, 1)));
          // Liquid surface tension stretch peaking at midpoint (t = 0.5) between two options
          const bridge = Math.sin(t * Math.PI);
          stretch = bridge * 6;
          h = prev.offsetHeight + (next.offsetHeight - prev.offsetHeight) * t + stretch;
          top = prev.offsetTop + (next.offsetTop - prev.offsetTop) * t - stretch * 0.5;
        }
        lens.style.opacity = '1';
        lens.style.width = `${Math.round(prev.offsetWidth)}px`;
        lens.style.height = `${Math.round(h)}px`;
        lens.style.transform = `translate3d(${Math.round(prev.offsetLeft)}px, ${top.toFixed(1)}px, 0) scale(${(1 + stretch * 0.004).toFixed(3)})`;
        lens.style.setProperty('--lg-mx', '50%');
        lens.style.setProperty('--lg-my', '35%');
      } else {
        const px = lastEvent.clientX - cRect.left + container.scrollLeft;
        let prev = items[0];
        let next = items[items.length - 1];
        for (let i = 0; i < items.length; i++) {
          const el = items[i];
          const mid = el.offsetLeft + el.offsetWidth * 0.5;
          if (mid <= px) prev = el;
          if (mid >= px) { next = el; break; }
        }
        let left, w, top, h, stretch = 0;
        if (prev === next) {
          left = prev.offsetLeft;
          w = prev.offsetWidth;
          top = prev.offsetTop;
          h = prev.offsetHeight;
        } else {
          const m1 = prev.offsetLeft + prev.offsetWidth * 0.5;
          const m2 = next.offsetLeft + next.offsetWidth * 0.5;
          const t = Math.max(0, Math.min(1, (px - m1) / Math.max(m2 - m1, 1)));
          // Continuous liquid bridge stretch when pointer glides across gap between two options
          const bridge = Math.sin(t * Math.PI);
          stretch = bridge * 10;
          w = prev.offsetWidth + (next.offsetWidth - prev.offsetWidth) * t + stretch;
          left = prev.offsetLeft + (next.offsetLeft - prev.offsetLeft) * t - stretch * 0.5;
          top = prev.offsetTop;
          h = prev.offsetHeight;
        }
        const relX = Math.max(0, Math.min(100, ((px - left) / Math.max(w, 1)) * 100));
        lens.style.opacity = '1';
        lens.style.width = `${Math.round(w)}px`;
        lens.style.height = `${Math.round(h)}px`;
        lens.style.transform = `translate3d(${left.toFixed(1)}px, ${Math.round(top)}px, 0) scaleY(${(1 + stretch * 0.005).toFixed(3)})`;
        lens.style.setProperty('--lg-mx', `${relX.toFixed(1)}%`);
        lens.style.setProperty('--lg-my', '30%');
      }

      if (!lens.dataset.lgReady) decorateGlassSurface(lens);
      container.classList.add('is-scrubbing');
    };

    container.addEventListener('pointermove', (ev) => {
      lastEvent = ev;
      if (!raf) raf = requestAnimationFrame(updateScrub);
    });

    container.addEventListener('pointerleave', () => {
      lastEvent = null;
      container.classList.remove('is-scrubbing');
      const lens = container.querySelector(':scope > .lg-seg-hover-lens');
      if (lens) lens.style.opacity = '0';
    });
  }

  function syncSlidingLens(container, instant = false) {
    if (!container || !container.isConnected) return;
    bindInteractiveScrubLens(container);
    let thumb = container.querySelector(':scope > .lg-sliding-thumb');
    let firstCreate = false;
    if (!thumb) {
      firstCreate = true;
      thumb = document.createElement('div');
      thumb.className = 'lg-sliding-thumb lg-surface';
      thumb.setAttribute('aria-hidden', 'true');
      if (container.classList.contains('lg-dark')) {
        thumb.classList.add('lg-dark');
        thumb.dataset.glassTone = 'dark';
      }
      container.prepend(thumb);
    }
    const active = container.querySelector('.active');
    if (!active) {
      thumb.style.opacity = '0';
      return;
    }
    if (active.offsetWidth < 4) return;
    if (firstCreate || instant) thumb.style.transition = 'none';
    thumb.style.opacity = '1';
    thumb.style.width = `${Math.round(active.offsetWidth)}px`;
    thumb.style.height = `${Math.round(active.offsetHeight)}px`;
    thumb.style.transform = `translate3d(${Math.round(active.offsetLeft)}px, ${Math.round(active.offsetTop)}px, 0)`;
    if (firstCreate || instant) {
      void thumb.offsetWidth;
      thumb.style.transition = '';
    }
    decorateGlassSurface(thumb);
  }

  function enhanceAllSegmented(root = document) {
    root.querySelectorAll('.lg-segmented').forEach((seg) => {
      syncSlidingLens(seg);
      decorateGlassSurface(seg);
    });
  }

  /* -----------------------------------------------------------------------
     Global Dismissal & Resize Handling
     ----------------------------------------------------------------------- */
  document.addEventListener('click', (ev) => {
    if (openDropdowns.size === 0) return;
    if (ev.target.closest('.lg-menu-popover') || ev.target.closest('.lg-select-trigger')) return;
    closeAllDropdowns();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && openDropdowns.size > 0) {
      ev.stopPropagation();
      closeAllDropdowns();
    }
  });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    closeAllDropdowns();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      applyClearTokens();
      global.LiquidGlass.refreshAll(document);
    }, 120);
  });
  window.addEventListener('scroll', () => {
    if (openDropdowns.size > 0) closeAllDropdowns();
  }, { passive: true });

  applyClearTokens();

  global.LiquidGlass = {
    OPTICS: CLEAR_OPTICS,
    getStyle: () => 'clear',
    decorate: decorateGlassSurface,
    enhanceSelect,
    enhanceAllSelects,
    enhanceAllSegmented,
    syncSlidingLens,
    bindInteractiveScrubLens,
    refreshAll(root = document) {
      applyClearTokens();
      enhanceAllSelects(root);
      root.querySelectorAll('.lg-surface, .lg-select-trigger, .lg-menu-popover, .lg-segmented').forEach((el) => decorateGlassSurface(el));
      enhanceAllSegmented(root);
    },
    closeAllDropdowns,
    hasWebGL2: () => Boolean(getWebGLContext())
  };
})(window);
