// ==UserScript==
// @name         Shiny
// @description  Showroom gloss on tanks and guns only. Alt+M on/off, Alt+L showroom lamps, Alt+[ and Alt+] weaker/stronger.
// @version      1.0.0
// @author       tanki2
// @license      PolyForm-Strict-1.0.0; Copyright (c) 2026 tanki2
// @match        https://*.tankionline.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==
(() => {
  'use strict';
  let strength = 1, on = 1, lamps = 1;
  // remembered between reloads
  const KEY = 'tankShine';
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.strength >= 0.2 && saved.strength <= 2) strength = saved.strength;
    if (saved && (saved.on === 0 || saved.on === 1)) on = saved.on;
    if (saved && (saved.showroom === 0 || saved.showroom === 1)) lamps = saved.showroom;
  } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ strength, on, showroom: lamps })); } catch (e) {} };

  const CAMERA = `
  #ifndef CAMERA_PARAMS_BLOCK
  #define CAMERA_PARAMS_BLOCK
  layout(std140) uniform CameraParams {
    mat4 viewMatrix; mat4 projectionMatrix; mat4 viewProjectionMatrix; mat4 viewToWorldMatrix;
    vec4 sceneDepthParams; vec2 screenSize;
  };
  #endif
  `;

  // A soft-edged line that never gets thinner than the screen can draw.
  const STUDIO = `
  // Bicubic magnification: a stretched texture turns smooth instead of blocky.
  vec4 tsSmooth(sampler2D t, vec2 uv){
    vec2 size = vec2(textureSize(t, 0));
    vec2 p = uv * size;
    if (max(length(dFdx(p)), length(dFdy(p))) >= 1.0) return texture(t, uv);
    vec2 i = floor(p - 0.5), f = p - 0.5 - i, f2 = f * f, f3 = f2 * f;
    vec2 w0 = (1.0 - 3.0*f + 3.0*f2 - f3) / 6.0, w1 = (4.0 - 6.0*f2 + 3.0*f3) / 6.0;
    vec2 w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
    vec2 g0 = w0 + w1, g1 = w2 + w3;
    vec2 a = (i - 0.5 + w1 / g0) / size, b = (i + 1.5 + w3 / g1) / size;
    return g0.y * (g0.x * textureLod(t, vec2(a.x, a.y), 0.0) + g1.x * textureLod(t, vec2(b.x, a.y), 0.0)) +
           g1.y * (g0.x * textureLod(t, vec2(a.x, b.y), 0.0) + g1.x * textureLod(t, vec2(b.x, b.y), 0.0));
  }
  float tsBlur;   // how much the reflection direction changes across one pixel
  float tsBand(float x, float half_){
    float w = max(tsBlur * 1.6, half_ * 0.45);
    return (1.0 - smoothstep(half_ - w, half_ + w, abs(x))) * clamp(2.0 * half_ / (half_ + w), 0.0, 1.0);
  }
  // The showroom the tank mirrors: ceiling light tubes, wall strips, spot lamps. Fixed in the world,
  // so the streaks slide across the curves as you drive and turn.
  uniform float tsLamps;
  vec3 tsStudio(vec3 r){
    float up = r.z;
    // plain ground-to-sky fade: nothing in it that the map doesn't have
    if (tsLamps < 0.5) return mix(vec3(0.05,0.045,0.04), vec3(0.34,0.40,0.50), smoothstep(-0.25, 0.75, up));
    vec3 room = mix(vec3(0.015,0.012,0.010), vec3(0.16,0.19,0.24), smoothstep(-0.15, 0.55, up));
    room += vec3(0.12,0.10,0.08) * exp(-abs(up - 0.02) * 14.0);
    vec2 p = r.xy / (max(up, 0.0) + 0.4);
    float tubes = tsBand(fract(p.x * 1.35 + p.y * 0.35) - 0.5, 0.085) * smoothstep(0.25, 0.45, up);
    float ring = tsBand(up - 0.20, 0.022) + 0.6 * tsBand(up - 0.36, 0.013);
    float az = atan(r.y, r.x) * 1.2732;                       // 8 wall strips around
    float walls = tsBand(fract(az) - 0.5, 0.045) * smoothstep(-0.12, 0.0, up) * (1.0 - smoothstep(0.16, 0.3, up));
    vec2 cell = fract(p * 3.2) - 0.5;
    float spots = tsBand(length(cell), 0.09) * smoothstep(0.45, 0.6, up) * (1.0 - smoothstep(0.85, 0.95, up));
    return room + vec3(1.0,0.98,0.95) * (tubes * 1.7 + ring * 1.3 * smoothstep(0.08, 0.18, up) + walls * 0.25 + spots * 1.2);
  }
  `;

  // Physically based highlight (GGX): rough surfaces get a wide faint glow, polished ones a tight bright spot.
  const FUNCS = `
  uniform float tsShine;
  in vec3 tsNormal;
  vec3 tsSpec(vec3 n, vec3 v, vec3 l, float rough, vec3 f0){
    vec3 h = normalize(v + l);
    float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.05), nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0);
    float a2 = pow(rough, 4.0);
    float d = nh * nh * (a2 - 1.0) + 1.0;
    float D = a2 / (3.14159 * d * d);
    float k = (rough + 1.0) * (rough + 1.0) / 8.0;
    float G = 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k));
    vec3 F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
    return D * G * F * nl;
  }
  `;

  const SHINE = `
  if (tsShine > 0.0) {
    float tsW = 1.0 / gl_FragCoord.w;
    vec2 tsNdc = gl_FragCoord.xy / screenSize * 2.0 - 1.0;
    float tsZ = tsW / projectionMatrix[2][3];
    vec3 tsView = vec3((tsNdc.x * tsW - projectionMatrix[2][0] * tsZ) / projectionMatrix[0][0],
                       (tsNdc.y * tsW - projectionMatrix[2][1] * tsZ) / projectionMatrix[1][1], tsZ);
    vec3 V = normalize(viewToWorldMatrix[3].xyz - (viewToWorldMatrix * vec4(tsView, 1.0)).xyz);
    vec3 N = normalize(tsNormal);

    // seams, bolts and panel edges in the texture bend the highlight a little
    float tsH = dot(mainColor.rgb, vec3(0.333));
    vec2 texel = 2.0 / vec2(textureSize(mainTexture, 0));
    float du = dot(texture(mainTexture, v_uv + vec2(texel.x, 0.0)).rgb - texture(mainTexture, v_uv - vec2(texel.x, 0.0)).rgb, vec3(0.1667));
    float dv = dot(texture(mainTexture, v_uv + vec2(0.0, texel.y)).rgb - texture(mainTexture, v_uv - vec2(0.0, texel.y)).rgb, vec3(0.1667));
    vec3 px = mat3(viewToWorldMatrix) * dFdx(tsView), py = mat3(viewToWorldMatrix) * dFdy(tsView);
    vec2 ux = dFdx(v_uv), uy = dFdy(v_uv);
    vec3 p1 = cross(py, N), p2 = cross(N, px);
    vec3 T = p1 * ux.x + p2 * uy.x, B = p1 * ux.y + p2 * uy.y;
    float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)) * sign(dot(px, p1));
    // real seams and bolts are strong edges; faint grain is left flat
    float edgy = smoothstep(0.025, 0.11, length(vec2(du, dv)));
    float wobble = length(fwidth(N));   // taken before the bumps, for calm highlights
    N = normalize(N - (T * du + B * dv) * inv * 0.45 * edgy);

    // what is this pixel made of?
    vec3 base = color.rgb / max(emissionColorFactor, vec3(0.2));
    float hi = max(base.r, max(base.g, base.b)), lo = min(base.r, min(base.g, base.b));
    float solid = smoothstep(0.10, 0.24, hi);   // rubber, tracks and gaps stay matte
    float steel = mainColor.a * (1.0 - smoothstep(0.08, 0.22, hi - lo)) * solid;
    float gold = mainColor.a * smoothstep(0.45, 0.65, base.r) * smoothstep(0.12, 0.3, base.g - base.b);
    float metal = clamp(steel + gold, 0.0, 1.0);
    float rough = mix(0.30, mix(0.40, 0.22, smoothstep(0.2, 0.75, tsH)), metal);
    vec3 f0 = mix(vec3(0.04), clamp(base * 1.1 + 0.08, 0.0, 1.0), metal);

    vec3 L = normalize(-mainLightDirection);
    float shade = 1.0 SHADOW;
    vec3 sun = mainLightColor / max(max(mainLightColor.r, max(mainLightColor.g, mainLightColor.b)), 0.001);

    float nv = clamp(dot(N, V), 0.0, 1.0);
    vec3 R = reflect(-V, N);
    tsBlur = min(length(fwidth(reflect(-V, normalize(tsNormal)))), 0.25);
    float gloss = solid * min(tsShine, 1.0);

    // deeper, richer colour under the lacquer, so the reflections have something dark to stand out on
    float grey = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    vec3 deep = clamp(mix(vec3(grey), color.rgb, 1.45), 0.0, 1.0);
    deep *= mix(vec3(1.0), deep * 0.6 + 0.42, 0.85);
    color.rgb = mix(color.rgb, deep, gloss * mix(0.8, 1.0, metal));

    float open_ = smoothstep(0.0, 0.65, v_illumination) * shade;
    // a flat plate would catch one lamp across its whole face and flash white; curves keep their streaks
    float curve = smoothstep(0.003, 0.012, length(fwidth(normalize(tsNormal))));
    vec3 env = tsStudio(R);
    // on flat bodywork keep only the soft sky tone, so lamp shapes can't smear across a panel
    vec3 calm = mix(vec3(0.05,0.045,0.04), vec3(0.34,0.40,0.50), smoothstep(-0.25, 0.75, R.z));
    env = mix(min(env, calm), env, curve) * mix(0.45, 1.0, open_);
    float edge = pow(1.0 - nv, 4.0);
    // clear lacquer on paint: mirrors more toward the edges of each curve
    vec3 coat = env * (0.13 + 0.75 * edge) * (1.0 - metal);
    // metal takes its own colour into the reflection (chrome, gold)
    vec3 mirror = env * clamp(base * 1.3 + 0.18, 0.0, 1.0) * 0.75 * metal;
    vec3 add = (coat + mirror) * solid;
    add += tsSpec(N, V, L, sqrt(rough * rough * 0.64 + min(wobble * wobble, 0.2) + 0.02), f0) * sun * shade * 2.0 * solid;
    #if USE_DYNAMIC_LIGHTS
    // shots and explosions glint too
    add += dynamicLight * (f0 + 0.05) * (0.4 + pow(1.0 - nv, 2.0)) * solid;
    #endif
    add *= tsShine;
    add = add / (1.0 + max(add - 0.55, 0.0));
    color.rgb += add * (1.0 - color.rgb * 0.45);   // rolls off instead of burning out to white
  }
  `;

  function patch(src) {
    if (src.includes('uniform vec2 paintUVScale') && src.includes('vec3 worldNormal =')) {
      return src
        .replace(/void main\s*\(/, (m) => 'out vec3 tsNormal;\n' + m)
        .replace(/vec3 worldNormal = [^;]+;/, (m) => m + '\n tsNormal = worldNormal;');
    }
    const where = /#if USE_FOG\s+float viewDistance/;
    if (!src.includes('uniform sampler2D paintTexture') || /#define DEAD 1/.test(src) || !where.test(src)) return src;
    const shadow = /#define USE_SHADOW 1/.test(src) ? '* shadowAttenuation' : '';
    return src
      .replace('texture(mainTexture, v_uv)', 'tsSmooth(mainTexture, v_uv)')   // no square texture pixels up close
      .replace(/void main\s*\(/, (m) => CAMERA + STUDIO + FUNCS + m)
      .replace(where, (m) => SHINE.replace('SHADOW', shadow) + '\n' + m);
  }

  const state = { tank: 0, failed: 0, error: '' };
  const C = window.WebGL2RenderingContext;
  if (!C) return;
  const { shaderSource, compileShader, attachShader, linkProgram, useProgram, getUniformLocation, uniform1f } = C.prototype;
  const originals = new WeakMap(), attached = new WeakMap(), locations = new WeakMap();
  const restore = (gl, s) => { shaderSource.call(gl, s, originals.get(s)); compileShader.call(gl, s); };
  C.prototype.shaderSource = function (shader, src) {
    const out = patch(String(src));
    if (out !== src) { originals.set(shader, src); if (out.includes('tsSpec(')) state.tank++; }
    return shaderSource.call(this, shader, out);
  };
  // If a game update breaks the patch, fall back to the original shaders.
  C.prototype.compileShader = function (shader) {
    compileShader.call(this, shader);
    if (originals.has(shader) && !this.getShaderParameter(shader, this.COMPILE_STATUS)) {
      state.failed++; state.error = String(this.getShaderInfoLog(shader));
      restore(this, shader);
    }
  };
  C.prototype.attachShader = function (program, shader) {
    attached.set(program, [...(attached.get(program) || []), shader]);
    return attachShader.call(this, program, shader);
  };
  C.prototype.linkProgram = function (program) {
    linkProgram.call(this, program);
    const mine = (attached.get(program) || []).filter((s) => originals.has(s));
    if (mine.length && !this.getProgramParameter(program, this.LINK_STATUS)) {
      state.failed++; state.error = String(this.getProgramInfoLog(program));
      mine.forEach((s) => restore(this, s));
      linkProgram.call(this, program);
    }
  };
  C.prototype.useProgram = function (program) {
    useProgram.call(this, program);
    if (!program) return;
    let at = locations.get(program);
    if (at === undefined) {
      const shine = getUniformLocation.call(this, program, 'tsShine');
      locations.set(program, (at = shine && { shine, lamps: getUniformLocation.call(this, program, 'tsLamps') }));
    }
    if (!at) return;
    uniform1f.call(this, at.shine, on * strength);
    uniform1f.call(this, at.lamps, lamps);
  };

  let label, timer;
  function say(text, ms = 1500) {
    if (!document.documentElement) return;
    if (!label) {
      label = document.createElement('div');
      label.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);padding:6px 14px;border-radius:8px;background:rgba(0,0,0,.65);color:#fff;font:600 15px sans-serif;z-index:2147483647;pointer-events:none';
    }
    document.documentElement.appendChild(label);
    label.textContent = text;
    clearTimeout(timer);
    timer = setTimeout(() => label.remove(), ms);
  }
  setTimeout(() => say(`Shiny 1.0.0 (${on ? Math.round(strength * 100) + '%' : 'off'}) | tank shaders ${state.tank} | failed ${state.failed} ${state.error.slice(0, 120)}`, 8000), 15000);
  addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey) return;
    if (e.code === 'KeyL') lamps = lamps ? 0 : 1;
    else if (e.code === 'KeyM') on = on ? 0 : 1;
    else if (e.code === 'BracketRight') strength = Math.min(2, strength + 0.2);
    else if (e.code === 'BracketLeft') strength = Math.max(0.2, strength - 0.2);
    else return;
    save();
    say(on ? `Shiny ${Math.round(strength * 100)}%${lamps ? ' + showroom lamps' : ''}` : 'Shiny off');
  }, true);
})();
