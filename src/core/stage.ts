import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS3DObject, CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { isCalm } from './motionPref';

// One WebGL canvas for the whole site: a living shader backdrop plus the studio monitor.
// The monitor's screen is a real DOM page (CSS3DRenderer) glued to the 3D glass, so when the
// camera pushes in, the visitor lands inside an actual website, not a picture of one.

const BG_FRAG = /* glsl */ `
precision highp float;
uniform vec2 uRes; uniform float uTime; uniform float uPhase; uniform vec2 uMouse; uniform float uScroll; uniform float uMode;
uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ v+=a*noise(p); p=m*p; a*=.5; } return v; }

// Liquid: slow marbled ink with gold veins (the original look, calmer).
vec3 liquid(vec2 p, vec2 m, float t){
  vec2 q = vec2(fbm(p*1.2 + t), fbm(p*1.2 - t + 3.1));
  vec2 r = vec2(fbm(p*1.7 + 3.*q + vec2(1.7,9.2) + uScroll*.4), fbm(p*1.7 + 3.*q + vec2(8.3,2.8) - t));
  float f = fbm(p*1.5 + 3.*r);
  float glow = smoothstep(.9, .0, length(p - m*.8)) * .4;
  vec3 col = mix(uC1, uC2 * .4, smoothstep(.5, 1.05, f + glow*.25));
  float vein = smoothstep(.015, .0, abs(f - .56 + r.x*.1)) * .6;
  col += uC2 * vein * (.5 + glow);
  return col;
}

// Studio: a dark drafting room. Perspective grid floor, drifting dust, one slow key light.
vec3 studio(vec2 uv, vec2 p, vec2 m, float t){
  vec3 col = mix(uC1 * .55, uC1 * 1.15, smoothstep(-.7, .7, p.y));
  float hz = -.06 + (m.y - .5) * .03;
  float d = hz - p.y;
  if (d > 0.) {
    float z = .42 / d;
    vec2 g = vec2((p.x - (m.x - .5) * .15) * z + .5, z + t * 2.2 + uScroll * 1.6);
    vec2 gl = .5 - abs(fract(g) - .5);
    // keep lines ~1.5px wide on screen at every depth
    float lwx = 1.6 * z / uRes.y;
    float lwy = 1.6 / uRes.y * .42 / (d * d);
    float line = max(smoothstep(lwx, 0., gl.x), smoothstep(min(lwy, .45), 0., gl.y));
    float fade = smoothstep(0., .35, d) * exp(-z * .05);
    col += uC2 * line * fade * .42;
    col += uC2 * smoothstep(.9, 0., length(vec2(p.x * .6, d * 2.4))) * .05;
  }
  // faint back-wall rule lines
  float wall = smoothstep(.004, 0., abs(fract(p.x * 6. + .5) - .5) * .17) * smoothstep(-.06, .9, p.y) * .05;
  col += uC2 * wall;
  // slow key light sweeping across the room
  float sweep = smoothstep(.6, 0., abs(p.x * .85 + p.y * .55 - sin(t * 1.3) * 1.1));
  col += mix(uC2, uC3, .4) * sweep * .05;
  // palette glow that follows the cursor
  col += mix(uC2, uC3, .35) * smoothstep(1.15, 0., length(p - (m - .5) * vec2(uRes.x / uRes.y, 1.) * .6)) * .1;
  // dust motes in two depths
  for (int L = 0; L < 2; L++) {
    float fl = float(L);
    vec2 q = uv * vec2(uRes.x / uRes.y, 1.) * (26. + fl * 22.) + vec2(t * (1.5 + fl), -t * (3. + fl * 2.));
    vec2 id = floor(q);
    float h = hash(id + fl * 17.);
    vec2 f = fract(q) - .5 - (vec2(hash(id + 1.3), hash(id + 7.1)) - .5) * .7;
    float tw = .5 + .5 * sin(uTime * (1. + h * 3.) + h * 40.);
    col += uC3 * smoothstep(.05 - fl * .015, 0., length(f)) * step(.9, h) * tw * (.22 - fl * .08);
  }
  return col;
}

void main(){
  vec2 uv = vUv; vec2 p = (uv - .5) * vec2(uRes.x/uRes.y, 1.);
  float t = uPhase * .06;
  vec2 m = uMouse;
  vec3 col = uMode > .5 ? studio(uv, p, m, t) : liquid(p, (m - .5) * vec2(uRes.x/uRes.y, 1.), t);
  float vig = smoothstep(1.3, .2, length(p*vec2(.85,1.)));
  col *= .25 + .75*vig;
  col = pow(max(col, 0.), vec3(1./2.2)); // uniforms are linear; canvas is sRGB
  col += (hash(uv*uRes + uTime) - .5) * .03; // film grain
  gl_FragColor = vec4(col, 1.);
}`;

const BG_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export const SCREEN_W = 16;
export const SCREEN_H = 10;
export const SCREEN_PX_W = 1600;
export const SCREEN_PX_H = 1000;

export interface Stage {
  setHeroProgress(p: number): void;
  setPalette(c1: string, c2: string, c3: string, energy?: number): void;
  setScroll(v: number): void;
  setMonitorVisible(v: boolean): void;
  screenEl: HTMLElement;
}

export function createStage(canvas: HTMLCanvasElement, cssHost: HTMLElement, screenEl: HTMLElement, backdrop: 'studio' | 'liquid' = 'studio'): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const maxDpr = Math.min(window.devicePixelRatio || 1, 2);
  let dpr = maxDpr;
  renderer.setPixelRatio(dpr);

  // --- backdrop shader ---
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uScroll: { value: 0 }, uPhase: { value: 0 }, uMode: { value: backdrop === 'studio' ? 1 : 0 },
    uC1: { value: new THREE.Color('#06070a') }, uC2: { value: new THREE.Color('#b8892a') }, uC3: { value: new THREE.Color('#f3ebdd') },
  };
  const target = { c1: uniforms.uC1.value.clone(), c2: uniforms.uC2.value.clone(), c3: uniforms.uC3.value.clone(), energy: 1 };
  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: BG_VERT, fragmentShader: BG_FRAG, uniforms, depthWrite: false, toneMapped: false,
  })));

  // --- studio monitor ---
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

  const monitor = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({ color: '#d4a640', metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const shell = new THREE.MeshPhysicalMaterial({ color: '#101116', metalness: 0.7, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#020203', metalness: 0, roughness: 0.05, clearcoat: 1 });

  const rim = new THREE.Mesh(new RoundedBoxGeometry(SCREEN_W + 1.0, SCREEN_H + 1.0, 0.5, 6, 0.32), gold);
  rim.position.z = -0.12;
  const bezel = new THREE.Mesh(new RoundedBoxGeometry(SCREEN_W + 0.8, SCREEN_H + 0.8, 0.62, 6, 0.28), shell);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H), glass);
  screen.position.z = 0.315;
  const back = new THREE.Mesh(new RoundedBoxGeometry(SCREEN_W - 3, SCREEN_H - 3, 1.2, 6, 0.5), shell);
  back.position.z = -0.7;
  const neck = new THREE.Mesh(new RoundedBoxGeometry(1.5, 5.2, 0.45, 4, 0.2), gold);
  neck.position.set(0, -SCREEN_H / 2 - 1.9, -0.9);
  neck.rotation.x = -0.12;
  const baseMat = new THREE.MeshStandardMaterial({ color: '#0b0b0e', metalness: 0.55, roughness: 0.45, envMapIntensity: 0.35 });
  const base = new THREE.Mesh(new RoundedBoxGeometry(7, 0.32, 3.6, 6, 0.15), baseMat);
  base.position.set(0, -SCREEN_H / 2 - 4.4, -0.4);
  const baseInlay = new THREE.Mesh(new RoundedBoxGeometry(7.3, 0.12, 3.9, 6, 0.06), gold);
  baseInlay.position.set(0, -SCREEN_H / 2 - 4.55, -0.4);
  monitor.add(rim, bezel, screen, back, neck, base, baseInlay);

  // soft contact shadow
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!; const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.75)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -SCREEN_H / 2 - 4.58, -0.4);
  monitor.add(shadow);

  // screen glow spilling onto the scene
  const spill = new THREE.PointLight('#f3d38a', 18, 30, 1.6);
  spill.position.set(0, 0, 4);
  monitor.add(spill);
  scene.add(monitor);

  const key = new THREE.DirectionalLight('#fff4e0', 2.2); key.position.set(-8, 10, 12); scene.add(key);
  const rimLight = new THREE.PointLight('#ffcc66', 60, 60, 1.4); rimLight.position.set(10, 4, -4); scene.add(rimLight);
  scene.add(new THREE.AmbientLight('#404050', 0.4));

  // --- the live page on the glass ---
  const cssRenderer = new CSS3DRenderer();
  cssHost.appendChild(cssRenderer.domElement);
  const cssScene = new THREE.Scene();
  const cssGroup = new THREE.Group();
  const cssObj = new CSS3DObject(screenEl);
  cssObj.scale.setScalar(SCREEN_W / SCREEN_PX_W);
  cssObj.position.z = 0.32;
  cssGroup.add(cssObj);
  cssScene.add(cssGroup);

  // --- camera choreography ---
  let heroP = 0;
  let monitorVisible = true;
  const mouse = new THREE.Vector2(0.5, 0.5);
  const mouseSmooth = new THREE.Vector2(0.5, 0.5);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const startPos = new THREE.Vector3();
  const endPos = new THREE.Vector3();
  const look = new THREE.Vector3();

  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    cssRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    uniforms.uRes.value.set(w, h);
    // start: whole monitor + stand comfortably in frame
    const fitH = 22 / (2 * tan), fitW = 24 / (2 * tan * camera.aspect);
    const d0 = Math.max(fitH, fitW);
    startPos.set(-d0 * 0.16, -1.2 + d0 * 0.05, d0);
    // end: glass covers the viewport edge to edge
    const d1 = Math.min(SCREEN_H / (2 * tan), SCREEN_W / (2 * tan * camera.aspect)) * 0.97;
    endPos.set(0, 0, d1 + 0.32);
  };
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('pointermove', (e) => {
    mouse.set(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
  }, { passive: true });

  const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  // adaptive resolution: keeps every effect, trades pixels when a device struggles
  let ema = 16, frames = 0;
  let energy = 1;
  const clock = new THREE.Clock();
  let raf = 0;

  const tick = () => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.1);
    ema = ema * 0.95 + dt * 1000 * 0.05;
    if (++frames % 90 === 0) {
      if (ema > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); }
      else if (ema < 13 && dpr < maxDpr) { dpr = Math.min(maxDpr, dpr + 0.25); renderer.setPixelRatio(dpr); resize(); }
    }
    const calm = isCalm();
    // Phase accumulates (never time × speed), so a speed change eases in instead of scrambling the field.
    energy += (target.energy - energy) * 0.02;
    uniforms.uTime.value += dt * (calm ? 0.35 : 1);
    uniforms.uPhase.value += dt * (calm ? 0.35 : 1) * (0.6 + energy * 0.4);
    mouseSmooth.lerp(mouse, 0.05);
    uniforms.uMouse.value.copy(mouseSmooth);
    uniforms.uC1.value.lerp(target.c1, 0.022);
    uniforms.uC2.value.lerp(target.c2, 0.022);
    uniforms.uC3.value.lerp(target.c3, 0.022);

    renderer.clear();
    renderer.render(bgScene, bgCam);

    if (monitorVisible) {
      const e = ease(Math.min(1, Math.max(0, (heroP - 0.08) / 0.82)));
      camera.position.lerpVectors(startPos, endPos, e);
      look.set(0, -2.6 * (1 - e), 0);
      // hand-held drift + cursor parallax, settling to dead-square as we enter the screen
      const sway = (1 - e);
      const tt = uniforms.uTime.value;
      monitor.rotation.y = ((mouseSmooth.x - 0.5) * 0.35 + Math.sin(tt * 0.4) * 0.04 + 0.22) * sway;
      monitor.rotation.x = ((mouseSmooth.y - 0.5) * -0.18 + Math.cos(tt * 0.3) * 0.02) * sway;
      monitor.position.y = Math.sin(tt * 0.8) * 0.12 * sway;
      camera.lookAt(look);
      rimLight.position.x = 10 + (mouseSmooth.x - 0.5) * 16;
      cssGroup.position.copy(monitor.position);
      cssGroup.rotation.copy(monitor.rotation);
      renderer.render(scene, camera);
      cssRenderer.render(cssScene, camera);
    }
  };
  tick();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf); else { clock.getDelta(); tick(); }
  });

  return {
    screenEl,
    setHeroProgress(p) { heroP = p; },
    setScroll(v) { uniforms.uScroll.value = v; },
    setMonitorVisible(v) {
      if (v === monitorVisible) return;
      monitorVisible = v;
      cssRenderer.domElement.style.visibility = v ? 'visible' : 'hidden';
    },
    setPalette(c1, c2, c3, energy = 1) {
      target.c1.set(c1); target.c2.set(c2); target.c3.set(c3); target.energy = energy;
    },
  };
}
