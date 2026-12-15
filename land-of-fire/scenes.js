// Land of Fire — 3D scenes: route sandbox + four stop scenes.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ================= utilities ================= */
function makeNoise(seed) {
  const p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed;
  for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); const t = p[i]; p[i] = p[j]; p[j] = t; }
  const perm = new Uint8Array(512); for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const F2 = .5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  return (xin, yin) => {
    let n0 = 0, n1 = 0, n2 = 0;
    const s = (xin + yin) * F2, i = Math.floor(xin + s), j = Math.floor(yin + s), t = (i + j) * G2;
    const x0 = xin - (i - t), y0 = yin - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2, ii = i & 255, jj = j & 255;
    let t0 = .5 - x0 * x0 - y0 * y0; if (t0 > 0) { t0 *= t0; const g = G[perm[ii + perm[jj]] & 7]; n0 = t0 * t0 * (g[0] * x0 + g[1] * y0); }
    let t1 = .5 - x1 * x1 - y1 * y1; if (t1 > 0) { t1 *= t1; const g = G[perm[ii + i1 + perm[jj + j1]] & 7]; n1 = t1 * t1 * (g[0] * x1 + g[1] * y1); }
    let t2 = .5 - x2 * x2 - y2 * y2; if (t2 > 0) { t2 *= t2; const g = G[perm[ii + 1 + perm[jj + 1]] & 7]; n2 = t2 * t2 * (g[0] * x2 + g[1] * y2); }
    return 70 * (n0 + n1 + n2);
  };
}
const N1 = makeNoise(11), N2 = makeNoise(29), N3 = makeNoise(47), N4 = makeNoise(83);
function fbm(n, x, y, oct = 4) { let a = .5, f = 1, s = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); f *= 2; a *= .5; } return s; }
function ridged(n, x, y, oct = 4) { let a = .5, f = 1, s = 0; for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(n(x * f, y * f)); s += a * r * r; f *= 2.03; a *= .5; } return s; }
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const C = h => new THREE.Color(h);
let RNG = 12345; const rnd = () => (RNG = (RNG * 16807) % 2147483647) / 2147483647;

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
  return t;
}
const glowTex = canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(.25, 'rgba(255,190,90,.6)'); r.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
const cloudTex = canvasTex(256, 256, (g) => { for (let i = 0; i < 26; i++) { const x = 60 + rnd() * 136, y = 80 + rnd() * 96, r = 30 + rnd() * 50; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); } });
function zigTex() {
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#120807'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e3a72f'; g.fillRect(0, 6, w, 3); g.fillRect(0, h - 9, w, 3);
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#e3a72f' : '#a8201a'; g.beginPath(); g.moveTo(i * 32, h - 14); g.lineTo(i * 32 + 16, 16); g.lineTo(i * 32 + 32, h - 14); g.fill(); }
  });
}
function woodTex(base = [92, 58, 36], planks = 6, w = 512, h = 512) {
  return canvasTex(w, h, (g) => {
    const pw = w / planks;
    for (let p = 0; p < planks; p++) {
      const k = .78 + rnd() * .3; g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`; g.fillRect(p * pw, 0, pw, h);
      for (let l = 0; l < 26; l++) { g.strokeStyle = `rgba(30,15,8,${.08 + rnd() * .14})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); const x = p * pw + rnd() * pw; g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 10 - 5, h * .3, x + rnd() * 10 - 5, h * .7, x + rnd() * 8 - 4, h); g.stroke(); }
      g.fillStyle = 'rgba(15,8,4,.85)'; g.fillRect(p * pw, 0, 3, h);
    }
  });
}
function lacquerTex() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#100605'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#a8201a'; g.fillRect(0, 20, w, 16); g.fillRect(0, 150, w, 10);
    g.strokeStyle = '#e3a72f'; g.lineWidth = 5; g.beginPath(); for (let i = 0; i <= 32; i++) g.lineTo(i * 16, i % 2 ? 60 : 84); g.stroke();
    g.fillStyle = '#e3a72f'; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(16 + i * 32, 118, 7, 0, 7); g.fill(); }
    g.fillStyle = '#a8201a'; for (let i = 0; i < 32; i++) { g.beginPath(); g.moveTo(i * 16, 200); g.lineTo(i * 16 + 8, 182); g.lineTo(i * 16 + 16, 200); g.fill(); }
  }, [1, 1]);
}
function buildHeightfield(w, d, sx, sz, hf, colorFn,warp=null) {
  const g = new THREE.PlaneGeometry(w, d, sx, sz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  
  if(warp)for(let i=0;i<p.count;i++){
    const x=warp(p.getX(i)),z=warp(p.getZ(i));
    p.setXYZ(i,x,0,z);
    g.attributes.uv.setXY(i,x/w+.5,.5-z/d);
  }
  for(let i=0;i<p.count;i++)p.setY(i,hf(p.getX(i),p.getZ(i)));
  const stride=sx+1;
  function interval(value,n,get){
    let a=0,b=n;
    while(b-a>1){const m=(a+b)>>1;if(get(m)<=value)a=m;else b=m}
    return [a,THREE.MathUtils.clamp((value-get(a))/(get(b)-get(a)),0,1)];
  }
  g.groundY=(x,z)=>{
    const [i,u]=interval(x,sx,j=>p.getX(j)),[j,v]=interval(z,sz,k=>p.getZ(k*stride));
    const n=j*stride+i,y1=p.getY(n+1),y2=p.getY(n+stride);
    return u+v<=1?p.getY(n)*(1-u-v)+u*y1+v*y2:p.getY(n+stride+1)*(u+v-1)+(1-v)*y1+(1-u)*y2;
  };
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { colorFn(c, p.getX(i), p.getY(i), p.getZ(i), n.getY(i)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function enamel(parts, opts={}){
  const mesh=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,...opts}));
  mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
function block(w,h,d,c,x,y,z,tilt=0){
  return part(new THREE.BoxGeometry(w,h,d),c,{p:[x,y,z],r:[tilt,0,0]});
}
function yiHouseGeo(scale=1){
  const p=[block(2.46,1.04,1.94,0x736351,0,-.31,0),block(2.4,1.4,1.8,0xe4bf87,0,.7,0),
    block(2.54,.17,2.02,0x813920,0,1.26,0),block(2.99,.14,.18,0x251e1c,0,1.98,0),
    block(.5,.98,.14,0x3b2922,0,.56,.92)];
  for(const k of [-1,1]){
    p.push(block(2.91,.13,1.39,k<0?0x393736:0x51463d,0,1.65,k*.56,k*.47),
      block(.44,.49,.14,0x453329,k*.78,.8,.92),block(.33,.31,.14,0xfbd186,k*.78,.8,.94));
    const shape=new THREE.Shape();shape.moveTo(-.91,0);shape.lineTo(0,.52);shape.lineTo(.91,0);shape.closePath();
    const end=new THREE.ExtrudeGeometry(shape,{depth:.1,bevelEnabled:false});end.rotateY(Math.PI/2);
    p.push(part(end,0xbd926d,{p:[k*1.13-.05,1.38,0]}));
  }
  return mergeGeometries(p).scale(scale,scale,scale);
}
function firGeo(k=1){
  const parts=[limb([0,-.12,0],[0,.62,0],.075,.046,0x64412c,5)];
  for(let i=0;i<3;i++)parts.push(part(new THREE.ConeGeometry(.39-.068*i,.69-i*.055,6,1,true),[0x26422c,0x345b37,0x4c713f][i],{p:[0,.55+.266*i,0],r:[0,i*1.76,0]}));
  return mergeGeometries(parts).scale(k,k,k);
}







const PROJ = { value: 800 };
function firePoints(count, { height = 2, radius = .5, size = .5, speed = 1, kind = 0, gain = 1 } = {}) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) seed[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: kind === 2 ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, height: { value: height }, radius: { value: radius }, size: { value: size }, speed: { value: speed }, kind: { value: kind }, proj: PROJ, gain: { value: gain } },
    vertexShader: `attribute float seed; uniform float time,height,radius,size,speed,kind,proj; varying float vL; varying float vS;
      void main(){ float life=fract(time*speed*(.55+seed*.6)+seed*7.13); vL=life; vS=seed;
        float ang=seed*6.2831+time*.3; float r=radius*(kind>.5?(.2+life*.8):(1.-life*.85))*(.25+.75*fract(seed*3.7));
        vec3 p=vec3(cos(ang)*r+sin(time*2.7+seed*20.)*.12*life*height, life*height, sin(ang)*r+cos(time*2.3+seed*13.)*.12*life*height);
        vec4 mv=modelViewMatrix*vec4(p,1.); float s=kind>1.5?(.6+life*1.8):(kind>.5?.25:(1.-life*.65));
        gl_PointSize=size*s*proj/-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vL; varying float vS; uniform float kind, gain;
      void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); float a=1.-smoothstep(0.,.5,d);
        if(kind>1.5){ gl_FragColor=vec4(vec3(.32,.28,.26),a*.22*(1.-vL)*smoothstep(0.,.15,vL)); return; }
        vec3 col=mix(vec3(1.,.93,.65),vec3(1.,.42,.1),smoothstep(.0,.45,vL)); col=mix(col,vec3(.55,.06,.02),smoothstep(.45,1.,vL));
        float al=(kind>.5?(1.-vL):(1.-vL)*.55)*a*gain; gl_FragColor=vec4(col*(kind>.5?1.6:1.0),al); }`
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; return pts;
}
function personGeos() {
  const skirt = new THREE.ConeGeometry(.5, 1.25, 10); skirt.translate(0, .62, 0);
  const torso = new THREE.CylinderGeometry(.2, .3, .75, 8); torso.translate(0, 1.55, 0);
  const body = mergeGeometries([skirt, torso]);
  const head = new THREE.SphereGeometry(.22, 10, 8); head.translate(0, 2.13, 0);
  const hat = new THREE.CylinderGeometry(.3, .26, .14, 10); hat.translate(0, 2.36, 0);
  return { body, head: mergeGeometries([head, hat]) };
}

/* ================= kit: detail texture, people, trees, flames ================= */
const detailTex = (() => {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const img = g.createImageData(S, S), nA = makeNoise(4242), nB = makeNoise(4343);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = .84 + fbm(nA, x / 46, y / 46, 3) * .14 + fbm(nB, x / 9, y / 9, 2) * .07 + (Math.random() - .5) * .08;
    v = Math.max(.55, Math.min(1.05, v)); const o = (y * S + x) * 4, kk = Math.min(255, v * 240);
    img.data[o] = kk; img.data[o + 1] = kk; img.data[o + 2] = kk * .98; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
})();
function groundMat(repeat = 60) { const t = detailTex.clone(); t.needsUpdate = true; t.repeat.set(repeat, repeat); return new THREE.MeshStandardMaterial({ vertexColors: true, map: t, roughness: .95 }); }

// geometry part helper: colour + transform, uv removed so parts merge
function part(geo, hex, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  if (typeof hex === 'function') { const pos = g.attributes.position, c = new THREE.Color(); for (let i = 0; i < n; i++) { c.set(hex(pos.getX(i), pos.getY(i), pos.getZ(i))); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } }
  else { const c = C(hex); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
// Nuosu people: pleated banded skirts, black jackets with red trim, square headdress or hero-knot turban, charva cape
const SKIN = 0xb47e5d;
const PALETTES = {
  woman1: { bands: [0xa8201a, 0xe3a72f, 0x1a1210, 0x2a4a7a], jacket: 0x1a1412, trim: 0xa8201a, female: true },
  woman2: { bands: [0x2a4a7a, 0xa8201a, 0xe8dcc0, 0x1a1210], jacket: 0x203a6a, trim: 0xe3a72f, female: true },
  woman3: { bands: [0xe3a72f, 0x1a1210, 0xa8201a, 0x5a8a5a], jacket: 0xa8201a, trim: 0x1a1210, female: true },
  man: { jacket: 0x1a1412, trim: 0xa8201a, pants: 0x1c1a24, cape: false },
  manCape: { jacket: 0x1a1412, trim: 0xe3a72f, pants: 0x1c1a24, cape: true },
  tourist1: { jacket: 0x3a6ab0, pants: 0x2a3a5a, tourist: true },
  tourist2: { jacket: 0xe8e2d4, pants: 0x4a4a52, tourist: true }
};
function partM(geo, hex, mtx) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (g.attributes.uv) g.deleteAttribute('uv'); if (g.attributes.uv1) g.deleteAttribute('uv1');
  g.applyMatrix4(mtx);
  const n = g.attributes.position.count, a = new Float32Array(n * 3), pos = g.attributes.position, c = new THREE.Color();
  for (let i = 0; i < n; i++) { c.set(typeof hex === 'function' ? hex(pos.getX(i), pos.getY(i), pos.getZ(i)) : hex); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const _Y = new THREE.Vector3(0, 1, 0);
function limb(a, b, r1, r2, hex, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const m = new THREE.Matrix4().compose(A.clone().lerp(B, .5), new THREE.Quaternion().setFromUnitVectors(_Y, d.normalize()), new THREE.Vector3(1, 1, 1));
  return partM(new THREE.CylinderGeometry(r2, r1, L, seg, 1), hex, m);
}
const ball = (p, r, hex, s = [1, 1, 1], seg = 10) => part(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), hex, { p, s });
function lathe(profile, segs, hex, pleat = 0, pleatN = 28) {
  if (profile[0][1] > profile[profile.length - 1][1]) profile = profile.slice().reverse();
  if (typeof hex === 'function') { const out = []; for (let i = 0; i < profile.length - 1; i++) { const [r0, y0] = profile[i], [r1, y1] = profile[i + 1], n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / .02)); for (let j = 0; j < n; j++) out.push([r0 + (r1 - r0) * j / n, y0 + (y1 - y0) * j / n]); } out.push(profile[profile.length - 1]); profile = out; }
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs);
  if (pleat) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < 1e-4) continue; const a = Math.atan2(z, x), k = 1 + pleat * Math.abs(Math.sin(a * pleatN / 2)) * Math.min(1, p.getY(i) < .9 ? 1 : 0); p.setXYZ(i, x * k, p.getY(i), z * k); } g.computeVertexNormals(); }
  return part(g, hex);
}
// Nuosu people (v3): shaped torso, jointed arms, pleated banded skirt, square headcloth, hero-knot turban, fringed charva
function personGeo(kind = 'woman1', pose = 'stand') {
  const P = PALETTES[kind], parts = [], sit = pose === 'sit';
  const ty = sit ? .8 : 1.22;            // torso centre
  const hipY = sit ? .44 : .9;
  const SK = SKIN;
  // ---- lower body ----
  if (P.female) {
    const bands = P.bands, top = hipY + .08;
    if (sit) {
      parts.push(lathe([[0, top], [.17, top], [.24, top - .1], [.42, .3], [.62, .08], [.64, .02], [0, .02]], 30, (x, y) => bands[Math.min(3, Math.max(0, Math.floor((top - y) / top * 4)))], .05));
      for(const [y,r,col] of [[.058,.65,0xe4ad47],[.096,.62,0x722824],[.27,.47,0xe4ac40]]){
        parts.push(part(new THREE.TorusGeometry(r,.012,5,32),col,{p:[0,y,0],r:[Math.PI/2,0,0]}));
      }
    } else {
      parts.push(lathe([[0, top], [.165, top], [.2, top - .18], [.26, .62], [.35, .32], [.42, .07], [.43, .03], [0, .03]], 32, (x, y) => bands[Math.min(3, Math.max(0, Math.floor((top - y) / top * 4)))], .07, 30));
      for(const [y,r,col] of [[.098,.434,0xd9912e],[.147,.424,0x391716],[.47,.329,0xf3b63c]]){
        parts.push(part(new THREE.TorusGeometry(r,.008,4,32),col,{p:[0,y,0],r:[Math.PI/2,0,0]}));
      }
      parts.push(part(new THREE.TorusGeometry(.47, .018, 5, 32), bands[3] === 0x1a1210 ? 0xe3a72f : 0x1a1210, { p: [0, .05, 0], r: [Math.PI / 2, 0, 0], s: [.915, .915, 1] }));
    }
    parts.push(part(new THREE.CylinderGeometry(.185, .185, .07, 16), P.trim, { p: [0, top + .01, 0] }));
  } else {
    const pc = P.pants, wide = !P.tourist;
    [-1, 1].forEach(k => {
      if (sit) { parts.push(limb([k * .1, hipY, 0], [k * .12, hipY + .02, .42], .1, wide ? .12 : .08, pc)); parts.push(limb([k * .12, hipY, .42], [k * .13, .07, .46], wide ? .13 : .075, wide ? .17 : .07, pc)); parts.push(part(new THREE.BoxGeometry(.11, .07, .24), 0x18120f, { p: [k * .13, .035, .52] })); }
      else { parts.push(limb([k * .1, hipY, 0], [k * .115, .46, .01], .095, wide ? .12 : .085, pc)); parts.push(limb([k * .115, .48, .01], [k * .125, .07, 0], wide ? .12 : .08, wide ? .19 : .075, pc)); parts.push(part(new THREE.BoxGeometry(.11, .07, .25), P.tourist ? 0xe8e4dc : 0x18120f, { p: [k * .125, .035, .05] })); }
    });
    parts.push(part(new THREE.CylinderGeometry(.17, .19, .16, 14), pc, { p: [0, hipY + .03, 0] }));
  }
  // ---- torso: tapered jacket with shoulders and trim ----
  const tb = ty - .3, tt = ty + .26;
  parts.push(lathe([[0, tb], [.19, tb], [.2, tb + .1], [.175, ty], [.2, tt - .08], [.17, tt], [.06, tt + .03], [0, tt + .03]], 18, P.jacket));
  [-1, 1].forEach(k => parts.push(ball([k * .17, tt - .05, 0], .085, P.jacket, [1, .8, 1], 10)));
  if (P.trim) {
    parts.push(part(new THREE.CylinderGeometry(.205, .205, .05, 18), P.trim, { p: [0, tb + .03, 0] }));
    parts.push(part(new THREE.BoxGeometry(.05, .5, .02), P.trim, { p: [.07, ty - .03, .19], r: [0, 0, -.12] }));
    parts.push(part(new THREE.TorusGeometry(.075, .02, 5, 16), P.female ? 0xd8dcdf : P.trim, { p: [0, tt + .02, 0], r: [Math.PI / 2, 0, 0] }));
  }
  if (P.female) parts.push(part(new THREE.CylinderGeometry(.06, .06, .015, 16), 0xd8dcdf, { p: [0, tt - .08, .175], r: [Math.PI / 2, 0, 0] }));
  if (P.tourist) parts.push(part(new THREE.BoxGeometry(.3, .36, .14), kind === 'tourist1' ? 0xc2562a : 0x2a5a4a, { p: [0, ty + .02, -.2] }));
  // ---- arms (shoulder -> elbow -> hand) ----
  const S = k => [k * .2, tt - .06, 0];
  const armSets = {
    climb: k => [[k*.245,ty-.025,.11],[k*.28,ty+.18,.28]],
    stand: k => [[k * .25, ty - .06, .02], [k * .27, ty - .32, .07]],
    dance: k => [[k * .46, tt - .14, .04], [k * .7, tt - .26, .1]],
    torch: k => k > 0 ? [[.37, ty + .06, .05], [.37, ty + .5, .05]] : [[-.26, ty - .07, .02], [-.27, ty - .33, .06]],
    sit: k => [[k * .24, ty - .14, .12], [k * .2, ty - .26, .34]]
  };
  const arms = armSets[pose] || armSets.stand;
  [-1, 1].forEach(k => {
    const [e, h] = arms(k);
    parts.push(limb(S(k), e, .055, .05, P.jacket, 7), limb(e, h, .05, .042, P.jacket, 7));
    if (P.trim) parts.push(limb(e.map((v, i) => v + (h[i] - e[i]) * .72), e.map((v, i) => v + (h[i] - e[i]) * .86), .047, .046, P.trim, 7));
    parts.push(ball(h, .042, SK, [.85, 1.25, .7], 8), limb(h, [h[0] - k * .005, h[1] + .02, h[2] + .045], .014, .011, SK, 5));
  });
  // ---- neck and head ----
  parts.push(limb([0, tt, 0], [0, tt + .1, 0], .055, .05, SK, 8));
  const hy = tt + .2;
  parts.push(ball([0, hy, .005], .108, SK, [.92, 1.1, 1], 14));
  parts.push(ball([0, hy - .005, .11], .016, 0xa87050, [1, 1.2, 1], 6));
  [-1, 1].forEach(k => { parts.push(ball([k * .037, hy + .016, .104], .012, 0x1a1210, [1.2, .8, .6], 6)); parts.push(part(new THREE.BoxGeometry(.045, .009, .012), 0x1e1612, { p: [k * .038, hy + .043, .099], r: [0, 0, k * -.12] })); parts.push(ball([k * .107, hy + .005, 0], .022, SK, [.5, 1, .8], 6)); });
  parts.push(part(new THREE.BoxGeometry(.045, .008, .01), 0x8a4a3a, { p: [0, hy - .045, .104] }));
  if (P.female) {
    parts.push(ball([0, hy + .03, -.02], .112, 0x15100e, [.98, .9, 1], 12));
    parts.push(part(new THREE.BoxGeometry(.34, .07, .32), 0x16110f, { p: [0, hy + .12, -.01], r: [-.05, 0, 0] }));
    parts.push(part(new THREE.BoxGeometry(.35, .025, .33), P.trim, { p: [0, hy + .085, -.01], r: [-.05, 0, 0] }));
    parts.push(part(new THREE.BoxGeometry(.3, .02, .02), 0xe3a72f, { p: [0, hy + .1, .155] }));
    [-1, 1].forEach(k => parts.push(ball([k * .1, hy - .07, .01], .018, 0xe8d8a0, [1, 1.4, 1], 6)));
  } else if (P.tourist) {
    parts.push(ball([0, hy + .035, -.01], .114, kind === 'tourist1' ? 0xe8e2d4 : 0x2a3a5a, [1, .7, 1], 12));
    parts.push(part(new THREE.CylinderGeometry(.12, .12, .015, 14, 1, false, -Math.PI / 2, Math.PI), kind === 'tourist1' ? 0xe8e2d4 : 0x2a3a5a, { p: [0, hy + .03, .08], s: [1, 1, 1.3] }));
  } else {
    parts.push(part(new THREE.TorusGeometry(.105, .045, 8, 18), 0x141010, { p: [0, hy + .06, 0], r: [Math.PI / 2, 0, 0] }));
    parts.push(part(new THREE.CylinderGeometry(.1, .11, .06, 14), 0x141010, { p: [0, hy + .1, 0] }));
    parts.push(limb([.05, hy + .09, .07], [.12, hy + .26, .24], .03, .006, 0x141010, 7));
  }
  // ---- charva cape with fringe ----
  if (P.cape) {
    const cTop = tt + .02, cBot = sit ? .2 : .42;
    parts.push(lathe([[.13, cTop], [.27, cTop - .06], [.36, (cTop + cBot) / 2], [.56, cBot]], 24, 0x241c1a, .06, 24));
    const fr = new THREE.BoxGeometry(.02, .16, .012);
    for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; parts.push(part(fr, 0x2e2420, { p: [Math.cos(a) * .565, cBot - .08, Math.sin(a) * .565], r: [0, -a, 0] })); }
  }
  if(pose==='torch'){
    parts.push(limb([.34,1.57,.03],[.50,2.37,.14],.023,.038,0x6b401a));
    parts.push(limb([.477,2.25,.125],[.50,2.37,.14],.052,.058,0x9e5721));
  }
  return mergeGeometries(parts);
}
// Four blended gait poses per figure. Each instance advances from its own travelled
// distance; the lit and depth passes use the same morphs, including on mobile.
function gaitGeometry(kind,pose){
  const geo=personGeo(kind,pose);
  if(pose==='sit'){
    const pos=geo.attributes.position;geo.morphTargetsRelative=true;
    geo.morphAttributes.position=Array.from({length:4},(_,k)=>{
      const arr=new Float32Array(pos.count*3),a=k*Math.PI/2;
      for(let j=0;j<pos.count;j++){
        const y=pos.getY(j),r=.2*Math.sin(a)*smooth(.98,1.16,y),x=pos.getX(j),z=pos.getZ(j);
        arr[3*j]=x*(Math.cos(r)-1)+z*Math.sin(r);
        arr[3*j+1]=.012*Math.cos(a)*smooth(.49,1,y);
        arr[3*j+2]=z*(Math.cos(r)-1)-x*Math.sin(r)+.032*Math.cos(a)*smooth(.45,1.26,y);
      }
      return new THREE.BufferAttribute(arr,3);
    });return geo;
  }
  if(!['walk','dance','torch','climb'].includes(pose))return geo;
  const p=geo.attributes.position,skirt=!!PALETTES[kind].female,sideStep=pose==='dance',ascent=pose==='climb';
  geo.morphTargetsRelative=true;
  geo.morphAttributes.position=Array.from({length:4},(_,frame)=>{
    const a=frame*Math.PI/2,arr=new Float32Array(p.count*3);
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),y=p.getY(j),z=p.getZ(j),side=Math.sign(x);
      const foot=1-smooth(.1,.91,y),swing=side*Math.sin(a);
      const lift=Math.max(0,side*Math.cos(a)),step=ascent ? .12 : sideStep ? .16 : .205;
      const stride=skirt?Math.sin(a)*.28:swing;
      if(y<.91){
        const knee=skirt?0:Math.max(0,1-Math.abs(y-.46)/.36);
        if(sideStep)arr[j*3]=foot*step*stride;
        else arr[j*3+2]=foot*step*stride+knee*lift*(ascent ? .145 : .065);
        arr[j*3+1]=foot*(skirt ? .024*(1+Math.sin(a)) : lift*(ascent ? .18 : .083));
      }
      if(pose==='walk' && y>.91 && y<1.43 && Math.abs(x)>.2){
        const arm=1-smooth(.92,1.43,y);
        arr[j*3+2]=-swing*.18*arm;arr[j*3+1]=Math.abs(swing)*.034*arm;
      }
      if(ascent)arr[j*3+2]+=.12*smooth(.85,1.6,y);
    }
    return new THREE.BufferAttribute(arr,3);
  });
  return geo;
}
function crowd(scene, n, kinds, pose, place, { shadow = true } = {}) {
  const groups = kinds.map(k => { const m = new THREE.InstancedMesh(gaitGeometry(k, pose), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), Math.ceil(n / kinds.length) + 1); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; });
  const items = [];
  for (let i = 0; i < n; i++) { const g = groups[i % kinds.length]; items.push({ g, k: g.count++ }); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const weights={morphTargetInfluences:new Float32Array(4)};
  const set=(i,x,y,z,yaw,sc=1,phase=0,amount=1)=>{
    const it=items[i];q.setFromAxisAngle(up,yaw);
    m4.compose(v.set(x,y,z),q,s.setScalar(sc));it.g.setMatrixAt(it.k,m4);
    if(it.g.geometry.morphAttributes.position){
      const t=THREE.MathUtils.euclideanModulo(phase*2/Math.PI,4),j=Math.floor(t),w=weights.morphTargetInfluences;
      w.fill(0);w[j]=amount*(1-(t-j));w[(j+1)%4]=amount*(t-j);it.g.setMorphAt(it.k,weights);
    }
  };
  for(let i=0;i<n;i++)place(i,set);
  const commit=()=>groups.forEach(g=>{
    g.instanceMatrix.needsUpdate=true;g.frustumCulled=false;
    if(g.morphTexture)g.morphTexture.needsUpdate=true;
  });
  return { set, commit, groups };
}
function jitterGeo(g, amt, seed) { const n = makeNoise(seed), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + n(x * 3.1 + seed, z * 3.1 + y * 2.3) * amt; p.setXYZ(i, x * k, y * (1 + (k - 1) * .5), z * k); } g.computeVertexNormals(); return g; }
function pineGeo() {
  const p = [part(new THREE.CylinderGeometry(.08, .2, 2.4, 7), 0x4a3222, { p: [0, 1.2, 0] })];
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), r = 1.75 * (1 - t * .82), h = 1.35 - t * .45, y = 1.25 + t * 3.1;
    const g = new THREE.ConeGeometry(r, h, 12, 2, true); const pp = g.attributes.position;
    for (let j = 0; j < pp.count; j++) { const x = pp.getX(j), z = pp.getZ(j), yy = pp.getY(j), a = Math.atan2(z, x), rr = Math.hypot(x, z); if (rr < .01) continue; const k = 1 + .22 * Math.sin(a * 6 + i * 1.7) + .1 * Math.sin(a * 13 + i); pp.setXYZ(j, x * k, yy - (rr / r) * .18 * (k - .7), z * k); }
    g.computeVertexNormals();
    const col = [0x22361b, 0x284021, 0x2e4826, 0x34502b][i % 4];
    p.push(part(g, (x, y) => y < 1.25 + t * 3.1 - h * .35 ? 0x1a2a14 : col, { p: [0, y, 0] }));
  }
  return mergeGeometries(p);
}
function leafTreeGeo() {
  let R = 777; const r = () => (R = (R * 16807) % 2147483647) / 2147483647;
  const p = [limb([0, 0, 0], [.05, 2.2, .02], .3, .17, 0x4a3424, 8)];
  const tips = [];
  for (let b = 0; b < 5; b++) { const a = b / 5 * 6.283 + r() * .6, L = 1.4 + r() * .8, y0 = 1.7 + r() * .6, e = [Math.cos(a) * L, y0 + 1.1 + r() * .7, Math.sin(a) * L]; p.push(limb([.03, y0, .01], e, .13, .06, 0x4a3424, 6)); tips.push(e); }
  tips.push([0, 3.9, 0]);
  const greens = [0x3a5a26, 0x45692c, 0x507634, 0x2f4a20, 0x5a7e3a];
  tips.forEach((e, k) => { for (let i = 0; i < 6; i++) { const rr = .55 + r() * .45, g = jitterGeo(new THREE.SphereGeometry(rr, 12, 9), .3, k * 10 + i); p.push(part(g, (x, y) => greens[(k + i) % 5], { p: [e[0] + (r() - .5) * 1.3, e[1] + (r() - .3) * .8, e[2] + (r() - .5) * 1.3], s: [1, .78, 1] })); } });
  for (let i = 0; i < 4; i++) { const g = jitterGeo(new THREE.SphereGeometry(.9, 12, 9), .25, 90 + i); p.push(part(g, 0x2a4019, { p: [(r() - .5) * 1.2, 2.9 + r() * .6, (r() - .5) * 1.2] })); }
  return mergeGeometries(p);
}
function scatter(scene, geo, n, sample, { shadow = true, tint = 0 } = {}) {
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let i = 0, guard = 0;
  while (i < n && guard++ < n * 40) { const r = sample(); if (!r) continue; const [x, y, z, k] = r; q.setFromAxisAngle(up, Math.random() * 6.28); m4.compose(v.set(x, y, z), q, s.set(k, k * (.85 + Math.random() * .3), k)); m.setMatrixAt(i, m4); if (tint) m.setColorAt(i, new THREE.Color().setHSL(.25 + Math.random() * .05, .3, .45 + Math.random() * .25)); i++; }
  m.count = i; m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m;
}
// realistic billboard flame (noise shader)
const flameMat = (seed, opacity = 1) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { time: { value: 0 }, seed: { value: seed }, opacity: { value: opacity } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform float time, seed, opacity;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fb(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=.5; } return s; }
    void main(){ vec2 uv=vUv; float t=time;
      float n1=fb(vec2(uv.x*3.5+seed*7., uv.y*2.6-t*2.1)); float n2=fb(vec2(uv.x*7.+seed*3., uv.y*5.-t*3.4));
      float x=(uv.x-.5)*2.; x+=(n1-.5)*.85*uv.y;
      float w=mix(.62,.04,pow(uv.y,.85));
      float body=1.-smoothstep(w*.45,w,abs(x));
      float top=1.-smoothstep(.45,1.,uv.y+(n2-.5)*.45);
      float bot=smoothstep(0.,.1,uv.y);
      float a=body*top*bot;
      float core=(1.-smoothstep(0.,w*.42,abs(x)))*(1.-smoothstep(.05,.55,uv.y+(n1-.5)*.2));
      vec3 col=mix(vec3(.75,.12,.02),vec3(1.,.55,.12),smoothstep(.0,.7,a));
      col=mix(col,vec3(1.,.9,.62),core*.9);
      gl_FragColor=vec4(col*1.15,a*opacity*(.75+.25*n2)); }`
});
function flame(w, h, opacity = 1, planes = 3) {
  const g = new THREE.Group(), geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, .5, 0);
  const mats = [];
  for (let i = 0; i < planes; i++) { const m = flameMat(i * 1.37 + Math.random(), opacity), mesh = new THREE.Mesh(geo, m); mesh.scale.set(w * (1 - i * .18), h * (1 - i * .12), 1); mesh.position.x = (i - 1) * w * .08; mesh.renderOrder = 10; g.add(mesh); mats.push(m); }
  g.userData.tick = (t, cam) => { mats.forEach(m => m.uniforms.time.value = t); if (cam) g.rotation.y=Math.atan2(cam.position.x-g.position.x,cam.position.z-g.position.z); };
  return g;
}

const innerLac = new THREE.MeshPhysicalMaterial({ color: 0x0e0504, roughness: .16, clearcoat: 1, clearcoatRoughness: .05, side: THREE.BackSide });
const rimLac = new THREE.MeshPhysicalMaterial({ color: 0xa8201a, roughness: .25, clearcoat: 1 });
function vessel(profile, segs, mat) {
  const geo = new THREE.LatheGeometry(profile, segs), m = new THREE.Mesh(geo, mat); m.castShadow = true;
  // A shallow inset lining closes the vessel at its actual floor.
  const lip=profile.at(-1), foot=profile.findLast(p=>p.y<lip.y*.38 && p.x<lip.x*.65);
  const floor=lip.y>.5 && lip.x>.14 ? .36 : Math.max(lip.y*.24,(foot?.y||0)+.025);
  const lining=[new THREE.Vector2(0,floor)];
  for(const p of profile.slice(0,-1))if(p.y>floor+.01&&p.y<lip.y-.01)
    lining.push(new THREE.Vector2(Math.max(.012,p.x-.028),p.y+.007));
  lining.push(lip.clone());
  const inner=new THREE.Mesh(new THREE.LatheGeometry(lining,segs),innerLac);m.add(inner);
  const topY = Math.max(...profile.map(p => p.y)), rimR = Math.max(...profile.filter(p => p.y >= topY - .001).map(p => p.x));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, .012, 6, segs), rimLac); rim.rotation.x = Math.PI / 2; rim.position.y = topY; m.add(rim);
  return m;
}
/* ================= renderer ================= */
const host = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);
let HD = true;
const PH = document.documentElement.classList.contains('ph'); // phone: lighter rendering
const pmrem = new THREE.PMREMGenerator(renderer);
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .6, .5, .85);
composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass());
let budget=1,slowTime=0,fastTime=0;
function resize() {
  const w = Math.max(1,innerWidth), h = Math.max(1,innerHeight);
  const target=HD?(PH?1.4:1.8):1;
  renderer.setPixelRatio(Math.min(devicePixelRatio,target,Math.sqrt((HD?2200000:1000000)/(w*h)))*budget);
  renderer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  PROJ.value = h * renderer.getPixelRatio() * 1.1;
  for (const k in SC) if (SC[k]) { const S = SC[k], cam = S.camera; cam.aspect = w / h; if (S.shift || S.shiftY) cam.setViewOffset(w, h, -(S.shift || 0) * w, -(S.shiftY || 0) * h, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); }
  if (gtao) gtao.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
}
const SC = {};
let gtao = null;

/* ================= MAP: Liangshan sandbox ================= */
const STOPS = [[-64, 2], [-36, 19], [-13, -37], [8, -14], [34, -27], [52, 22], [22, 40]];
const WATER_Y = .6;
function mapH(x, z) {
  let h = 6.5 + fbm(N1, x * .02, z * .02, 5) * 7 + ridged(N2, x * .028, z * .028, 5) * 8.5;
  const vx = -64 + Math.sin(z * .05) * 5, v = Math.exp(-((x - vx) ** 2) / (2 * 10 * 10)); h = h * (1 - v * .88) + 1.4 * v;
  const ld = Math.hypot(x + 46, (z - 16) / .8), lb = smooth(14, 7, ld); h = h * (1 - lb) - 1.5 * lb;
  h += 10 * Math.exp(-(((x + 45) ** 2) + ((z - 33) ** 2)) / (2 * 6 * 6));
  const pd = Math.hypot(x - 10, z + 16), pb = smooth(26, 12, pd) * .75; h = h * (1 - pb) + 13 * pb;
  const gz = -44 + Math.sin(x * .08) * 3, gg = Math.exp(-((z - gz) ** 2) / (2 * 2.8 * 2.8)) * smooth(-55, -38, x) * smooth(30, 14, x); h -= gg * 15;
  const bd = Math.hypot(x - 52, z - 22), bb = smooth(16, 7, bd); h = h * (1 - bb) + 8 * bb;
  const cd = Math.hypot(x - 22, z - 40), cb = smooth(12, 5, cd); h = h * (1 - cb) + 9 * cb;
  return h;
}
function buildMap() {
  const scene = new THREE.Scene();
  scene.background = C(0x0c0605);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .35;
  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 1, 2000);
  camera.position.set(0, 200, 222);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 4); controls.enableDamping = true; controls.minDistance = 40; controls.maxDistance = 320; controls.maxPolarAngle = 1.25;
  const hemi = new THREE.HemisphereLight(0xffe6c8, 0x2a140e, .55); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9a6, 2.6); sun.position.set(-90, 120, 60); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 90, bottom: -90, near: 10, far: 400 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xff7a40, .8); rim.position.set(120, 40, -100); scene.add(rim);

  const W = 200, D = 124;
  // Use the same smooth alignment for terrain, road surface, ties and vehicles.
  const routeCells = new Map();
  const cell = (x,z) => Math.floor(x/8) + 256*Math.floor(z/8);
  const corridor = (x,z) => {
    const list = routeCells.get(cell(x,z));
    let hit = null, d2 = 64;
    if (list) for (const p of list) {
      const d = (x-p.x)**2 + (z-p.z)**2;
      if (d < d2) { hit=p; d2=d; }
    }
    return hit ? {p:hit, d:Math.sqrt(d2)} : null;
  };
  const stationLevel=3.5;
  // The railway approaches the platform on one gentle, monotone grade.
  // Elevation is authored in travelled distance, independently of the relief noise.
  function railLevel(distance,length){
    return stationLevel+.54*(1-smooth(0,length-14,distance));
  }
  // Integral of a smoothed grade change. Value, slope and curvature are
  // continuous at both ends of each vertical transition.
  function easingRamp(s,mid,width){
    const v=(s-mid+width)/(2*width);
    if(v<=0)return 0;
    if(v>=1)return s-mid;
    return 2*width*v*v*v*(1-.5*v);
  }
  function roadLevel(s){
    return stationLevel
      +.076*(easingRamp(s,12,10)-easingRamp(s,110,18))
      -.025*(easingRamp(s,132,14)-easingRamp(s,211,14))
      +.021*(easingRamp(s,220,7)-easingRamp(s,241,7));
  }
  function alignment(points, isTrack) {
    const plan = new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal');
    plan.arcLengthDivisions=1200;
    const length=plan.getLength(), n=Math.ceil(length/.32), step=length/n, pts=plan.getSpacedPoints(n);
    const heights=pts.map((_,i)=>isTrack?railLevel(step*i,length):roadLevel(step*i));
    pts.forEach((p,i)=>{
      p.y=heights[i];const c=cell(p.x,p.z);
      for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){
        const id=c+x+256*z;
        if(!routeCells.has(id))routeCells.set(id,[]);
        routeCells.get(id).push(p);
      }
    });
    const curve=new THREE.CatmullRomCurve3(pts);
    curve.arcLengthDivisions=n*3;curve.updateArcLengths();return curve;
  }
  const [sx,sz]=STOPS[0];
  const track=alignment([[-96,-60],[-86,-43],[-76,-26],[-69,-11],[sx,sz]],true);
  const rail=alignment(STOPS,false);
  const surface=(x,z)=>{
    const y=mapH(x,z), hit=corridor(x,z);
    if(!hit)return y;
    const bed=hit.p.y-.32;
    const overWater=y<WATER_Y-.18;
    const graded=overWater?y:Math.min(bed,Math.max(y,bed-.32));
    const blend=THREE.MathUtils.clamp(3.9+Math.max(0,y-graded)*.49,3.9,7.9);
    return THREE.MathUtils.lerp(graded,y,smooth(2.2,blend,hit.d));
  };
  const inRoad=(x,z,r)=>{const a=corridor(x,z);return !!a&&a.d<r};

  const geo = buildHeightfield(W, D, 320, 200, surface, (c, x, y, z, ny) => {
    const n = (fbm(N3, x * .15, z * .15, 2) + 1) / 2;
    if (y < WATER_Y + .3) c.set(0x8a7c5c);
    else if (y < 4) c.copy(C(0x6f7f37)).lerp(C(0xb19b4c), n * .8);
    else if (y < 15) c.copy(C(0x2c4422)).lerp(C(0x4a6630), n);
    else if (y < 21) c.copy(C(0x56603a)).lerp(C(0x7a6a46), n);
    else c.copy(C(0x8b7d66)).lerp(C(0xb7aa90), smooth(21, 27, y));
    if (ny < .78) c.lerp(C(0x5a463a), smooth(.78, .55, ny));
    c.multiplyScalar(1.1 + n * .31);
  });
  const terrain = new THREE.Mesh(geo, groundMat(29));
  terrain.receiveShadow = terrain.castShadow = true; scene.add(terrain);
  // skirt sides with strata
  const skirt = (pts) => {
    const pos = [], col = [], idx = [];
    pts.forEach(([x, z], i) => {
      const h = Math.max(surface(x, z), -1);
      pos.push(x, h, z, x, -1.2, z);
      const top = C(0x4a3226), bot = C(0x241410); col.push(top.r, top.g, top.b, bot.r, bot.g, bot.b);
      if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); scene.add(m);
  };
  const edge = (fx) => Array.from({ length: 321 }, (_, i) => fx(i / 320));
  skirt(edge(t => [-W / 2 + t * W, D / 2])); skirt(edge(t => [-W / 2 + t * W, -D / 2])); skirt(edge(t => [-W / 2, -D / 2 + t * D])); skirt(edge(t => [W / 2, -D / 2 + t * D]));
  // lacquer tray base with Yi zigzag band
  const zt = zigTex(); zt.wrapS = THREE.RepeatWrapping;
  const sideL = new THREE.MeshPhysicalMaterial({ map: zt.clone(), roughness: .3, clearcoat: 1, clearcoatRoughness: .2 }); sideL.map.wrapS = THREE.RepeatWrapping; sideL.map.repeat.set(10, 1); sideL.map.needsUpdate = true;
  const sideS = new THREE.MeshPhysicalMaterial({ map: zt.clone(), roughness: .3, clearcoat: 1, clearcoatRoughness: .2 }); sideS.map.wrapS = THREE.RepeatWrapping; sideS.map.repeat.set(6.4, 1); sideS.map.needsUpdate = true;
  const black = new THREE.MeshPhysicalMaterial({ color: 0x0e0504, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(W + 8, 7, D + 8), [sideS, sideS, black, black, sideL, sideL]);
  base.position.y = -4.7; base.receiveShadow = true; scene.add(base);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W + 9, .6, D + 9), new THREE.MeshPhysicalMaterial({ color: 0x5a110d, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 })); lip.position.y = -1.1; scene.add(lip);
  const goldLine = new THREE.Mesh(new THREE.BoxGeometry(W + 9.3, .16, D + 9.3), new THREE.MeshStandardMaterial({ color: 0xe3a72f, metalness: .9, roughness: .25 })); goldLine.position.y = -.74; scene.add(goldLine);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (g) => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, '#3a140e'); r.addColorStop(.5, '#1a0907'); r.addColorStop(1, '#0c0605'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }) }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -8.3; scene.add(floor);
  // water
  const ripples=canvasTex(512,512,(g,w,h)=>{
    const grad=g.createRadialGradient(245,248,32,245,248,261);
    grad.addColorStop(0,'#24556c');grad.addColorStop(.68,'#287881');grad.addColorStop(1,'#70b39b');
    g.fillStyle=grad;g.fillRect(0,0,w,h);
    for(let i=0;i<2800;i++){
      g.fillStyle=i%3?'rgba(211,247,244,.12)':'rgba(29,61,69,.12)';
      g.fillRect(rnd()*w,rnd()*h,2+rnd()*15,.35+rnd()*1.1);
    }
  });
  const lake = new THREE.Mesh(new THREE.CircleGeometry(16,96),new THREE.MeshPhysicalMaterial({map:ripples,roughness:.24,clearcoat:.48}));
  lake.rotation.x = -Math.PI / 2; lake.position.set(-46, WATER_Y, 16); lake.scale.set(1, 1.25, 1); scene.add(lake);
  const river = (pts, r) => { const cv = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, Math.max(mapH(x, z), WATER_Y) + .15, z))); const m = new THREE.Mesh(new THREE.TubeGeometry(cv, 200, r, 6), new THREE.MeshPhysicalMaterial({ color: 0x2b5468, roughness: .1, clearcoat: 1 })); m.scale.y = .25; m.position.y = .2; scene.add(m); };
  river(Array.from({ length: 20 }, (_, i) => { const z = -60 + i * 6.3; return [-64 + Math.sin(z * .05) * 5, z]; }), .9);
  river(Array.from({ length: 16 }, (_, i) => { const x = -52 + i * 5.4; return [x, -44 + Math.sin(x * .08) * 3]; }), .6);
  // trees
  const hg = yiHouseGeo(.42), townSpots = [[-64, 2, 13, 230], [-36, 23, 5, 18], [-13, -35, 3.5, 12], [8, -14, 7, 70], [34, -27, 4, 14], [52, 22, 6, 26], [22, 40, 5, 20]];
  const trees = new THREE.InstancedMesh(firGeo(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}),3100);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), v3 = new THREE.Vector3();
  let ti = 0; RNG = 777;
  while (ti < trees.count) {
    const x = -98 + rnd() * 196, z = -60 + rnd() * 120, h = surface(x, z);
    if (inRoad(x,z,3.95) || h < 3.5 || h > 19) continue;
    const sl = Math.abs(surface(x + .6, z) - h) + Math.abs(surface(x, z + .6) - h); if (sl > 1.1) continue;
    if(townSpots.some(([sx,sz,r])=>Math.hypot(sx-x,(sz-z)*1.15)<r+.6)||Math.hypot(x-58,z-25)<2.5) continue;
    const k = .55 + rnd() * .7; m4.compose(v3.set(x, h - .1, z), q, s3.set(k, k * (.8 + rnd() * .5), k)); trees.setColorAt(ti,C([0xc9d4ba,0xfff2d1,0xd1e8fa,0xffffff][ti%4]));trees.setMatrixAt(ti++,m4);
  }
  trees.castShadow = true; trees.receiveShadow = true; scene.add(trees);
  // towns

  const total = townSpots.reduce((a, t) => a + t[3], 0);
  const houses = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), total);
  let hi=0;const lp=[];
  townSpots.forEach(([cx,cz,r,n],index)=>{
    const yaw=[.36,-.56,.53,-.38,-.13,.54,-.87][index],c=Math.cos(yaw),s=Math.sin(yaw);
    const extent=Math.ceil(r/1.6);
    for(let i=-extent;i<=extent;i++)for(let j=-extent;j<=extent;j++){
      const u=i*1.74+(j%2)*.48,v=j*1.5+Math.sign(j)*.22;
      if(Math.hypot(u,1.16*v)>r||rnd()<.11)continue;
      const x=cx+c*u+s*v,z=cz-s*u+c*v,h=surface(x,z);
      if(h<WATER_Y+.26||inRoad(x,z,3.95)||Math.hypot(x-58,z-25)<2.8||
        (Math.abs(x-sx-2)<2&&z>sz-14&&z<sz)||Math.abs(surface(x+.6,z)-surface(x-.6,z))+Math.abs(surface(x,z+.55)-surface(x,z-.55))>.57)continue;
      const k=.79+rnd()*.27,a=yaw+((j%2)?Math.PI:0);
      q.setFromAxisAngle(_Y,a);
      houses.setMatrixAt(hi,m4.compose(v3.set(x,h-.08,z),q,s3.set(k,k*(.94+rnd()*.21),k)));
      houses.setColorAt(hi++,C([0xfffcf6,0xe5d4ba,0xffd9b6,0xe7edfb][hi%4]));
      lp.push(x+.434*k*Math.sin(a)+.33*k*Math.cos(a),h+.27*k,z+.434*k*Math.cos(a)-.33*k*Math.sin(a));
    }
  });
  houses.count=hi;houses.castShadow=houses.receiveShadow=true;scene.add(houses);





  const lgeo = new THREE.BufferGeometry(); lgeo.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const townLights = new THREE.Points(lgeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffb860, size: 2.2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); scene.add(townLights);
  const DAYBG = C(0x0c0605), NIGHTBG = C(0x04030a), SUNDAY = C(0xffd9a6), MOON = C(0x8aa4e0);
  let night = 0, nightGoal = 0, coverMode = false, coverK = 0, coverDist = 350;
  // cover: museum-style spotlight on the sandbox + warm rim from behind
  const spot = new THREE.SpotLight(0xffdcae, 0, 0, .46, .55, 0); spot.position.set(60, 300, 200); spot.target.position.set(-4, 0, 4);
  spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -.0005; scene.add(spot, spot.target);
  const coverRim = new THREE.DirectionalLight(0xffa850, 0); coverRim.position.set(-80, 90, -260); scene.add(coverRim);
  // ---- route: a road for the coach (Xichang onward) + a railway that brings the bullet train into Xichang ----
  const ribbon = (curve, width, yOff, segs, offset = 0) => {
    const pos = [], idx = [], up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k <= segs; k++) { const u = k / segs, p = curve.getPointAt(u), tg = curve.getTangentAt(u), sd = new THREE.Vector3().crossVectors(tg, up).normalize(); [offset - width / 2, offset + width / 2].forEach(o => pos.push(p.x + sd.x * o, p.y + yOff, p.z + sd.z * o)); if (k < segs) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const RS = 1600;
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x4a3c32, roughness: .8, emissive: 0x1a0c06, emissiveIntensity: .6, polygonOffset: true, polygonOffsetFactor: -2 });
  const road = new THREE.Mesh(ribbon(rail, 2.8, 0, RS), asphalt); road.receiveShadow = true; scene.add(road);
  const edgeM = new THREE.MeshStandardMaterial({ color: 0xe8b84a, metalness: .5, roughness: .35, emissive: 0x8a5010, emissiveIntensity: .9, polygonOffset: true, polygonOffsetFactor: -3 });
  [-1.3, 1.3].forEach(o => scene.add(new THREE.Mesh(ribbon(rail, .26, .02, RS, o), edgeM)));
  const trailM = new THREE.MeshBasicMaterial({ color: 0xffb848, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const lit = new THREE.Mesh(ribbon(rail, 1.9, .05, RS), trailM); lit.geometry.setDrawRange(0, 0); scene.add(lit);
  const litCore = new THREE.Mesh(ribbon(rail, .4, .07, RS), new THREE.MeshBasicMaterial({ color: 0xe8b860, polygonOffset: true, polygonOffsetFactor: -5 })); litCore.geometry.setDrawRange(0, 0); scene.add(litCore);
  // Continuous ballasted track bed and supported road deck across low ground.
  function boxBatch(boxes,material){
    if(!boxes.length)return;
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),material,boxes.length);
    const m=new THREE.Matrix4(),rot=new THREE.Quaternion(),scale=new THREE.Vector3();
    boxes.forEach(([pos,angle,x,y,z],i)=>{
      m.compose(pos,rot.setFromAxisAngle(_Y,angle),scale.set(x,y,z));mesh.setMatrixAt(i,m);
    });
    mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);return mesh;
  }
  const piers=[],guides=[],tips=[];
  function deckUnder(curve,width,depth,material){
    const n=Math.ceil(curve.getLength()/.55), vertices=[], indices=[], pts=curve.getSpacedPoints(n);
    const right=new THREE.Vector3();
    pts.forEach((p,i)=>{
      right.subVectors(pts[Math.min(n,i+1)],pts[Math.max(0,i-1)]).cross(_Y).normalize();
      for(const side of [-1,1]){
        const x=p.x+side*right.x*width/2,z=p.z+side*right.z*width/2;
        vertices.push(x,p.y-.018,z,x,p.y-depth,z);
      }
      if(!i)return;
      const a=(i-1)*4;
      for(const [j,k] of [[0,1],[1,3],[3,2]])indices.push(a+j,a+k,a+j+4,a+k,a+k+4,a+j+4);
    });
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
    const deck=new THREE.Mesh(g,material);deck.receiveShadow=true;scene.add(deck);
    for(let i=3;i<n;i+=9){
      const p=pts[i],y=surface(p.x,p.z);
      if(p.y-y<depth-.05)continue;
      const h=p.y-y-depth+.55;
      const yaw=Math.atan2(pts[i+1].x-p.x,pts[i+1].z-p.z);
      piers.push([new THREE.Vector3(p.x,y+h/2-.35,p.z),yaw,width*.58,h,.54]);
      if(h>1.25)piers.push([new THREE.Vector3(p.x,p.y-depth-.07,p.z),yaw,width*.88,.24,.72]);
    }
  }
  const stoneBed=new THREE.MeshStandardMaterial({color:0x725848,side:THREE.DoubleSide,roughness:.94});
  deckUnder(rail,2.8,.74,stoneBed);
  deckUnder(track,2.04,.74,stoneBed);
  scene.add(new THREE.Mesh(ribbon(track,2.04,0,480),stoneBed));
  boxBatch(piers,stoneBed);
  const enamel=new THREE.MeshStandardMaterial({color:0xf4e2b7,roughness:.64});
  const bronze=new THREE.MeshStandardMaterial({color:0xbe772b,metalness:.32,roughness:.48});
  for(let d=2;d<rail.getLength()-1;d+=2.25){
    const u=d/rail.getLength(),p=rail.getPointAt(u),t=rail.getTangentAt(u);
    if(STOPS.some(([x,z])=>Math.hypot(x-p.x,z-p.z)<3.15))continue;
    const right=new THREE.Vector3().crossVectors(_Y,t).normalize(),yaw=Math.atan2(t.x,t.z);
    if(Math.floor(d/2.25)%2===0){
      for(const sign of [-1,1]){
        const side=p.clone().addScaledVector(right,sign*1.34);
        guides.push([side.clone().addScaledVector(_Y,.2),yaw,.11,.52,.12]);
        tips.push([side.addScaledVector(_Y,.5),yaw,.13,.13,.14]);
      }
    }
  }
  boxBatch(guides,enamel);boxBatch(tips,bronze);
  const bridgeParts=[];
  for(const sign of [-1,1]){
    const pts=[];
    for(let i=0;i<=80;i++){
      const u=(8+i*.32)/rail.getLength(),point=rail.getPointAt(u),t=rail.getTangentAt(u);
      point.addScaledVector(new THREE.Vector3().crossVectors(_Y,t).normalize(),sign*1.34);
      point.y+=.51;pts.push(point);
      if(i%5===0)bridgeParts.push([point.clone().addScaledVector(_Y,-.25),Math.atan2(t.x,t.z),.09,.54,.09]);
    }
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),88,.048,6),enamel));
  }
  boxBatch(bridgeParts,bronze);
  // railway into Xichang station
  const railM = new THREE.MeshStandardMaterial({ color: 0xd8dde0, metalness: .9, roughness: .25 });
  [-.5, .5].forEach(o => { const g = ribbon(track, .16, .22, 600, o); scene.add(new THREE.Mesh(g, railM)); });
  const TSL = Math.floor(track.getLength() / .9), tSleep = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, .14, .32), new THREE.MeshStandardMaterial({ color: 0x4a3a2e, roughness: .9 }), TSL);
  for (let k = 0; k < TSL; k++) { const u = k / TSL, p = track.getPointAt(u), tg = track.getTangentAt(u), side = new THREE.Vector3().crossVectors(_Y,tg).normalize(), upv = new THREE.Vector3().crossVectors(tg,side).normalize(); m4.makeBasis(side, upv, tg); m4.setPosition(p.x, p.y + .06, p.z); tSleep.setMatrixAt(k, m4); }
  tSleep.receiveShadow = true; scene.add(tSleep);
  const tLit = new THREE.Mesh(ribbon(track, 1.4, .1, 600), trailM); tLit.geometry.setDrawRange(0, 0); scene.add(tLit);
  // Xichang West station platform
  const plat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.18, 10.6), new THREE.MeshStandardMaterial({ color: 0xcfc6b8, roughness: .8 }));
  { const u=1-7/track.getLength(),p = track.getPointAt(u), tg = track.getTangentAt(u); plat.position.set(p.x+tg.z*2.24,p.y-.1,p.z-tg.x*2.24); plat.rotation.y = Math.atan2(tg.x, tg.z); plat.castShadow = plat.receiveShadow = true; scene.add(plat); }
  const canopy=[],columns=[],platformEdge=[];
  for(const z of [-3.8,-1.28,1.28,3.8]){
    columns.push([new THREE.Vector3(.42,1.74,z).applyQuaternion(plat.quaternion).add(plat.position),plat.rotation.y,.13,2.32,.13]);
    columns.push([new THREE.Vector3(.08,2.84,z).applyQuaternion(plat.quaternion).add(plat.position),plat.rotation.y,1.7,.1,.15]);
  }
  canopy.push([plat.position.clone().addScaledVector(_Y,2.97),plat.rotation.y,1.9,.18,9.55]);
  platformEdge.push([new THREE.Vector3(-.82,.6,0).applyQuaternion(plat.quaternion).add(plat.position),plat.rotation.y,.1,.02,10.2]);
  boxBatch(columns,bronze);boxBatch(canopy,new THREE.MeshStandardMaterial({color:0x384352,metalness:.35,roughness:.52}));boxBatch(platformEdge,edgeM);
  // each stop's true position along the rail (arc-length), so the lit rail ends exactly at the station
  const railPts = rail.getSpacedPoints(4000);
  const stopU = STOPS.map(([x, z], i) => { if (i === 0) return 0; if (i === STOPS.length - 1) return 1; let best = 0, bd = Infinity; railPts.forEach((p, k) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = k; } }); return best / 4000; });
  // pins
  const pins = STOPS.map(([x, z], i) => {
    const y = corridor(x,z).p.y+.12;
    const g = new THREE.Group(); g.position.set(x, y, z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, 16, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false, map: canvasTex(4, 64, (gg) => { const gr = gg.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); gg.fillStyle = gr; gg.fillRect(0, 0, 4, 64); }) }));
    beam.position.y = 8; g.add(beam);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, .14, 8, 48), new THREE.MeshStandardMaterial({ color: 0xffd57a, emissive: 0xffa030, emissiveIntensity: 1.5 })); ring.rotation.x = Math.PI / 2; g.add(ring);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, .3, 32), new THREE.MeshPhysicalMaterial({ color: 0xa8201a, clearcoat: 1, roughness: .3 })); g.add(disc);
    scene.add(g); return { g, ring, top: new THREE.Vector3(x, y + 4, z) };
  });
  // gold name plaques on top of the beams (shown on cover, plan and closing views)
  const NAMES = ['Xichang', 'Qionghai Lake', 'Cliff Village', 'Lacquer & Script', 'Yi Homestay', 'Torch Festival', 'Village Co-op'];
  const plaques = pins.map((pn, i) => {
    const mc = document.createElement('canvas').getContext('2d'); mc.font = '600 66px Oswald, sans-serif'; const tw = Math.ceil(mc.measureText(NAMES[i]).width), W = 150 + tw + 46, Hh = 150;
    const t = canvasTex(W, Hh, (g, w, h) => { g.fillStyle = 'rgba(30,9,7,.94)'; g.beginPath(); g.roundRect(6, 14, w - 12, h - 28, 40); g.fill(); g.lineWidth = 6; const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#fff0b8'); gr.addColorStop(.5, '#e3a72f'); gr.addColorStop(1, '#f7d57a'); g.strokeStyle = gr; g.stroke(); g.fillStyle = '#a8201a'; g.beginPath(); g.arc(76, h / 2, 40, 0, 7); g.fill(); g.strokeStyle = '#f7d57a'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#ffe9a8'; g.font = '700 50px Oswald, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), 76, h / 2 + 3); g.textAlign = 'left'; g.font = '600 66px Oswald, sans-serif'; g.fillText(NAMES[i], 134, h / 2 + 3); });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, opacity: 0 })); const k = 7.6 / Hh; sp.scale.set(W * k, Hh * k, 1); sp.center.set(76 / W, 0); sp.userData.base = pn.g.position.clone(); sp.userData.dy = [0, 0, 0, -6, 3, 0, 0][i]; sp.renderOrder = 20; scene.add(sp); return sp;
  });
  let plaqueK = 0, finaleOn = false;
  // Butuo bonfire & glow
  const bf = firePoints(60, { height: 5, radius: .6, size: .12, speed: .5, kind: 1 }); bf.position.set(58, surface(58,25) + .2, 25); scene.add(bf);
  const bfFlame = flame(2.6, 5.2, .9); bfFlame.position.set(58, surface(58,25) + .1, 25); scene.add(bfFlame);
  const bfl = new THREE.PointLight(0xff7a30, 40, 26, 1.6); bfl.position.set(58, surface(58,25) + 3, 25); scene.add(bfl);
  // engraved region names
  const label = (txt, x, z, size, rot = 0) => {
    const t = canvasTex(1024, 160, (g, w, h) => { g.font = `700 ${size}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,226,150,.9)'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 8; g.fillText(txt.split('').join(String.fromCharCode(8202)), w / 2, h / 2); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(50, 7.8), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: .95, color: 0xffe2a0 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = rot; m.position.set(x, mapH(x, z) + 6, z); m.renderOrder = 5; scene.add(m); return m;
  };
  const labels = [label('XICHANG', -74, 26, 92, Math.PI / 2), label('ZHAOJUE', 10, -2, 92), label('BUTUO', 72, -16, 92), label('QIONGHAI', -52, 50, 64)];
  // ---- vehicles: Fuxing-style bullet train (3 cars) and a Yi-patterned tour coach ----
  const VM = { white: new THREE.MeshStandardMaterial({ color: 0xebe8df, roughness: .6, metalness: 0 }), red: new THREE.MeshStandardMaterial({ color: 0xb3261c, roughness: .4 }), gold: new THREE.MeshStandardMaterial({ color: 0xb8862a, roughness: .5, metalness: .2 }), glass: new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: .35, metalness: .2 }), black: new THREE.MeshStandardMaterial({ color: 0x141010, roughness: .7 }) };
  const box = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const carGeo = lead => { const g = new THREE.Group();
    box(g, 1.3, 1.15, 4.3, VM.white, 0, .78, 0); box(g, 1.34, .26, 4.32, VM.black, 0, .36, 0); box(g, 1.36, .3, 3.9, VM.glass, 0, 1.0, 0); box(g, 1.37, .1, 4.34, VM.red, 0, .62, 0); box(g, 1.37, .05, 4.34, VM.gold, 0, .54, 0);
    const rf = new THREE.Mesh(new THREE.CylinderGeometry(.65, .65, 4.3, 16, 1, false, -Math.PI / 2, Math.PI), VM.white); rf.rotation.x = -Math.PI / 2; rf.scale.set(1, 1, .32); rf.position.set(0, 1.35, 0); g.add(rf);
    if (lead) { const nose = new THREE.Mesh(new THREE.SphereGeometry(.66, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), VM.white); nose.rotation.x = Math.PI / 2; nose.scale.set(1, 2.6, .95); nose.position.set(0, .82, 2.15); nose.castShadow = true; g.add(nose); const wind = new THREE.Mesh(new THREE.SphereGeometry(.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 3), VM.glass); wind.rotation.x = Math.PI / 2 - .5; wind.scale.set(1, 1.4, .6); wind.position.set(0, 1.12, 2.4); g.add(wind); box(g, 1.0, .1, 1.2, VM.red, 0, .55, 2.6); }
    for(const z of [-1.5,1.5])box(g,1.1,.3,.9,VM.black,0,.18,z);
    for(const z of [-1.72,-1.18,-.62,-.06,.5,1.06,1.62])box(g,1.375,.32,.046,VM.white,0,1,z);
    for(const z of [-1.94,1.94])box(g,1.377,.72,.12,VM.white,0,.94,z);
    for(const z of [-1.05,.78])box(g,.66,.073,.72,VM.black,0,1.56,z);
    if(lead){
      const shield=new THREE.Mesh(new THREE.SphereGeometry(.5,16,10),VM.glass);
      shield.scale.set(.91,.25,1.08);shield.position.set(0,1.34,2.67);shield.rotation.x=.26;g.add(shield);
      for(const k of [-1,1])box(g,.18,.055,.15,VM.gold,k*.25,.74,3.69);
    }
    return g;
  };
  const train = new THREE.Group(), cars = [carGeo(true), carGeo(false), carGeo(false)]; cars.forEach(c => { c.scale.setScalar(.8); train.add(c); }); scene.add(train);
  const headGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0c0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); headGlow.scale.set(1.6, 1.6, 1); scene.add(headGlow);
  // Keep the gangways closed through bends. Bind both headlamps to the cab.
  const lampMat=new THREE.MeshStandardMaterial({color:0xffebc0,emissive:0xffdd88,emissiveIntensity:2.1});
  for(const side of [-1,1]){
    box(cars[0],.16,.06,.055,lampMat,.24*side,.73,3.735);
    box(cars[2],.18,.08,.05,VM.red,.41*side,.76,-2.16);
  }
  const bus = new THREE.Group();
  box(bus, 1.5, .9, 3.8, VM.red, 0, .75, 0); box(bus, 1.52, .55, 3.6, VM.glass, 0, 1.45, -.05); box(bus, 1.5, .12, 3.8, VM.white, 0, 1.79, 0); box(bus, 1.54, .08, 3.82, VM.gold, 0, 1.15, 0); box(bus, 1.42, .5, .06, VM.glass, 0, 1.4, 1.9);
  { const zt = zigTex(); zt.wrapS = THREE.RepeatWrapping; zt.repeat.set(3, 1); [-1, 1].forEach(k => { const st = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .32), new THREE.MeshStandardMaterial({ map: zt, roughness: .6 })); st.rotation.y = k * Math.PI / 2; st.position.set(k * .77, .78, 0); bus.add(st); }); }
  [[-.7, 1.2], [.7, 1.2], [-.7, -1.2], [.7, -1.2]].forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .22, 14), VM.black); w.rotation.z = Math.PI / 2; w.position.set(x, .3, z); bus.add(w); });
  const wheels=bus.children.slice(-4);
  box(bus,1.1,.1,.96,VM.white,0,1.88,-.52);
  for(const k of [-1,1]){
    box(bus,.24,.12,.05,VM.red,k*.5,.56,-1.91);
    box(bus,.18,.06,.09,VM.black,k*.83,1.53,1.77);
    box(bus,.07,.21,.14,VM.black,k*.91,1.44,1.81);
  }
  for(const wheel of wheels){
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.155,.155,.245,12),VM.white);
    const spoke=new THREE.Mesh(new THREE.BoxGeometry(.23,.25,.035),VM.gold);
    wheel.add(hub,spoke);
  }
  for(const k of [-1,1]){
    box(bus,.23,.13,.05,VM.white,k*.47,.62,1.91);
    for(const z of [-1.2,-.55,.1,.75,1.4])box(bus,.035,.54,.05,VM.black,k*.764,1.45,z);
  }
  bus.scale.setScalar(1.15); scene.add(bus);
  const busGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe6b0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); busGlow.scale.set(1.4, 1.4, 1); scene.add(busGlow);
  const tLight = new THREE.PointLight(0xffc070, 30, 24, 1.5); scene.add(tLight);
  // Sample the two wheel contacts instead of just the tangent at the centre.
  const front=new THREE.Vector3(),rear=new THREE.Vector3(),axis=new THREE.Vector3(),right=new THREE.Vector3(),normal=new THREE.Vector3();
  const basis=new THREE.Matrix4(),trackLen=track.getLength(),startU=9.45/trackLen;
  const place=(obj,curve,u,half,offset,reverse=false)=>{
    const du=half/curve.getLength();
    curve.getPointAt(Math.min(1,u+du),front);curve.getPointAt(Math.max(0,u-du),rear);
    axis.subVectors(front,rear).normalize();if(reverse)axis.negate();
    right.crossVectors(_Y,axis).normalize();normal.crossVectors(axis,right).normalize();
    obj.quaternion.setFromRotationMatrix(basis.makeBasis(right,normal,axis));
    obj.position.copy(front).lerp(rear,.5).addScaledVector(normal,offset);
  };
  for (let j=1;j<cars.length;j++)box(cars[j],.82,.8,.45,VM.black,0,.78,2.32);
  let trainU=startU,curU=0,active='train',reverseBus=false;
  const setTrain=u=>{
    trainU=THREE.MathUtils.clamp(u,startU,1);
    cars.forEach((car,i)=>place(car,track,trainU-i*3.75/trackLen,1.2,.196));
    headGlow.position.set(0,.85,3.84).multiplyScalar(.8).applyQuaternion(cars[0].quaternion).add(cars[0].position);
    tLit.geometry.setDrawRange(0,Math.round(trainU*600)*6);
  };
  const setU=u=>{
    curU=u;place(bus,rail,u,1.38,.024,reverseBus);
    for(const wheel of wheels)wheel.rotation.x=u*rail.getLength()/.345*(reverseBus?-1:1);
    busGlow.position.set(0,.8,2.3).applyQuaternion(bus.quaternion).add(bus.position);
    const n=Math.round(THREE.MathUtils.clamp(u,0,1)*RS)*6;
    lit.geometry.setDrawRange(0,n);litCore.geometry.setDrawRange(0,n);
  };
  const activePos = () => active === 'train' ? cars[0].position : bus.position;
  const roadLen = rail.getLength(), parkU = i => i === 0 ? 3.6 / roadLen : stopU[i] - 3.6 / roadLen, TRAIN_END = 1 - 3.4 / track.getLength();
  setTrain(0); setU(parkU(0));
  const overview = { pos: new THREE.Vector3(0, 200, 222), tgt: new THREE.Vector3(0, -4, 2) };
  if (PH) overview.pos.multiplyScalar(1.04);
  let follow = null, flight = null, camGoal = null, arrivalTimer=0;
  const api = {
    scene, camera, controls, bloom: [.46, .5, .88], exposure: 1.05,
    stopU, rail, get travelling(){ return !!flight; },
    labelPos: i => pins[i].top,
    overview() { if(flight)return; follow = null; controls.autoRotate = false; camGoal = { pos: overview.pos.clone(), tgt: overview.tgt.clone() }; },
    travel(i, cb) {
      controls.autoRotate = false; camGoal=null;
      if (i === 0 && trainU < TRAIN_END - 1e-4) { active = 'train'; flight = { train: true, from: trainU, to: TRAIN_END, t: -.17, dur: 4.1, cb }; follow = true; return; }
      if (trainU < TRAIN_END) setTrain(TRAIN_END);
      active = 'bus';
      reverseBus=parkU(i)<curU; const from = curU, to = parkU(i), dur = Math.max(2.15,Math.min(5.4,Math.abs(to-from)*18));
      flight = { from, to, t: -.46/dur, dur, cb, destination:i }; follow = true;
    },
    setStop(i) { reverseBus=false; finaleOn = false; if (api.shiftY) { api.shiftY = 0; resize(); } if (coverMode) api.cover(false); nightGoal = 0; setTrain(TRAIN_END); active = 'bus'; setU(parkU(i));
      const n=Math.round(stopU[i]*RS)*6;
      lit.geometry.setDrawRange(0,n);litCore.geometry.setDrawRange(0,n);tLit.geometry.setDrawRange(0,3600);
      controls.autoRotate=false; },
    cover(on, nightLevel = 1, shift = .225, dist = 300) {
      clearTimeout(arrivalTimer);coverDist = dist; finaleOn = false;
      coverMode = on; nightGoal = on ? nightLevel : 0; follow = null; flight = null; controls.autoRotate = false; controls.enabled = !on;
      api.shift = on ? shift : 0; api.shiftY = on ? .04 : 0; resize();
      if (on) { pins.forEach(p=>p.ring.material.emissiveIntensity=1.5);reverseBus=false; setTrain(0); active = 'train'; setU(parkU(0)); camGoal = null; } else camGoal = { pos: overview.pos.clone(), tgt: overview.tgt.clone() };
    },
    finale() { finaleOn = true; if (coverMode) { coverMode = false; controls.enabled = true; api.shift = 0; } nightGoal = 1; api.shiftY = .275; resize(); flight = null; follow = null; setTrain(TRAIN_END); active = 'bus'; setU(parkU(6)); lit.geometry.setDrawRange(0,RS*6);litCore.geometry.setDrawRange(0,RS*6);tLit.geometry.setDrawRange(0,3600); camGoal = { pos: new THREE.Vector3(0, 236, 132), tgt: new THREE.Vector3(0, -4, 6) }; controls.autoRotate = true; controls.autoRotateSpeed = .5; pins.forEach(p => p.ring.material.emissiveIntensity = 3); },
    update(dt, t) {
      night += (nightGoal - night) * (1 - Math.exp(-dt * 1.4));
      sun.intensity = 2.6 * (1 - night) + .55 * night; sun.color.lerpColors(SUNDAY, MOON, night);
      hemi.intensity = .55 * (1 - night) + .1 * night; rim.intensity = .8 * (1 - night) + .45 * night;
      scene.background.lerpColors(DAYBG, NIGHTBG, night); scene.environmentIntensity = .35 * (1 - night) + .06 * night;
      townLights.material.opacity = night * .95; tLight.intensity = 4 + night * 14; headGlow.material.opacity = busGlow.material.opacity = .12 + night * .4;
      if (coverMode || finaleOn) plaqueK += (1 - plaqueK) * (1 - Math.exp(-dt * 2)); else plaqueK = 0; plaques.forEach(p => { p.material.opacity = plaqueK; p.visible = plaqueK > .01; p.position.copy(p.userData.base).y += (finaleOn ? 3 : 15.5) + p.userData.dy; });
      coverK += ((coverMode ? 1 : 0) - coverK) * (1 - Math.exp(-dt * 1.6)); spot.intensity = coverK * 3.4; coverRim.intensity = coverK * 1.6;
      if (coverMode) { const a=1.46+Math.sin(t*.04)*.075;
        const dist=coverDist*Math.max(1,1.78/camera.aspect);
        camera.position.set(Math.cos(a)*dist,dist*.64+Math.sin(t*.1)*5,Math.sin(a)*dist); camera.lookAt(0, -8, 4); bf.material.uniforms.time.value = t; bfFlame.userData.tick(t, camera); return; }
      bf.material.uniforms.time.value = t; bfFlame.userData.tick(t, camera);
      bfl.intensity = 36 + Math.sin(t * 13) * 6 + Math.sin(t * 7) * 4;
      pins.forEach((p, k) => { p.ring.rotation.z = t * .6 + k; p.ring.scale.setScalar(1 + Math.sin(t * 2.4 + k) * .06); });
      if (flight) {
        flight.t += dt / flight.dur; const k=THREE.MathUtils.clamp(flight.t,0,1);
        // Cosine ramps into/out of a uniform cruising section.
        const a=flight.train ? .24 : .21;
        const ramp=x=>(x-a/Math.PI*Math.sin(Math.PI*x/a))/(2*(1-a));
        const e=k<a?ramp(k):k>1-a?1-ramp(1-k):(k-a*.5)/(1-a);
        const uu = flight.from + (flight.to - flight.from) * e; if (flight.train) setTrain(uu); else setU(uu);
        if(k>=1){
          if(!flight.train){const count=Math.round(stopU[flight.destination]*RS)*6;lit.geometry.setDrawRange(0,count);litCore.geometry.setDrawRange(0,count)}
          else tLit.geometry.setDrawRange(0,600*6);
          const cb=flight.cb;flight=null; arrivalTimer=setTimeout(() => cb && cb(), 270); }
      }
      if (follow) {
        const p = activePos(), tg = active === 'train' ? track.getTangentAt(Math.min(.999, Math.max(.001, trainU))) : rail.getTangentAt(Math.min(.999, Math.max(.001, curU)));
        const back = new THREE.Vector3(-tg.x, 0, -tg.z).normalize(); if(active==='bus'&&reverseBus)back.negate();
        // Hold the horizon on a stable three-quarter view through tight bends.
        const goalPos=active==='train'
          ?new THREE.Vector3(p.x+29,stationLevel+29,p.z+32)
          :new THREE.Vector3(p.x+19+back.x*10,p.y+36,p.z+39+back.z*7);
        const easeFollow=1-Math.exp(-dt*3.4);
        camera.position.lerp(goalPos,easeFollow);
        const lookTarget=p.clone();
        if(active==='train'){lookTarget.y=stationLevel+.8;lookTarget.addScaledVector(back,2.1)}
        controls.target.lerp(lookTarget,easeFollow);
      } else if (camGoal) {
        camera.position.lerp(camGoal.pos, 1 - Math.exp(-dt * 2)); controls.target.lerp(camGoal.tgt, 1 - Math.exp(-dt * 2));
        if (camera.position.distanceTo(camGoal.pos) < .5) camGoal = null;
      }
      tLight.position.copy(activePos()).y+=3;
      controls.update(dt);
    }
  };
  return api;
}

/* ================= LAKE: Qionghai at dusk ================= */
function waterNormals() {
  const S = 256, data = new Uint8Array(S * S * 4), waves = [];
  for (let i = 0; i < 110; i++) waves.push([Math.round((rnd() - .5) * 90), Math.round((rnd() - .5) * 90), rnd() * 6.28, 1 / (1 + i * .12)]);
  const H = (x, y) => waves.reduce((a, [kx, ky, ph, amp]) => a + amp * Math.sin(6.2832 * (kx * x + ky * y) / S + ph), 0);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), v = new THREE.Vector3(-dx * .35, -dy * .35, 1).normalize(), o = (y * S + x) * 4;
    data[o] = (v.x * .5 + .5) * 255; data[o + 1] = (v.y * .5 + .5) * 255; data[o + 2] = (v.z * .5 + .5) * 255; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
function buildLake() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .5, 20000);
  camera.position.set(-6, 7, 70);
  const sunDir=new THREE.Vector3(.04,.193,-1).normalize();
  const dusk=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{sun:{value:sunDir}},
    vertexShader:`varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;uniform vec3 sun;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float haze(vec2 p){
      vec2 f=fract(p); f=f*f*(3.-2.*f);vec2 a=floor(p);
      return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),f.x),f.y);
    }
    void main(){
      vec3 n=normalize(ray);float h=max(0.,n.y);float d=length(n-sun);
      vec3 c=mix(vec3(1.85,.68,.32),vec3(.39,.43,.74),smoothstep(.035,.33,h));
      c=mix(c,vec3(.047,.145,.35),smoothstep(.29,.69,h));
      vec2 p=n.xz/max(h,.06)*vec2(1.5,6.);
      float bands=haze(p)*.6+haze(2.4*p)*.28+haze(6.*p)*.12;
      c=mix(c,vec3(1.8,.89,.56),.50*smoothstep(.55,.82,bands)*smoothstep(.06,.22,h));
      c+=vec3(1.,.53,.19)*(.78*exp(-5.*d)+2.*exp(-29.*d));
      c+=vec3(8.,6.,3.)*(1.-smoothstep(.022,.023,d));
      gl_FragColor=vec4(c,1.);
    }`});
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(8500,48,28),dusk));
  scene.fog=new THREE.FogExp2(0xf0a282,.00033);
  const water = new Water(new THREE.PlaneGeometry(9000,9000),{textureWidth:PH?512:896,textureHeight:PH?512:896,waterNormals:waterNormals(),sunDirection:sunDir.clone(),sunColor:0xffcc8e,waterColor:0x216278,distortionScale:1.25,fog:true});






  water.rotation.x = -Math.PI / 2; water.material.uniforms.size.value = 2.2; scene.add(water);
  const sunL = new THREE.DirectionalLight(0xffb070, 2.2); sunL.position.copy(sunDir).multiplyScalar(400); scene.add(sunL);
  scene.add(new THREE.HemisphereLight(0xffdec7, 0x586176, 1.4));
  // mountain ranges (far, mid) and Lushan (near, forested)
  const range = (dist, height, col, seed, span = 6000, xoff = 0) => {
    const n = makeNoise(seed);
    const g = buildHeightfield(span, 900, 400, 40, (x, z) => { const front = smooth(450, -100, z); return Math.max(-5, ((fbm(n, x * .0007, z * .002, 5) * .7 + .55) * height + ridged(n, x * .0018, z * .004, 4) * height * .28) * front - 4); }, (c, x, y) => c.copy(C(col)).multiplyScalar(.7 + Math.min(1, y / height) * .45));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); m.position.set(xoff, 0, -dist); scene.add(m); return m;
  };
  range(3900, 480, 0x956d84, 13); range(2700, 305, 0x66577b, 5); range(1800, 153, 0x354966, 9);
  for (let i = 0; i < 10; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0xffc8a8, transparent: true, opacity: .22, depthWrite: false })); m.scale.set(1400 + rnd() * 800, 160 + rnd() * 80, 1); m.position.set(-2600 + rnd() * 5200, 70 + rnd() * 90, -1500 - rnd() * 1800); scene.add(m); }
  // Lushan to the left-front, Xichang shore to the right
  const lushanN = makeNoise(17);
  const lushan = buildHeightfield(1400, 900, 220, 140, (x, z) => { const r = Math.hypot(x / 1.2, z); return Math.max(-6, -34+205 * Math.exp(-(r * r) / (2 * 260 * 260)) + ridged(lushanN, x * .006, z * .006, 4) * 70 * smooth(420, 60, r) - 8); },
    (c, x, y, z, ny) => { const n = (lushanN(x * .05, z * .05) + 1) / 2; c.copy(C(0x152c35)).lerp(C(0x355349), n); if (y < 8) c.lerp(C(0x6a5a40), .6); if (ny < .7) c.lerp(C(0x3a3028), .4); });
  const lm = new THREE.Mesh(lushan, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); lm.position.set(-780, 0, -890); scene.add(lm);
  // city lights on the far right shore (Xichang)
  const shore = buildHeightfield(2600, 300, 160, 20, (x, z) => Math.max(-4, 12 + fbm(N4, x * .004, z * .01, 3) * 14 - smooth(-60, 140, z) * 18), (c) => c.set(0x2a2420));
  const sm = new THREE.Mesh(shore, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); sm.position.set(1300, 0, -1150); scene.add(sm);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  // The skyline sits below the mountain ridgeline, with inset lit windows.
  const skyline=[],windows=[];
  for(let i=0;i<80;i++){
    const x=20+i*15,z=-1110-rnd()*47,h=9+Math.pow(rnd(),2)*25+9*Math.sin(i*.18);
    skyline.push(block(10,h+5,10,0x434761,x,h*.5-2.5,z));
    for(let y=6;y<h-1;y+=3.4)for(let j=-1;j<=1;j++)if(rnd()<.38)windows.push(x+j*2.9,y,z+5.14);
  }
  scene.add(enamel(skyline));
  const townWindows=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(windows,3));
  scene.add(new THREE.Points(townWindows,new THREE.PointsMaterial({color:0xffdd97,size:1.7,fog:false})));
  // Ribbed wooden skiff. Both gunwales curve upward into the stems.
  const hull=[],planks3=[],rail3=[];
  const bank=(t,k,high)=>[t*3.35,(high?.49:-.21)+.42*t*t,k*(high?.87:.56)*(1-Math.pow(Math.abs(t),2.6))];
  for(let j=0;j<20;j++){
    const a=j*.1-1,b=a+.1;
    for(const k of [-1,1]){
      const A=bank(a,k,false),B=bank(a,k,true),C=bank(b,k,false),D=bank(b,k,true);
      hull.push(...A,...B,...C,...C,...B,...D);
      rail3.push(limb(B,D,.046,.046,0xc89656,6));
    }
    hull.push(...bank(a,-1,false),...bank(a,1,false),...bank(b,1,false),...bank(b,1,false),...bank(b,-1,false),...bank(a,-1,false));
  }
  const board=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(hull,3));board.computeVertexNormals();
  for(const a of [-.52,0,.52])planks3.push(block(.42,.105,bank(a,1,true)[2]*1.94,0xb58557,a*3.35,.39+.42*a*a,0));
  const skiff=enamel([...rail3,...planks3,part(board,0x713820),limb([-1.7,.7,-.55],[2.28,.75,.47],.045,.056,0xd7ad70)],{side:THREE.DoubleSide});
  skiff.position.set(-2,0,36);scene.add(skiff);






  // boardwalk with posts and rails
  const walk = new THREE.CatmullRomCurve3([new THREE.Vector3(14, 0, 80), new THREE.Vector3(6, 0, 40), new THREE.Vector3(18, 0, 0), new THREE.Vector3(6, 0, -50), new THREE.Vector3(30, 0, -110)]);
  const wood = new THREE.MeshStandardMaterial({ map: woodTex([120, 84, 56], 4, 256, 256), roughness: .8 });
  const PN = 260, planks = new THREE.InstancedMesh(new THREE.BoxGeometry(4.4, .22, walk.getLength()/PN-.008), wood, PN);
  for (let i = 0; i < PN; i++) { const u = i / PN, p = walk.getPointAt(u), tg = walk.getTangentAt(u); q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(tg.x, 0, tg.z).normalize()); m4.compose(v.set(p.x, 1.4, p.z), q, s.set(1, 1, 1)); planks.setMatrixAt(i, m4); }
  planks.castShadow = planks.receiveShadow = true; scene.add(planks);
  const PP = 70, posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.14, .16, 3.4, 6), new THREE.MeshStandardMaterial({ color: 0x4a3324, roughness: .9 }), PP * 2);
  const railPts = [[], [], [], []];
  for (let i = 0; i < PP; i++) { const u = i / PP, p = walk.getPointAt(u), tg = walk.getTangentAt(u), sd = new THREE.Vector3(-tg.z, 0, tg.x).normalize(); [-1, 1].forEach((k, j) => { const x = p.x + sd.x * 2.1 * k, z = p.z + sd.z * 2.1 * k; m4.compose(v.set(x, 1.2, z), q.identity(), s.set(1, 1, 1)); posts.setMatrixAt(i * 2 + j, m4); railPts[j].push(new THREE.Vector3(x, 2.6, z)); railPts[j + 2] = railPts[j + 2] || []; railPts[j + 2].push(new THREE.Vector3(x, 2.0, z)); }); }
  scene.add(posts);
  railPts.forEach(pts => { const tm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 300, .07, 5), new THREE.MeshStandardMaterial({ color: 0x5a3e28, roughness: .7 })); scene.add(tm); });
  // reed clumps: thin curved blades with plumes, swaying
  const stem = new THREE.PlaneGeometry(.028, 1, 1, 6); stem.translate(0, .5, 0);
  { const p = stem.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, y * y * .12); } }
  const leaf = new THREE.PlaneGeometry(.1, 1, 1, 8); leaf.translate(0, .5, 0);
  { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * .92)); p.setZ(i, y * y * .55); } }
  const plumeBlade = new THREE.PlaneGeometry(.17, .62, 2, 5); plumeBlade.translate(0, .31, 0);
  { const p = plumeBlade.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * .9) * (.5 + y)); p.setZ(i, y * y * .45); } }
  const clumpParts = [];
  for (let b = 0; b < 8; b++) {
    const h = 2 + rnd() * 1.9, a = rnd() * 6.28, lean = .04 + rnd() * .18, x0 = (rnd() - .5) * .7, z0 = (rnd() - .5) * .7;
    clumpParts.push(part(stem, (x, y) => y < h * .3 ? 0x5e5a30 : y < h * .75 ? 0x9a8650 : 0xc4a870, { p: [x0, 0, z0], r: [lean, a, 0], s: [1, h, 1] }));
    for (let l = 0; l < 3; l++) { const ly = h * (.15 + l * .2), la = a + l * 2.1 + rnd(); clumpParts.push(part(leaf, (x, y) => y - ly < .35 ? 0x6e6a38 : 0xae9858, { p: [x0 + Math.sin(a) * lean * ly, ly, z0 + Math.cos(a) * lean * ly], r: [.35 + rnd() * .4, la, 0], s: [1, .8 + rnd() * .6, 1] })); }
    if (rnd() < .7) { const tx = x0 + Math.sin(a) * lean * h, tz = z0 + Math.cos(a) * lean * h; for (let k = 0; k < 4; k++) clumpParts.push(part(plumeBlade, (x, y) => y > h + .3 ? 0xf0dfb8 : 0xd8c193, { p: [tx, h - .05, tz], r: [.25 + lean, a + k * .8, 0] })); }
  }
  const clumpGeo = mergeGeometries(clumpParts);
  const CN = 172, clumps = new THREE.InstancedMesh(clumpGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), CN), cdata = [];
  for (let i = 0; i < CN; i++) {
    const j=i%7,w=Math.floor(i/7);
    const x=[-14,-20,-11,-7,12,16,21][j]+Math.sin(w*.83)*2.6+rnd()*2.3;
    const z=[42,27,10,0,39,52,24][j]+rnd()*9-4;
    cdata.push([x,z,.56+rnd()*.38,rnd()*6.28]);

  }
  scene.add(clumps);
  // black-headed gulls: body, head, black wingtips
  const gBody = mergeGeometries([part(new THREE.SphereGeometry(.22, 10, 8), 0xf4f1ea, { s: [1, .8, 2.2] }), part(new THREE.SphereGeometry(.13, 8, 6), 0x2a2622, { p: [0, .08, .48] }), part(new THREE.ConeGeometry(.03, .14, 5), 0xa8201a, { p: [0, .06, .62], r: [Math.PI / 2, 0, 0] })]);
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.16, 0, 0, .24, .55, .07, -.1, .55, .07, -.1, 0, 0, .24, .55, .07, .26, .55, .07, -.1, .55, .07, .26, 1.18, -.02, .2], 3));
  wing.setAttribute('color', new THREE.Float32BufferAttribute([.95, .94, .92, .95, .94, .92, .86, .86, .86, .86, .86, .86, .95, .94, .92, .8, .8, .8, .86, .86, .86, .8, .8, .8, .1, .1, .1], 3)); wing.computeVertexNormals();
  const GN = 18, gm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .6 });
  // Mirror the airfoil across the bird's body, preserving its leading edge.
  const mirror=wing.clone().scale(-1,1,1);
  mirror.setIndex([0,2,1,3,5,4,6,8,7]);mirror.computeVertexNormals();
  const bodies = new THREE.InstancedMesh(gBody, gm, GN), wingsL = new THREE.InstancedMesh(wing, gm, GN), wingsR = new THREE.InstancedMesh(mirror, gm, GN), gulls = [];
  for (let i = 0; i < GN; i++) gulls.push({ c: new THREE.Vector3(-30 + rnd() * 80, 7 + rnd() * 8, -50 + rnd() * 40), r: 14 + rnd() * 22, sp: .18 + rnd() * .15, ph: rnd() * 6.28, f: 5 + rnd() * 2 });
  for(let i=0;i<4;i++)gulls[i]={c:new THREE.Vector3(-4+i*2,7+i*1.6,22-i*4),r:12+i,sp:.22+i*.028,ph:1.22+i*.43,f:5.4+i*.4};
  scene.add(bodies, wingsL, wingsR);for (const mesh of [bodies,wingsL,wingsR]) mesh.frustumCulled=false;
  const e = new THREE.Euler(), off = new THREE.Vector3();
  return {
    scene, camera, bloom: [.21, .42, 1.05], exposure: .81, shift: .16,
    update(dt, t) {
      water.material.uniforms.time.value += dt * .5;
      const a = t * .025;
      camera.position.set(-.8+Math.sin(a)*2.4,5.5+.5*Math.sin(t*.086),62+4.2*Math.cos(t*.055));
      skiff.rotation.set(.028*Math.sin(t*1.2),-.25+.052*Math.sin(t*.28),.016*Math.sin(.86*t));
      skiff.position.y=.036*Math.sin(t*1.24);
      camera.lookAt(-8+Math.sin(a)*12,-31,-900);
      for (let i = 0; i < CN; i++) { const [x, z, k, ph] = cdata[i]; e.set(Math.sin(t * 1.2 + ph) * .05, ph, Math.cos(t * 1.05 + ph) * .05); q.setFromEuler(e); m4.compose(v.set(x, 0, z), q, s.set(k, k, k)); clumps.setMatrixAt(i, m4); }
      clumps.instanceMatrix.needsUpdate = true;
      gulls.forEach((g, i) => {
        const ang = t * g.sp + g.ph, pos = new THREE.Vector3(g.c.x + Math.cos(ang) * g.r, g.c.y + Math.sin(t * .7 + g.ph) * 1.5, g.c.z + Math.sin(ang) * g.r * .6);
        const dx=-Math.sin(ang)*g.r*g.sp,dz=.6*Math.cos(ang)*g.r*g.sp;
        const yaw=Math.atan2(dx,dz),pitch=-Math.atan2(1.05*Math.cos(t*.7+g.ph),Math.hypot(dx,dz));
        const bank=.22+.09*Math.cos(ang*2);
        const flap=Math.sin(t*g.f+g.ph)*(.09+.46*smooth(-.45,.6,Math.sin(t*1.4+g.ph)));
        q.setFromEuler(e.set(pitch,yaw,bank,'YXZ'));
        m4.compose(pos,q,s.set(1,1,1));bodies.setMatrixAt(i,m4);
        for(const side of [1,-1]){
          off.set(side*.16,.045,0).applyQuaternion(q).add(pos);
          const wq=q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),side*flap));
          m4.compose(off,wq,s);(side>0?wingsL:wingsR).setMatrixAt(i,m4);
        }
      });
      bodies.instanceMatrix.needsUpdate = wingsL.instanceMatrix.needsUpdate = wingsR.instanceMatrix.needsUpdate = true;
    }
  };
}

/* ================= shared detailed Yi house ================= */
const HM = {};
function houseMats() {
  if (HM.wall) return HM;
  HM.wall = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#a8845f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = `rgba(${rnd() < .5 ? '70,48,30' : '200,170,130'},${.08 + rnd() * .1})`; g.fillRect(0, y, w, 15); g.fillStyle = 'rgba(60,40,24,.25)'; g.fillRect(0, y + 14, w, 2); } for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '60,40,24' : '220,200,170'},${rnd() * .2})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 3, 1 + rnd() * 2); } }, [2, 1]), roughness: .95 });
  HM.wood = new THREE.MeshStandardMaterial({ map: woodTex([118, 76, 46], 6, 256, 256), roughness: .85 });
  HM.roof = new THREE.MeshStandardMaterial({ map: woodTex([88, 76, 64], 14, 256, 256), roughness: .9, side: THREE.DoubleSide });
  const zt = zigTex(); zt.wrapS = THREE.RepeatWrapping; zt.repeat.set(3, 1);
  HM.trim = new THREE.MeshStandardMaterial({ map: zt, roughness: .6, side: THREE.DoubleSide });
  HM.stone = new THREE.MeshStandardMaterial({ color: 0x8c8882, roughness: 1 });
  HM.dark = new THREE.MeshStandardMaterial({ color: 0x1a120e, roughness: .9 });
  HM.win = new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xffa040, emissiveIntensity: 0 });
  return HM;
}
function yiHouse(lit = 0) {
  const m = houseMats(), g = new THREE.Group();
  const add = (geo, mat, x, y, z, sh = true) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; g.add(o); return o; };
  add(new THREE.BoxGeometry(7, 3.2, 5), m.wall, 0, 1.6, 0);
  add(new THREE.BoxGeometry(7.3, 3.4, 5.3), m.stone, 0, -1.45, 0);
  for (let i = 0; i < 17; i++) add(new THREE.BoxGeometry(.14, .14, .7), m.wood, -3.6 + i * .45, 3.12, 2.75, false);
  [-3.3, 3.3].forEach(x => add(new THREE.CylinderGeometry(.11, .13, 3.1, 8), m.wood, x, 1.55, 2.95));
  add(new THREE.BoxGeometry(1.5, .14, .16), m.wood, 0, 2.18, 2.6, false);
  add(new THREE.BoxGeometry(7.02, 3.2, .12), m.wood, 0, 1.6, 2.52);
  add(new THREE.BoxGeometry(1.2, 2.1, .1), m.dark, 0, 1.05, 2.6);
  const wm = lit ? new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xffa040, emissiveIntensity: lit }) : m.dark;
  [-2.2, 2.2].forEach(x => add(new THREE.BoxGeometry(.9, .7, .1), wm, x, 2, 2.6, false));
  // Close the triangular ends under the roof and tie the rafters to the walls.
  const gable=new THREE.Shape();
  gable.moveTo(-2.55,0);gable.lineTo(0,1.9);gable.lineTo(2.55,0);gable.closePath();
  const ends=new THREE.ExtrudeGeometry(gable,{depth:7,bevelEnabled:false});
  ends.rotateY(Math.PI/2);
  add(ends,m.wall,-3.5,3.17,0);
  add(new THREE.BoxGeometry(7.06,.27,5.12),m.wood,0,3.20,0);
  const slope = Math.atan2(1.9, 3.3), L = Math.hypot(3.3, 1.9) + .3;
  [-1, 1].forEach(sg => { const geo = new THREE.PlaneGeometry(8.2, L); geo.rotateX(-Math.PI / 2); geo.rotateX(sg < 0 ? -slope : slope); geo.translate(0, 4.15, sg * 1.62); add(geo, m.roof, 0, 0, 0);
    for (let k = 0; k < 6; k++) { const d = -L / 2 + (k + .5) * L / 6, row = new THREE.BoxGeometry(8.3, .07, L / 6 + .1); row.translate(0, .06 + (k % 2) * .03, d); row.rotateX(sg < 0 ? -slope : slope); row.translate(0, 4.15, sg * 1.62); add(row, m.roof, 0, 0, 0, k % 2 === 0); }
    [-4.15, 4.15].forEach(bx => { const bb = new THREE.BoxGeometry(.12, .34, L + .1); bb.rotateX(sg < 0 ? -slope : slope); bb.translate(bx, 4.15, sg * 1.62); add(bb, m.trim, 0, 0, 0, false); }); });
  add(new THREE.BoxGeometry(8.5, .24, .34), m.dark, 0, 4.15 + Math.sin(slope) * L / 2 + .02, 0);
  [-2.2, 2.2].forEach(x => { for (let k = -1; k <= 1; k++) add(new THREE.BoxGeometry(.05, .74, .06), m.wood, x + k * .22, 2, 2.67, false); add(new THREE.BoxGeometry(.94, .05, .06), m.wood, x, 2, 2.67, false); add(new THREE.BoxGeometry(1.1, .1, .14), m.wood, x, 1.6, 2.68, false); });
  [-.66, .66].forEach(x => add(new THREE.BoxGeometry(.14, 2.25, .16), m.wood, x, 1.12, 2.66, false)); add(new THREE.BoxGeometry(1.5, .16, .16), m.wood, 0, 2.2, 2.66, false);
  const trimGeo = new THREE.PlaneGeometry(7.4, .42); add(trimGeo, m.trim, 0, 3.0, 2.62, false);
  // Stone threshold, timber shutters, turned porch columns and a drying stack.
  add(new THREE.BoxGeometry(2.1,.20,.56),m.stone,0,.10,2.86);
  add(new THREE.BoxGeometry(2.4,.16,.55),m.stone,0,.015,3.4);
  for(const k of [-1,1]){
    add(new THREE.BoxGeometry(.51,1.95,.06),m.wood,k*.29,1.14,2.67);
    for(const y of [.56,1.72])add(new THREE.BoxGeometry(.42,.085,.05),m.dark,k*.29,y,2.72);
    for(const y of [.18,2.65,2.91])add(new THREE.CylinderGeometry(.165,.17,.13,8),m.dark,k*3.3,y,2.95);
    for(const y of [1.59,2.39])add(new THREE.BoxGeometry(1.22,.09,.22),m.dark,k*2.2,y,2.69);
    add(new THREE.BoxGeometry(7.63,.11,.13),m.dark,0,3.13,k*3.31);
  }
  for(let j=0;j<3;j++)for(let i=0;i<5-j;i++){
    const lg=new THREE.CylinderGeometry(.105,.111,1.07,7);lg.rotateZ(Math.PI/2);
    add(lg,m.wood,-2.04,.14+.19*j,2.78+i*.218+j*.105);
  }
  const sg = new THREE.DodecahedronGeometry(.32);sg.scale(1.17,.54,.87);
  for (let i = 0; i < 8; i++) add(sg, m.stone, -3.4 + i * .95, 5.09 - (.9 + (i % 3) * .2) * Math.tan(slope) + .185, (i % 2 ? 1 : -1) * (.9 + (i % 3) * .2), false);
  const batches=new Map();
  for(const part of g.children){
    const m=part.material;
    if(!batches.has(m))batches.set(m,[]);
    part.updateMatrix();const geo=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
    geo.applyMatrix4(part.matrix);batches.get(m).push(geo);
  }
  g.clear();
  for(const [m,geos] of batches){
    const batch=new THREE.Mesh(mergeGeometries(geos),m);batch.castShadow=batch.receiveShadow=true;g.add(batch);
  }
  return g;
}
function sheepGeo() {
  const body = new THREE.SphereGeometry(.55, 10, 8); body.scale(1.35, .9, .9); body.translate(0, .75, 0);
  const head = new THREE.SphereGeometry(.22, 8, 6); head.scale(1.3, 1, 1); head.translate(.82, .95, 0);
  return { body, head };
}
function mountainRing(scene, inner, outer, height, col, seed, segs = 200) {
  const n = makeNoise(seed);
  const g = new THREE.RingGeometry(inner, outer, segs, 24); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), base = C(col), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z), t = smooth(inner, inner + (outer - inner) * .35, r);
    const h = (ridged(n, x * .0025, z * .0025, 5) * .8 + .2) * height * t; p.setY(i, h);
    tmp.copy(base).multiplyScalar(.75 + (h / height) * .4); c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
  }
  g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); scene.add(m); return m;
}
function skySetup(scene, elev, azim, { turbidity = 5, rayleigh = 1.6, mie = .004, g = .8 } = {}) {
  const sky = new Sky(); sky.scale.setScalar(10000); scene.add(sky);
  const su = sky.material.uniforms; su.turbidity.value = turbidity; su.rayleigh.value = rayleigh; su.mieCoefficient.value = mie; su.mieDirectionalG.value = g;
  const dir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(azim)); su.sunPosition.value.copy(dir);
  const env = new THREE.Scene(), s2 = new Sky(); s2.scale.setScalar(10000); Object.keys(su).forEach(k => s2.material.uniforms[k].value = su[k].value); env.add(s2);
  scene.environment = pmrem.fromScene(env).texture;
  return dir;
}

/* ================= CLIFF (v3): Atule'er sky ladder on a sheer stratified gorge wall ================= */
function buildCliff() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .2, 9000);
  const sunDir = skySetup(scene, 34, 112, { turbidity: 3.5, rayleigh: 1.1 });
  scene.fog = new THREE.FogExp2(0x8a9aab, .0025);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 400 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x6a5a44, .65));
  const nA = makeNoise(901), nB = makeNoise(902), nC = makeNoise(903), nD = makeNoise(904);
  const TIERS = 5, TH = 34, TOP = TIERS * TH, LEDGE = 4.5;
  // the gorge wall: z(x, y) of the rock face (camera looks toward +z)
  const faceZ = (x, y) => {
    const yc = Math.max(-2, Math.min(TOP, y));
    let z = 0;
    for (let k = 1; k < TIERS; k++) z += LEDGE * smooth(k * TH - .3, k * TH + 1.5, yc);
    z += (yc % TH) * .05;
    z += fbm(nA, x * .011, yc * .007, 3) * 9;
    z += fbm(nB, x * .07, yc * .05, 3) * 1.7;
    z += fbm(nD, x * .045, yc * .006, 3) * 3.2;
    z += Math.abs(Math.sin(yc * 1.9 + nC(x * .04, yc * .04) * 2)) * .32;
    z -= Math.min(40, Math.pow(Math.max(0, -x - 70) / 190, 3) * 70) + Math.pow(Math.max(0, x) / 420, 2) * 40;
    z -= 9 * Math.exp(-Math.pow(x - ladderX(yc), 2) / 98) * smooth(-4, 8, yc);
    return z;
  };
  // ---- rock textures (strata, cracks, speckle) ----
  const rockCanvas = (() => {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const img = g.createImageData(S, S), n1 = makeNoise(77), n2 = makeNoise(78);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const wy = y + n1(x / 140, y / 140) * 18;
      const band = Math.sin(wy * .09) * .5 + Math.sin(wy * .023 + 1) * .5;
      let v = .78 + band * .07 + fbm(n2, x / 60, y / 25, 3) * .16 + fbm(n1, x / 7, y / 5, 2) * .07 + (Math.random() - .5) * .06;
      if (Math.abs(Math.sin(wy * .045)) < .035) v *= .72;
      v = Math.max(.35, Math.min(1.05, v)); const o = (y * S + x) * 4;
      img.data[o] = v * 236; img.data[o + 1] = v * 228; img.data[o + 2] = v * 214; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(40,32,26,.28)';
    for (let i = 0; i < 26; i++) { let x = Math.random() * S, y = Math.random() * S; g.lineWidth = .8 + Math.random() * 2; g.beginPath(); g.moveTo(x, y); const L = 40 + Math.random() * 160; for (let k = 0; k < L; k += 6) { x += (Math.random() - .5) * 5; y += 6; g.lineTo(x, y); } g.stroke(); }
    return c;
  })();
  const rockMap = new THREE.CanvasTexture(rockCanvas); rockMap.colorSpace = THREE.SRGBColorSpace; rockMap.wrapS = rockMap.wrapT = THREE.RepeatWrapping; rockMap.anisotropy = 8;
  const rockBump = new THREE.CanvasTexture(rockCanvas); rockBump.wrapS = rockBump.wrapT = THREE.RepeatWrapping;
  // ---- wall mesh ----
  const W = 960, HGT = TOP + 4;
  const wg = new THREE.PlaneGeometry(W, HGT, 600, 360); wg.translate(-50, 0, 0); wg.rotateY(Math.PI); wg.translate(0, HGT / 2 - 2, 0);
  const wp = wg.attributes.position, wuv = wg.attributes.uv;
  for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), y = wp.getY(i); wp.setZ(i, faceZ(x, y)); wuv.setXY(i, x / 23, y / 18); }
  wg.computeVertexNormals();
  const wn = wg.attributes.normal, wc = new Float32Array(wp.count * 3), c = new THREE.Color(), ledgePts = [];
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i), y = wp.getY(i), z = wp.getZ(i), ny = wn.getY(i);
    const strata = Math.sin(y * .42 + nC(x * .02, y * .02) * 2.5);
    c.set(strata > .45 ? 0x9a7760 : strata > -.2 ? 0x77594a : 0xae9276);
    c.lerp(C(0x7c7f78), smooth(.2, .7, (nD(x * .03, y * .03) + 1) / 2) * .35);
    const streak = smooth(.25, .85, nA(x * .32, y * .01)) * smooth(-3, 6, faceZ(x, y + 3) - z + 4);
    const line=Math.abs(nA(.136*x+.004*y,.012*y)+.18*nC(x*.31,y*.09));
    const occluded=Math.max(0,z-.5*(faceZ(x-1.2,y)+faceZ(x+1.2,y)));
    c.multiplyScalar((1-streak*.32)*(.65+.35*smooth(0,.115,line))*Math.max(.61,1-occluded*.47));
    c.lerp(C(0x8a6a4e), smooth(.3, .8, nC(x * .018, y * .03)) * .35);
    const moss = smooth(.35, .75, fbm(nB, x * .05, y * .05, 3) + .1) * smooth(.15, .45, ny + .25);
    c.lerp(C(0x62703a), moss * .75);
    const veg = smooth(.42, .7, ny);
    if (veg > 0) { c.lerp(C(0x5e6a32).lerp(C(0x7d7a42), (nB(x * .2, y * .2) + 1) / 2), veg); if (ny > .59 && Math.abs(x-ladderX(y))>4 && rnd() < .39) ledgePts.push([x, y, z]); }
    if (y < 1.5) c.lerp(C(0x7a7466), .6);
    c.multiplyScalar(.9 + (nD(x * .15, y * .15) + 1) * .08);
    wc[i * 3] = c.r; wc[i * 3 + 1] = c.g; wc[i * 3 + 2] = c.b;
  }
  wg.setAttribute('color', new THREE.BufferAttribute(wc, 3));
  const wall = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ vertexColors: true, map: rockMap, bumpMap: rockBump, bumpScale: 1.2, roughness: .93 }));
  wall.castShadow = wall.receiveShadow = true; scene.add(wall);
  // ---- plateau with fields and village, rising to far peaks ----
  const pg = new THREE.PlaneGeometry(1, 1, 240, 160); const pp = pg.attributes.position;
  const plateauY = (x, v) => TOP + fbm(nB, x * .015, v * 3, 3) * 5 * smooth(0, .06, v) + v * v * 40 + ridged(nA, x * .006, v * 2.4, 4) * 160 * smooth(.45, 1, v);
  for (let i = 0; i < pp.count; i++) { const u = pp.getX(i) + .5, v = .5 - pp.getY(i), x = -460 + u * 1020, vv = Math.pow(v, 1.25); pp.setXYZ(i, x, plateauY(x, vv), faceZ(x, TOP) - .4 + vv * 520); }
  pg.computeVertexNormals();
  if (pg.attributes.normal.getY(0) < 0) { pg.index.array.reverse(); pg.computeVertexNormals(); }
  const pcol = new Float32Array(pp.count * 3);
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), d = z - faceZ(x, TOP), fx = Math.floor((x + 300) / 11 + nA(x * .02, z * .02) * 1.2), fz = Math.floor(d / 7);
    if (d < 75 && d > 3 && Math.abs(x) < 120) c.set([0xb8a85a, 0x7d8a3a, 0x9a9a4a, 0xc9b06a, 0x6a7a34][Math.abs(fx * 7 + fz * 3) % 5]);
    else c.set(0x5a6e34).lerp(C(0x3e5228), smooth(80, 200, d));
    if (y > TOP + 70) c.lerp(C(0x857d70), smooth(TOP + 70, TOP + 160, y));
    c.multiplyScalar(.88 + (nD(x * .1, z * .1) + 1) * .08);
    pcol[i * 3] = c.r; pcol[i * 3 + 1] = c.g; pcol[i * 3 + 2] = c.b;
  }
  pg.setAttribute('color', new THREE.BufferAttribute(pcol, 3));
  const plateau = new THREE.Mesh(pg, groundMat(260)); plateau.receiveShadow = true; scene.add(plateau);
  // ---- valley floor with talus, river and banks ----
  const vg = new THREE.PlaneGeometry(1, 1, 220, 120); const vp = vg.attributes.position;
  const riverZ = x => -46 + Math.sin(x * .02) * 6;
  const valleyY = (x, z) => { const dw = faceZ(x, 0) - z; let y = 4.5 * Math.exp(-dw / 10) + fbm(nC, x * .03, z * .03, 3) * 1.6; const dr = Math.abs(z - riverZ(x)); y -= 2.2 * (1 - smooth(4, 12, dr)); y += smooth(60, 200, -z) * 30 * (ridged(nB, x * .01, z * .01, 3)); y += smooth(260, 540, -z) * (50 + 110 * fbm(nA, x * .004, z * .004, 3) + 40); return y; };
  for (let i = 0; i < vp.count; i++) { const u = vp.getX(i) + .5, v = vp.getY(i) + .5, x = -460 + u * 1020, z = faceZ(x, 0) + .8 - Math.pow(1 - v, 1.4) * 560; vp.setXYZ(i, x, valleyY(x, z), z); }
  vg.computeVertexNormals();
  if (vg.attributes.normal.getY(0) < 0) { vg.index.array.reverse(); vg.computeVertexNormals(); }
  const vcol = new Float32Array(vp.count * 3);
  for (let i = 0; i < vp.count; i++) {
    const x = vp.getX(i), z = vp.getZ(i), dw = faceZ(x, 0) - z, dr = Math.abs(z - riverZ(x));
    c.set(0x6a7a3a).lerp(C(0x8a8a5a), (nA(x * .05, z * .05) + 1) / 2 * .6);
    c.lerp(C(0x8c867a), 1 - smooth(2, 16, dw));
    c.lerp(C(0x9a948a), 1 - smooth(5, 10, dr));
    c.lerp(C(0x3e5a2c), smooth(15, 60, vp.getY(i)) * .8); c.lerp(C(0x7a7468), smooth(120, 240, vp.getY(i)));
    vcol[i * 3] = c.r; vcol[i * 3 + 1] = c.g; vcol[i * 3 + 2] = c.b;
  }
  vg.setAttribute('color', new THREE.BufferAttribute(vcol, 3));
  const valley = new THREE.Mesh(vg, groundMat(200)); valley.receiveShadow = true; scene.add(valley);
  const rpts = []; for (let x = -280; x <= 580; x += 10) rpts.push(new THREE.Vector3(x, -1.05, riverZ(x)));
  const rg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rpts), 140, 5.5, 10); rg.scale(1,.06,1);rg.translate(0,-.98,0);
  const river = new THREE.Mesh(rg, new THREE.MeshPhysicalMaterial({ color: 0x5e8a84, roughness: .08, metalness: .1, clearcoat: 1 })); scene.add(river);
  // ---- vegetation: scrub on ledges, shrubs clinging to cracks, pines up top and down below ----
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), e = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0);
  const bush = mergeGeometries([part(new THREE.IcosahedronGeometry(.7, 1), 0x4a5e2a, { s: [1.3, .7, 1.1] }), part(new THREE.IcosahedronGeometry(.5, 1), 0x5f7034, { p: [.55, .15, .2] }), part(new THREE.IcosahedronGeometry(.45, 1), 0x3d4f24, { p: [-.45, .1, -.3] }), part(new THREE.IcosahedronGeometry(.35, 1), 0x6e7a3e, { p: [.1, .35, -.2] })]);
  let li=0;scatter(scene,bush,Math.min(1450,ledgePts.length),()=>{
    const [x,y,z]=ledgePts[(li++*7919)%ledgePts.length];return [x,y+.025,z,.55+rnd()*.83];
  },{shadow:false});

  const tuft = mergeGeometries(Array.from({ length: 9 }, () => part(new THREE.ConeGeometry(.035, .5 + rnd() * .4, 3), rnd() < .5 ? 0x7a8a3e : 0xa39a58, { p: [(rnd() - .5) * .35, .25, (rnd() - .5) * .35], r: [(rnd() - .5) * .7, 0, (rnd() - .5) * .7] })));
  scatter(scene,tuft,2450,()=>{
    const p=ledgePts[Math.floor(rnd()*ledgePts.length)];if(!p)return null;
    const x=p[0]+rnd()*.9-.45,y=p[1]+.12;return [x,y,faceZ(x,y)-.12,.6+rnd()*.7];
  },{shadow:false});
  scatter(scene, firGeo(3.8), 1450, () => { const x = -260 + rnd() * 520, vv = .08 + rnd() * .55, z = faceZ(x, TOP) + vv * 520, y = plateauY(x, vv); const d = z - faceZ(x, TOP); if (d < 80 && Math.abs(x) < 120) return null; if (x < -120 && d < 140) return null; return [x, y - .2, z, 1.6 + rnd() * 1.4]; });
  scatter(scene, firGeo(3.8), 800, () => { const x = -260 + rnd() * 520, z = -60 - rnd() * 190; if (x < -120) return null; return [x, valleyY(x, z) - .2, z, 1.6 + rnd() * 1.2]; });
  scatter(scene, pineGeo(), 220, () => { const x = -110 + rnd() * 310, z = riverZ(x) - (9 + rnd() * 30); return [x, valleyY(x, z) - .2, z, .9 + rnd() * .6]; });
  const bN = 380, boulders = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x8f877a, roughness: 1, map: rockMap }), bN);
  for (let i = 0; i < bN; i++) { const x = -150 + rnd() * 300, z = faceZ(x, 0) - 1 - rnd() * rnd() * 30, k = .3 + rnd() * rnd() * 2.4; e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e); m4.compose(v3.set(x, valleyY(x, z) - k * .25, z), q, s3.set(k * 1.25, k * .7, k)); boulders.setMatrixAt(i, m4); }
  boulders.castShadow = boulders.receiveShadow = true; scene.add(boulders);
  // village on the plateau rim
  for (let i = 0; i < 12; i++) { const hx = -70 + i * 12 + (rnd() - .5) * 6, vv = .02 + rnd() * .05, hz = faceZ(hx, TOP) + 10 + vv * 520, h = yiHouse(); h.scale.setScalar(.85); h.position.set(hx, plateauY(hx, Math.pow((hz - faceZ(hx, TOP)) / 520, 1)) - .3, hz); h.rotation.y = Math.PI + (rnd() - .5) * .5; scene.add(h); }
  // valley mist
  const mists = []; for (let i = 0; i < 12; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: .28, depthWrite: false, fog: true })); m.scale.set(140 + rnd() * 80, 26 + rnd() * 12, 1); m.position.set(-220 + rnd() * 440, 10 + rnd() * 30, -50 - rnd() * 120); scene.add(m); mists.push(m); }

  // ---- the steel sky ladder: switchback flights bolted to the rock ----
  function ladderX(y) { return Math.sin(y * .021) * 5; }
  const NF = 15, Y0 = 1.2, RISE = (TOP + .2 - Y0) / NF, flights = [];
  let x = ladderX(Y0) - 4, dir = 1;
  for (let k = 0; k < NF; k++) {
    const ya = Y0 + k * RISE, yb = ya + RISE, run = 6 + ((k * 37) % 5) * .7, xb = ladderX(yb) + dir * run / 2, xa = x;
    let zmin = Infinity; for (let j = 0; j <= 16; j++) { const tt = j / 16, xx = xa + (xb - xa) * tt, yy = ya + (yb - ya) * tt; for (let s = -1; s <= 2.2; s += .8) zmin = Math.min(zmin, faceZ(xx, yy + s), faceZ(xx + .9, yy + s), faceZ(xx - .9, yy + s)); }
    flights.push({ xa, ya, xb, yb, zf: zmin - 1.25, dir });
    x = xb; dir = -dir;
  }
  for(let i=1;i<flights.length;i++){
    const a=flights[i-1],b=flights[i];
    if(Math.abs(b.zf-a.zf)<1.28)b.zf=a.zf-1.28;
  }
  const rods = [], darkRods = [], treads = [], plates = [];
  const rod = (list, a, b, r) => list.push([a, b, r]);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const HW = .52;
  flights.forEach((f, k) => {
    const { xa, ya, xb, yb, zf } = f, len = Math.hypot(xb - xa, yb - ya), P = (t, dy, dz) => V(xa + (xb - xa) * t, ya + (yb - ya) * t + dy, zf + dz);
    [-HW, HW].forEach(dz => { rod(rods, P(0, -.12, dz), P(1, -.12, dz), .055); rod(rods, P(0, 1.02, dz), P(1, 1.02, dz), .032); rod(rods, P(0, .52, dz), P(1, .52, dz), .02); rod(rods, P(0, .28, dz), P(1, .28, dz), .016); rod(rods, P(0, .76, dz), P(1, .76, dz), .016); });
    const nb = Math.max(2, Math.round(len / .62)); for (let j = 0; j <= nb; j++) { const t = j / nb; [-HW, HW].forEach(dz => rod(rods, P(t, -.12, dz), P(t, 1.02, dz), .016)); }
    const nt = Math.round((yb - ya) / .24); for (let j = 1; j < nt; j++) { const t = j / nt, p = P(t, 0, 0); treads.push([p.x, p.y - .1, p.z, Math.sign(xb - xa)]); }
    const nbk = Math.max(2, Math.round(len / 2.4));
    for (let j = 0; j <= nbk; j++) { const t = (j + .5) / (nbk + 1), a = P(t, -.16, HW), fz = faceZ(a.x, a.y); rod(darkRods, a, V(a.x, a.y, fz + .25), .06); const o = P(t, -.16, -HW), yb2 = a.y - 1.5; rod(darkRods, o, V(a.x, yb2, faceZ(a.x, yb2) + .25), .045); rod(darkRods, o, a, .04); plates.push([a.x, a.y, fz], [a.x, yb2, faceZ(a.x, yb2)]); }
    // landing at the top of the flight
    if (k < NF - 1) {
      const g = flights[k + 1], z0 = Math.min(zf, g.zf) - HW - .05, z1 = Math.max(zf, g.zf) + HW + .05, cx = xb + f.dir * .55;
      f.land = { cx, y: yb, z0, z1 };
      const ex = xb + f.dir * 1.25, bx = xb - f.dir * .2;
      rod(rods, V(ex, yb + 1.02, z0), V(ex, yb + 1.02, z1), .032); rod(rods, V(ex, yb + .52, z0), V(ex, yb + .52, z1), .02);
      [z0, z1].forEach(zz => { rod(rods, V(ex, yb - .1, zz), V(ex, yb + 1.02, zz), .022); });
      rod(rods, V(bx, yb + 1.02, z0), V(ex, yb + 1.02, z0), .032); rod(rods, V(bx, yb + .52, z0), V(ex, yb + .52, z0), .02);
      rod(darkRods, V(cx, yb - .14, z1 - .1), V(cx, yb - .14, faceZ(cx, yb) + .25), .07); rod(darkRods, V(cx, yb - .14, z0 + .1), V(cx, yb - 1.8, faceZ(cx, yb - 1.8) + .25), .05);
    }
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0x889093, metalness: .54, roughness: .49 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x5c5f60, metalness: .6, roughness: .55 });
  const rodGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
  const buildRods = (list, mat) => {
    const im = new THREE.InstancedMesh(rodGeo, mat, list.length), Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
    list.forEach(([a, b, r], i) => { d.subVectors(b, a); const L = d.length(); q.setFromUnitVectors(Y, d.normalize()); m4.compose(v3.copy(a).lerp(b, .5), q, s3.set(r, L, r)); im.setMatrixAt(i, m4); });
    im.castShadow = true; im.receiveShadow = true; scene.add(im); return im;
  };
  buildRods(rods.filter(r=>r[2]!==.032),steel);
  buildRods(rods.filter(r=>r[2]===.032),new THREE.MeshStandardMaterial({color:0xb66a34,roughness:.5,metalness:.26}));
  buildRods(darkRods,dark);
  // treads: steel grating texture
  const grate = canvasTex(128, 32, (g, w, h) => { g.fillStyle = '#8a9196'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a3e42'; for (let x = 4; x < w; x += 8) g.fillRect(x, 4, 4, h - 8); g.fillStyle = '#c4cacd'; g.fillRect(0, 0, w, 3); });
  const treadMat = new THREE.MeshStandardMaterial({ map: grate, metalness: .7, roughness: .45 });
  const tm = new THREE.InstancedMesh(new THREE.BoxGeometry(.3, .045, HW * 2), treadMat, treads.length);
  treads.forEach(([x, y, z], i) => { m4.compose(v3.set(x, y, z), q.identity(), s3.set(1, 1, 1)); tm.setMatrixAt(i, m4); });
  tm.castShadow = tm.receiveShadow = true; scene.add(tm);
  const landMat = new THREE.MeshStandardMaterial({ map: grate.clone(), metalness: .7, roughness: .45 }); landMat.map.wrapS = landMat.map.wrapT = THREE.RepeatWrapping; landMat.map.repeat.set(4, 3); landMat.map.needsUpdate = true;
  flights.forEach(f => { if (!f.land) return; const L = f.land, w = 1.56, d = L.z1 - L.z0, b = new THREE.Mesh(new THREE.BoxGeometry(w, .07, d), landMat); b.position.set(L.cx, L.y - .1, (L.z0 + L.z1) / 2); b.castShadow = b.receiveShadow = true; scene.add(b); });
  {
    const f=flights.at(-1),end=faceZ(f.xb,TOP)+4,mid=(end+f.zf)/2;
    const deck=new THREE.Mesh(new THREE.BoxGeometry(1.48,.13,Math.abs(end-f.zf)+.9),landMat);
    deck.position.set(f.xb,f.yb-.15,mid);scene.add(deck);
    const ends=[];
    for(const side of [-1,1]){
      const x=f.xb+side*.7,z0=f.zf+(side===f.dir?-.4:.56);
      rod(ends,V(x,f.yb+.95,z0),V(x,f.yb+.95,end),.035);
      for(let z=z0;z<=end;z+=1.15)rod(ends,V(x,f.yb-.14,z),V(x,f.yb+.95,z),.024);
    }
    buildRods(ends,steel);
  }
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(.32, .32, .06), dark, plates.length);
  plates.forEach(([x, y, z], i) => { m4.compose(v3.set(x, y, z + .2), q.identity(), s3.set(1, 1, 1)); pm.setMatrixAt(i, m4); }); scene.add(pm);
  // the climb path for people and camera
  const path = [];
  flights.forEach((f, k) => {
    const n = Math.round(Math.hypot(f.xb - f.xa, f.yb - f.ya) / .6);
    for (let j = 0; j < n; j++) { const t = j / n; path.push(V(f.xa + (f.xb - f.xa) * t, f.ya + (f.yb - f.ya) * t + .02, f.zf)); }
    if (f.land) { const g = flights[k + 1]; path.push(V(f.xb + f.dir * .4, f.yb, f.zf), V(f.xb + f.dir * .4, f.yb, g.zf)); }
  });
  const last = flights[NF - 1]; path.push(V(last.xb, last.yb, last.zf), V(last.xb, TOP + .3, faceZ(last.xb, TOP) + 4));
  const curve = new THREE.CatmullRomCurve3(path, false, 'catmullrom', .1);
  curve.arcLengthDivisions=path.length*5;curve.updateArcLengths();
  const CN = 14, climbers = crowd(scene, CN, ['woman1', 'tourist1', 'man', 'tourist2', 'woman2', 'man'], 'climb', () => {});
  const focus = new THREE.Vector3(), look = new THREE.Vector3(), camGoal = new THREE.Vector3(), lookS = new THREE.Vector3();
  let snap = true;
  return {
    scene, camera, bloom: [.08, .4, .97], exposure: .8, shift: .155, ao: true, onEnter() { snap = true; },
    update(dt, t) {
      const u = .09 + (1 - Math.cos(t * .052)) / 2 * .87;
      curve.getPointAt(u, focus);
      const k = smooth(.5, 1, u), side = 22 + 14 * k + 5 * (1 - smooth(0, .12, u));
      camGoal.set(focus.x - side * 1.25, focus.y + 2 + 8 * smooth(.72, 1, u) + Math.sin(t * .05) * 1.5, focus.z - side * .62);
      look.set(focus.x + 6, focus.y + 1.5, focus.z + 1.5);
      const kw = smooth(.58, .97, u); mists.forEach((m,i)=>{m.userData.x0??=m.position.x;m.position.x=m.userData.x0+17*Math.sin(t*.029+i);m.material.opacity = .31 * (1 - smooth(.45, .62, u)); m.visible = m.material.opacity > .005; }); camGoal.lerp(V(-215, 238, -110), kw); look.lerp(V(10, 132, 26), kw);
      if (snap) { camera.position.copy(camGoal); lookS.copy(look); snap = false; }
      else { camera.position.lerp(camGoal, 1 - Math.exp(-dt * 1.5)); lookS.lerp(look, 1 - Math.exp(-dt * 2)); }
      camera.lookAt(lookS);
      sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 200);
      for(let i=0;i<CN;i++){
        const dir=i%2?1:-1, u0=i/CN*.9+.04;
        const uu=THREE.MathUtils.euclideanModulo(u0+t*.0022*dir,1);
        const p=curve.getPointAt(uu),a=curve.getPointAt(Math.max(0,uu-.0015)),b=curve.getPointAt(Math.min(1,uu+.0015));
        const yaw=Math.atan2((b.x-a.x)*dir,(b.z-a.z)*dir);
        const slope=(b.y-a.y)/Math.max(.001,a.distanceTo(b));
        const phase=(p.y-Y0)/(RISE/Math.round(RISE/.24))*Math.PI;
        const lane=.145;
        const sc=.92*smooth(0,.009,uu)*(1-smooth(.989,1,uu));
        climbers.set(i,p.x+Math.cos(yaw)*lane,p.y-.073+Math.abs(Math.sin(phase))*.032,p.z-Math.sin(yaw)*lane,yaw,Math.max(.001,sc),phase,Math.abs(slope));
      }
      climbers.commit();
    }
  };
}

/* ================= VILLAGE: highland Nuosu village at sunrise ================= */
function buildVillage() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .5, 12000);
  const sunDir = skySetup(scene, 7, 105, { turbidity: 7, rayleigh: 2.4, mie: .005, g: .85 });
  scene.fog = new THREE.FogExp2(0xd9b49a, .00165);
  const sun = new THREE.DirectionalLight(0xffcf9a, 3); sun.position.copy(sunDir).multiplyScalar(300); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 10, far: 800 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .3;
  scene.add(sun); scene.add(new THREE.HemisphereLight(0xffe2c4, 0x4a3a2c, .7));
  const n1 = makeNoise(811), n2 = makeNoise(912);
  const H=(x,z)=>{
    const r=Math.hypot(x,z),field=fbm(n1,x*.008,z*.008,4)*13+x*.047+z*.036;
    const skirt=smooth(12,86,r),rise=field*skirt;
    const step=rise/1.68,ledge=1.68*(Math.floor(step)+smooth(.34,.66,step-Math.floor(step)));
    return THREE.MathUtils.lerp(rise,ledge,.73*smooth(52,72,r)*(1-smooth(138,230,r)))+
      smooth(120,420,r)*120*(ridged(n2,x*.004,z*.004,4)*.8+.3);
  };
  const geo = buildHeightfield(1400, 1400, 380, 380, H, (c, x, y, z, ny) => {
    const n = (n2(x * .05, z * .05) + 1) / 2, r = Math.hypot(x, z);
    if(r<160){
      const band=Math.floor(y/1.68+.5),f=Math.abs(band+Math.floor((x+n*6)/36)*3)%5;
      c.set([0xbfb354,0x9cad4e,0xc9a353,0xa4b366,0x6a8a4b][f]);
      c.lerp(C(0x64713c),smooth(.22,.45,Math.abs(y/1.68-band))*.66);
      c.lerp(C(0x9caa55).lerp(C(0xb6a467),n),1-smooth(26,64,r));
      const dist=Math.abs(x+1.7*Math.sin(z*.12)+z*.27);
      const path=Math.min(dist-1.3,Math.abs(r-15)-1.1,r-5.8);
      c.lerp(C(0xc79866),1-smooth(-.42,.95,path+.42*n2(x*.45,z*.45)));
    }
    else c.copy(C(0x587234)).lerp(C(0x7a7a44), n);
    if (ny < .75) c.lerp(C(0x7a6450), .6);
    c.multiplyScalar(1.1 + n * .31);
  },v=>.19*v+.81*v*Math.pow(v/700,4));
  const terrain = new THREE.Mesh(geo, groundMat(200)); terrain.receiveShadow = true; scene.add(terrain);
  mountainRing(scene, 600, 2600, 520, 0x5a4a5a, 31);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  scatter(scene, firGeo(3.75), 2200, () => { const x = -650 + rnd() * 1300, z = -650 + rnd() * 1300, r = Math.hypot(x, z); return r < 150 || r > 640 ? null : [x, geo.groundY(x,z) - .3, z, 1.6 + rnd() * 1.2]; });
  const housePts = []; { let guard = 0; while (housePts.length < 14 && guard++ < 4000) { const a = rnd() * 6.283, r = 20 + rnd() * 26, x = Math.cos(a) * r, z = Math.sin(a) * r; if ((x * -Math.sin(-1.2) + z * Math.cos(-1.2)) > 2 || (z<-16 && Math.abs(x+.38*z)<16)) continue; if (housePts.some(([hx, hz]) => Math.hypot(hx - x, hz - z) < 13.5)) continue; housePts.push([x, z]); } }
  const nearHouse = (x, z, d) => housePts.some(([hx, hz]) => Math.hypot(hx - x, hz - z) < d);
  scatter(scene, leafTreeGeo(), 40, () => { const a = rnd() * 6.28, r = 24 + rnd() * 80, x = Math.cos(a) * r, z = Math.sin(a) * r; if (nearHouse(x,z,9)||(z<0&&z>-72&&Math.abs(x+z*.38)<24)) return null; return [x, geo.groundY(x,z) - .2, z, .9 + rnd() * .5]; });
  const hay = mergeGeometries([part(new THREE.CylinderGeometry(.9, 1.1, 1.6, 10), 0xc8a85a, { p: [0, .8, 0] }), part(new THREE.ConeGeometry(1.05, 1.3, 10), 0xb8984a, { p: [0, 2.2, 0] }), part(new THREE.CylinderGeometry(.06, .06, 3.2, 5), 0x5a3a22, { p: [0, 1.6, 0] })]);
  scatter(scene, hay, 26, () => { const a = rnd() * 6.28, r = 40 + rnd() * 70, x = Math.cos(a) * r, z = Math.sin(a) * r; if (nearHouse(x,z,7)||Math.abs(x+z*.28)<5) return null; return [x, geo.groundY(x,z) - .1, z, .9 + rnd() * .3]; });
  const fence = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, 1.1, .12), new THREE.MeshStandardMaterial({ color: 0x6a4a30, roughness: 1 }), 400), rail = new THREE.InstancedMesh(new THREE.BoxGeometry(2, .08, .06), new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 1 }), 800);
  { const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1); let fi = 0, ri = 0;
    for (let f = 0; f < 8; f++) { const a0 = rnd() * 6.28, r0 = 50 + f * 4.3; for (let k = 0; k < 40 && fi < 400; k++) { const a = a0 + k * .045, x = Math.cos(a) * r0, z = Math.sin(a) * r0, y = geo.groundY(x,z); if (nearHouse(x, z, 6.5)) continue; m4.compose(v.set(x, y + .55, z), q.identity(), s1); fence.setMatrixAt(fi++, m4); if (k && !nearHouse(Math.cos(a-.045)*r0,Math.sin(a-.045)*r0,6.5)) { const pa = a - .045, px = Math.cos(pa) * r0, pz = Math.sin(pa) * r0; const delta=new THREE.Vector3(x-px,y-geo.groundY(px,pz),z-pz);q.setFromUnitVectors(new THREE.Vector3(1,0,0),delta.clone().normalize()); [.4, .85].forEach(hh => { m4.compose(v.set((x + px) / 2, (y + geo.groundY(px,pz)) / 2 + hh, (z + pz) / 2), q, new THREE.Vector3(delta.length()/2, 1, 1)); rail.setMatrixAt(ri++, m4); }); } } }
    fence.count = fi; rail.count = ri; scene.add(fence, rail); }
  const smokes = [];
  for (let i = 0; i < housePts.length; i++) {
    const [x, z] = housePts[i], h = yiHouse(i % 3 === 0 ? .6 : 0);
    h.position.set(x, geo.groundY(x,z) - .12, z); h.rotation.y = Math.atan2(-x, -z) + (rnd() - .5) * .3; scene.add(h);
    if (i % 3 === 0 && z>-14) { const sm = firePoints(40, { height: 10, radius: .5, size: 1.9, speed: .08, kind: 2 }); sm.position.set(x, geo.groundY(x,z) + 5, z); scene.add(sm); smokes.push(sm); }
  }
  // Paths branch from the circular square to each threshold.
  const paths=[],pos=geo.attributes.position,colors=geo.attributes.color;
  for(const [x,z] of housePts){
    const r=Math.hypot(x,z);
    const edge=[x*15/r,z*15/r];
    const other=housePts.filter(([a,b])=>Math.hypot(a,b)<r-3&&Math.hypot(a-x,b-z)<r-13)
      .sort(([a,b],[c,d])=>Math.hypot(x-a,z-b)-Math.hypot(x-c,z-d))[0];
    const [ex,ez]=other?[other[0]-4.6*other[0]/Math.hypot(...other),other[1]-4.6*other[1]/Math.hypot(...other)]:edge;
    for(let j=0;j<=28;j++){
      const u=j/28,k=Math.sin(u*Math.PI)*1.6,px=x+(ex-x)*u+k*z/r,pz=z+(ez-z)*u-k*x/r;
      paths.push([px,pz]);
    }
  }
  const earth=C(0xcba06f),tmp=C(0);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),r=Math.hypot(x,z);
    if(r>54||r<12)continue;
    let d2=20;for(const [a,b] of paths)d2=Math.min(d2,(x-a)**2+(z-b)**2);
    const d=Math.sqrt(d2);
    if(d>2.3)continue;
    tmp.fromBufferAttribute(colors,i).lerp(earth,(1-smooth(.25,1.84,d+.25*n2(x,z)))*.94);
    colors.setXYZ(i,tmp.r,tmp.g,tmp.b);
  }
  const meadow=[];
  for(let j=0;j<6;j++){
    const x=rnd()*.68-.34,z=rnd()*.68-.34,h=.22+.3*rnd();
    meadow.push(part(new THREE.ConeGeometry(.05,h,3),j%2?0x85933b:0xb5a842,{p:[x,h*.45,z],r:[z,0,x]}));
    if(j<2)meadow.push(part(new THREE.IcosahedronGeometry(.048,0),j?0xffdf85:0xfff1e0,{p:[x+x*-.18,h*.88,z+z*.18]}));
  }
  scatter(scene,mergeGeometries(meadow),1250,()=>{
    const x=rnd()*96-48,z=rnd()*80-45,r=Math.hypot(x,z);
    if(r<17||nearHouse(x,z,5.6)||Math.abs(x+1.7*Math.sin(z*.12)+z*.27)<2.5||n1(x*.19,z*.19)<-.15||
      paths.some(([a,b])=>(x-a)**2+(z-b)**2<2.4))return null;
    return [x,geo.groundY(x,z)-.03,z,.65+rnd()*.85];
  },{shadow:false});
  // sheep
  const sg = sheepGeo(), SN = 40, sb = new THREE.InstancedMesh(sg.body, new THREE.MeshStandardMaterial({ color: 0xeee6d6, roughness: 1 }), SN), sh = new THREE.InstancedMesh(sg.head, new THREE.MeshStandardMaterial({ color: 0x2a2420 }), SN), sheep = [];
  for (let i = 0; i < SN; i++) sheep.push({ x:i<12?13+(i%4)*2.7+Math.sin(i*2)*.53:70+rnd()*40,z:i<12?-10+Math.floor(i/4)*2.85+.63*Math.sin(i*1.41):-20+rnd()*40,a:i<12?.45+i*.026:rnd()*6.28, ph: rnd() * 6 });
  const legs=new THREE.InstancedMesh(new THREE.CylinderGeometry(.06,.043,1,6),sh.material,SN*4);
  const ears=new THREE.InstancedMesh(new THREE.SphereGeometry(.09,7,5),sh.material,SN*2);
  const legQ=new THREE.Quaternion(),legP=new THREE.Vector3(),legD=new THREE.Vector3(),legS=new THREE.Vector3();
  sb.castShadow = true; scene.add(sb, sh,legs,ears);
  for(const o of sheep){o.cx=o.x;o.cz=o.z}
  for(const m of [sb,sh,legs,ears])m.frustumCulled=false;
  // villagers in Nuosu dress, with charva capes
  crowd(scene, 22, ['woman1', 'manCape', 'woman2', 'man', 'woman3'], 'stand', (i, set) => { const j=Math.floor(i/2),a=j*2.399,r=4+(j%4)*2.68,b=i%2?1:-1;
    const x=Math.cos(a)*r-b*Math.sin(a)*.82,z=Math.sin(a)*r+b*Math.cos(a)*.82;
    set(i,x,H(x,z),z,Math.atan2(b*Math.sin(a),-b*Math.cos(a)),1.06); });
  return {
    scene, camera, bloom: [.12, .4, .96], exposure: .63, shift: .14, ao: true,
    update(dt, t) {
      smokes.forEach(sm => sm.material.uniforms.time.value = t);
      sheep.forEach((o,i)=>{
        const a=o.a+t*.075;
        o.x=o.cx+2.6*Math.sin(a);o.z=o.cz-2.6*Math.cos(a);
        const y=H(o.x,o.z),ca=Math.cos(a),sa=Math.sin(a);
        q.setFromAxisAngle(_Y,-a);m4.compose(v.set(o.x,y,o.z),q,s.set(1,1,1));sb.setMatrixAt(i,m4);
        const graze=.14*(1+Math.sin(t*.9+o.ph));
        v.set(o.x+ca*.8,y+.95-graze,o.z+sa*.8);
        legQ.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-graze*1.9));
        legP.set(-.82,-.95,0).applyQuaternion(legQ).add(v);sh.setMatrixAt(i,m4.compose(legP,legQ,s));
        for(let j=0;j<2;j++){
          legP.set(-.04,.11,(2*j-1)*.205).applyQuaternion(legQ).add(v);
          ears.setMatrixAt(i*2+j,m4.compose(legP,legQ,legS.set(1,.55,1.7)));
        }
        for(let j=0;j<4;j++){
          const along=(j<2?-.38:.38),across=(j%2?-.22:.22),phase=t*3+o.ph+((j===0||j===3)?Math.PI:0);
          const x=o.x+ca*along-sa*across,z=o.z+sa*along+ca*across;
          const fx=x+ca*.09*Math.cos(phase),fz=z+sa*.09*Math.cos(phase);
          legP.set(fx,H(fx,fz)+.045*Math.max(0,Math.sin(phase)),fz);
          legD.set(x,y+.59,z).sub(legP);const length=legD.length();
          legP.addScaledVector(legD,.5);legQ.setFromUnitVectors(_Y,legD.normalize());
          legs.setMatrixAt(i*4+j,m4.compose(legP,legQ,legS.set(1,length,1)));
        }
      });
      legs.instanceMatrix.needsUpdate=ears.instanceMatrix.needsUpdate=true;
      sb.instanceMatrix.needsUpdate = sh.instanceMatrix.needsUpdate = true;
      const a = -1.2 + Math.sin(t * .03) * .22;
      const range=40+7*Math.cos(t*.07);
      camera.position.set(Math.cos(a)*range,11+3.35*Math.cos(t*.07),Math.sin(a)*range);
      camera.lookAt(0, H(0, 0) + 3, 0);
    }
  };
}

/* ================= WORKSHOP: lacquer and Yi script ================= */
function woven(palette=['#1e1619','#b42619','#efba45','#f3deaa']){
  return canvasTex(512,256,(g,w,h)=>{
    const diamond=(x,y,r,col)=>{
      g.fillStyle=palette[col];g.beginPath();g.moveTo(x-r,y);g.lineTo(x,y-r);g.lineTo(x+r,y);g.lineTo(x,y+r);g.fill();
    };
    g.fillStyle=palette[0];g.fillRect(0,0,w,h);
    for(const y of [10,55,196,241]){
      g.fillStyle=palette[1];g.fillRect(0,y-4,w,12);
      g.fillStyle=palette[2];g.fillRect(0,y,w,3);
    }
    for(let j=0;j<=16;j++){
      for(const y of [34,221]){diamond(32*j,y,15,2);diamond(32*j,y,10,0);diamond(32*j,y,5,1)}
      if(j%4===0){for(let k=0;k<7;k++)diamond(j*32,128,62-9*k,[1,0,2,1,0,3,1][k])}
      if(j%4===2)for(const y of [86,170]){diamond(j*32,y,19,1);diamond(j*32,y,10,2)}
    }
    g.fillStyle='rgba(0,0,0,.19)';
    for(let x=0;x<w;x+=3)g.fillRect(x,0,1,h);
    for(let y=0;y<h;y+=3)g.fillRect(0,y,w,1);
  });
}
function lattice(win,w,h){
  const p=[];
  for(let j=0;j<7;j++)p.push(block(.035,.04+h,.05,0x553526,w*(j/6-.5),0,.04));
  for(let j=0;j<5;j++)p.push(block(w+.06,.04,.055,0x553526,0,h*(j/4-.5),.04));
  win.add(enamel(p));
}
function buildWorkshop() {
  const scene = new THREE.Scene(); scene.background = C(0x1a120c);
  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, .05, 200);
  scene.add(new THREE.HemisphereLight(0xffe8cc, 0x3a2418, .9));
  const amb = new THREE.AmbientLight(0xffd8b0, .25); scene.add(amb);
  const wallMat = new THREE.MeshStandardMaterial({ map: woodTex([120, 80, 50], 8), roughness: .85 }); wallMat.map.wrapS = THREE.RepeatWrapping; wallMat.map.repeat.set(2, 1);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), new THREE.MeshStandardMaterial({ map: woodTex([86, 58, 38], 10), roughness: .9 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wall = (w, h, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); m.position.set(x, h / 2, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); };
  wall(20, 5, 0, -6, 0); wall(16, 5, -8, 2, Math.PI / 2); wall(16, 5, 8, 2, -Math.PI / 2);
  // window and sunbeam
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.8), new THREE.MeshBasicMaterial({ color: 0xfff1d0 })); win.position.set(7.98, 2.8, -2); win.rotation.y = -Math.PI / 2; scene.add(win);
  const sun = new THREE.SpotLight(0xffe2b0, 260, 40, .5, .5, 1.2); sun.position.set(14, 7, -2); sun.target.position.set(0, .8, -.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0008; scene.add(sun, sun.target);
  lattice(win,2.6,1.8);
  scene.environment=SC.map?.scene.environment||null;scene.environmentIntensity=.19;
  const fill=new THREE.DirectionalLight(0xffe0bc,.63);fill.position.set(-4,3,6);scene.add(fill);
  const dust = firePoints(200, { height: 4, radius: 3, size: .03, speed: .03, kind: 1 }); dust.position.set(2, 0, -1); scene.add(dust);
  // workbench
  const benchMat = new THREE.MeshStandardMaterial({ map: woodTex([130, 86, 52], 4, 256, 256), roughness: .7 });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(5, .14, 2), benchMat); bench.position.set(0, .9, -.5); bench.castShadow = bench.receiveShadow = true; scene.add(bench);
  [[-2.3, -1.3], [2.3, -1.3], [-2.3, .3], [2.3, .3]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(.14, .9, .14), benchMat); l.position.set(x, .45, z); l.castShadow = true; scene.add(l); });
  const lt = lacquerTex(), lac = new THREE.MeshPhysicalMaterial({ map: lt, roughness: .22, clearcoat: 1, clearcoatRoughness: .08 });
  const plain = new THREE.MeshPhysicalMaterial({ color: 0x120706, roughness: .2, clearcoat: 1 });
  const prof = pts => pts.map(([a, b]) => new THREE.Vector2(a, b));
  const BOWL = prof([[0, 0], [.18, 0], [.2, .06], [.14, .1], [.16, .14], [.36, .22], [.48, .36], [.5, .4], [.46, .4]]);
  const CUP = prof([[0, 0], [.16, 0], [.16, .04], [.05, .08], [.05, .32], [.16, .38], [.2, .52], [.18, .52]]);
  const JAR = prof([[0, 0], [.22, 0], [.3, .1], [.32, .3], [.24, .48], [.12, .56], [.13, .64], [.1, .64]]);
  // hero bowl on a turntable (half painted: black base, patterns being added)
  const runner=new THREE.Mesh(new THREE.PlaneGeometry(1.56,1.95),new THREE.MeshStandardMaterial({map:woven(),roughness:.94}));
  runner.rotation.x=-Math.PI/2;runner.position.set(.6,.972,-.5);runner.receiveShadow=true;scene.add(runner);
  const toolKit=[];
  for(let i=0;i<7;i++){
    const x=-.48+.14*Math.cos(i*2.4),z=-.89+.14*Math.sin(i*2.4),y=1.65+.18*Math.sin(i*1.3);
    toolKit.push(limb([-.48,1,z],[x,y,z],.014,.017,0xc79049),
      limb([x,y,z],[x,y+.075,z],.02,.019,0xbba985),limb([x,y+.075,z],[x,y+.19,z],.025,.003,0x37211a));
  }
  toolKit.push(part(new THREE.CylinderGeometry(.17,.14,.37,24,1,true),0x52291b,{p:[-.48,1.16,-.89]}));
  for(const y of [1.04,1.29,1.33])toolKit.push(part(new THREE.TorusGeometry(y>1.1?.17:.15,.009,5,24),0xe8bb66,{p:[-.48,y,-.89],r:[Math.PI/2,0,0]}));
  scene.add(enamel(toolKit,{side:THREE.DoubleSide}));
  const turn = new THREE.Mesh(new THREE.CylinderGeometry(.57, .57, .06, 48), benchMat); turn.position.set(.6, 1.0, -.4); scene.add(turn);
  const inlay=new THREE.Mesh(new THREE.TorusGeometry(.523,.008,6,64),new THREE.MeshStandardMaterial({color:0xd7a04e,metalness:.6,roughness:.3}));
  inlay.rotation.x=Math.PI/2;inlay.position.set(.6,1.032,-.4);scene.add(inlay);
  const pc = document.createElement('canvas'); pc.width = 1024; pc.height = 256; const pg2 = pc.getContext('2d');
  const paintTex = new THREE.CanvasTexture(pc); paintTex.colorSpace = THREE.SRGBColorSpace; paintTex.anisotropy = 8;
  const paint = p => { const g = pg2, X = p * 1024; g.fillStyle = '#0e0504'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#a8201a'; g.fillRect(0, 26, 1024, 16);
    g.save(); g.beginPath(); g.rect(0, 0, X, 256); g.clip();
    g.strokeStyle = '#e3a72f'; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= 64; i++) g.lineTo(i * 16, i % 2 ? 58 : 86); g.stroke();
    g.fillStyle = '#e3a72f'; for (let i = 0; i < 32; i++) { g.beginPath(); g.arc(16 + i * 32, 104, 6, 0, 7); g.fill(); }
    g.fillStyle = '#a8201a'; for (let i = 0; i < 64; i++) { g.beginPath(); g.moveTo(i * 16, 128); g.lineTo(i * 16 + 8, 114); g.lineTo(i * 16 + 16, 128); g.fill(); }
    for(const y of [22,46,92,136,171,204,219]){
      g.fillStyle=y===171?'#b72812':'#f8bc4d';g.fillRect(0,y,1024,y===171?7:2);
    }
    for(let i=0;i<32;i++){
      const x=i*32+16;
      g.fillStyle='#c9311d';g.beginPath();g.moveTo(x-8,64);g.lineTo(x+8,64);g.lineTo(x,78);g.fill();
      g.fillStyle='#e7ad42';g.beginPath();g.arc(x,154,7,0,7);g.fill();
      g.fillStyle='#8e190e';g.beginPath();g.arc(x,154,3,0,7);g.fill();
    }
    g.restore(); paintTex.needsUpdate = true; };
  paint(0);
  let lastStroke=-1;
  const brush = new THREE.Group();
  brush.add(new THREE.Mesh(new THREE.CylinderGeometry(.012, .018, .42, 8), new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: .6 })));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.02, .07, 8), new THREE.MeshStandardMaterial({ color: 0xc8302a, roughness: .4 })); tip.position.y = -.24; tip.rotation.x = Math.PI; brush.add(tip);
  brush.visible = false;
  const hero = vessel(BOWL, 96, new THREE.MeshPhysicalMaterial({ map: paintTex, roughness: .2, clearcoat: 1, clearcoatRoughness: .06 })); hero.scale.setScalar(1.5); hero.position.set(.6, 1.03, -.4); hero.castShadow = true; scene.add(hero);
  // paint pots and brushes
  [[-1.2, .2, 0xa8201a], [-.8, .35, 0xe3a72f], [-1.45, -.2, 0x120706]].forEach(([x, z, c]) => { const pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.1, 0], [.15, .04], [.17, .12], [.15, .19], [.165, .22], [.155, .23], [.14, .2]].map(([a, b]) => new THREE.Vector2(a, b)), 28), new THREE.MeshStandardMaterial({ color: 0x6e4c34, roughness: .85, map: detailTex, side: THREE.DoubleSide })); pot.position.set(x, .97, z); pot.castShadow = true; scene.add(pot); const paint = new THREE.Mesh(new THREE.CircleGeometry(.142, 24), new THREE.MeshPhysicalMaterial({ color: c, roughness: .08, clearcoat: 1 })); paint.rotation.x = -Math.PI / 2; paint.position.set(x, 1.15, z); const st = new THREE.Mesh(new THREE.CylinderGeometry(.01, .013, .36, 6), new THREE.MeshStandardMaterial({ color: 0x6a4a2a })); st.position.set(x + .06, 1.24, z); st.rotation.z = -.5; scene.add(st); scene.add(paint); });
  // pieces on the bench
  [[2.15, -.55, CUP, 1.1], [1.85, -1.15, JAR, 1.1], [-1.9, -1.1, BOWL, .9], [1.9, .15, BOWL, .7]].forEach(([x, z, p, k]) => { const m = vessel(p, 48, lac); m.position.set(x, .97, z); m.scale.setScalar(k); m.castShadow = true; scene.add(m); });
  // shelves full of finished lacquerware
  const shelfMat = new THREE.MeshStandardMaterial({ map: woodTex([100, 66, 40], 3, 256, 256), roughness: .8 });
  for (let r = 0; r < 3; r++) { const sh = new THREE.Mesh(new THREE.BoxGeometry(6.2, .14, .74), shelfMat); sh.position.set(6.4, 1.4 + r * 1.1, -5.6); sh.castShadow = true; scene.add(sh); const lip = new THREE.Mesh(new THREE.BoxGeometry(6.2, .1, .05), shelfMat); lip.position.set(6.4, 1.5 + r * 1.1, -5.22); scene.add(lip);
    let x = 3.6; while (x < 9.0) { const p = [BOWL, CUP, JAR, BOWL][Math.floor(rnd() * 4)], k = .62 + rnd() * .4, m = vessel(p, 40, rnd() < .8 ? lac : plain); m.scale.setScalar(k); m.position.set(x + .45 * k, 1.47 + r * 1.1, -5.5 + (rnd() - .5) * .14); m.rotation.y = rnd() * 6; m.castShadow = true; scene.add(m); x += .95 * k + .08 + rnd() * .15; } }
  [3.35, 6.4, 9.45].forEach(x => { const u = new THREE.Mesh(new THREE.BoxGeometry(.14, 3.6, .74), shelfMat); u.position.set(x, 2.35, -5.6); u.castShadow = true; scene.add(u); });
  // big lacquer plate hanging
  const plate = new THREE.Mesh(new THREE.CircleGeometry(.9, 64), new THREE.MeshPhysicalMaterial({ map: canvasTex(512, 512, (g) => { g.fillStyle = '#120807'; g.fillRect(0, 0, 512, 512); g.strokeStyle = '#a8201a'; g.lineWidth = 34; g.beginPath(); g.arc(256, 256, 220, 0, 7); g.stroke(); g.fillStyle = '#e3a72f'; for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283; g.beginPath(); g.moveTo(256 + Math.cos(a - .08) * 190, 256 + Math.sin(a - .08) * 190); g.lineTo(256 + Math.cos(a) * 150, 256 + Math.sin(a) * 150); g.lineTo(256 + Math.cos(a + .08) * 190, 256 + Math.sin(a + .08) * 190); g.fill(); } g.fillStyle = '#a8201a'; g.beginPath(); g.arc(256, 256, 80, 0, 7); g.fill(); g.fillStyle = '#e3a72f'; g.beginPath(); g.arc(256, 256, 32, 0, 7); g.fill(); }), roughness: .25, clearcoat: 1 }));
  plate.position.set(.4, 2.45, -5.95); scene.add(plate);
  // Yi script scroll
  const drawScroll = (g, w, h) => { g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,80,40,.15)'; for (let i = 0; i < 300; i++) g.fillRect(rnd() * w, rnd() * h, 3, 3); g.fillStyle = '#1a0f0a'; g.textAlign = 'center'; g.font = '64px "Noto Sans Yi", sans-serif'; const ch = 'ꆈꌠꁱꂷꆃꎭꀕꁧꂿꃅꄚꅉ'; for (let c = 0; c < 3; c++) for (let r = 0; r < 4; r++) g.fillText(ch[c * 4 + r], w - 70 - c * 90, 110 + r * 100); g.fillStyle = '#a8201a'; g.fillRect(30, h - 90, 60, 60); };
  const scrollTex = canvasTex(320, 520, drawScroll);
  const scroll = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.95), new THREE.MeshStandardMaterial({ map: scrollTex, roughness: .9 })); scroll.position.set(2.45, 1.75, -5.94); scene.add(scroll);
  document.fonts.load('64px "Noto Sans Yi"', 'ꆈꌠ').then(() => { scrollTex.image.getContext('2d') && drawScroll(scrollTex.image.getContext('2d'), 320, 520); scrollTex.needsUpdate = true; }).catch(() => {});
  [-1, 1].forEach(k => { const rod = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.4, 8), new THREE.MeshStandardMaterial({ color: 0x3a2010 })); rod.rotation.z = Math.PI / 2; rod.position.set(2.45, 1.75 + k * 1, -5.9); scene.add(rod); });
  const tap = new THREE.Mesh(new THREE.PlaneGeometry(8, .5), new THREE.MeshStandardMaterial({ map: zigTex(), roughness: .8 })); tap.material.map.wrapS = THREE.RepeatWrapping; tap.material.map.repeat.set(4, 1); tap.position.set(-.5, .78, -5.95); scene.add(tap);
  return {
    scene, camera, bloom: [.2, .4, .92], exposure: 1.18, shift: .14, ao: true,
    update(dt, t) {
      dust.material.uniforms.time.value = t;
      hero.rotation.y=turn.rotation.y=-t*.35;
      const stroke=Math.min(240,Math.floor(75+t*.35/(2*Math.PI)*240));
      if(stroke!==lastStroke){paint(stroke/240);lastStroke=stroke}
      const a = -.19 + Math.sin(t * .083) * .37;
      camera.position.set(.6 + Math.sin(a) * 3.6, 2.17 + Math.sin(t * .13) * .26, 3.29 + Math.cos(t*.14) * .37);
      camera.lookAt(.66,1.40,-.55);
    }
  };
}

/* ================= COOP: village market day ================= */
function buildCoop() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .3, 12000);
  const sunDir = skySetup(scene, 40, 150, { turbidity: 3, rayleigh: 1 });
  scene.fog = new THREE.FogExp2(0xcad6de, .0011);
  const sun = new THREE.DirectionalLight(0xfff4e0, 3); sun.position.copy(sunDir).multiplyScalar(200); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 500 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .3;
  scene.add(sun); scene.add(new THREE.HemisphereLight(0xdfeaff, 0x6a5a44, .8));
  const n1 = makeNoise(1301);
  const H = (x, z) => { const r = Math.hypot(x, z); return smooth(40, 400, r) * 90 * (ridged(n1, x * .006, z * .006, 4) * .8 + .3) + fbm(n1, x * .05, z * .05, 2) * .4 * smooth(16, 30, r); };
  const geo = buildHeightfield(1200, 1200, 240, 240, H, (c, x, y, z, ny) => { const r = Math.hypot(x, z), n = (n1(x * .07, z * .07) + 1) / 2; if (r < 24) c.copy(C(0xa48a68)).lerp(C(0x8a7458), n); else c.copy(C(0x5f7a34)).lerp(C(0x8a8a46), n); if (ny < .75) c.lerp(C(0x7a6650), .5); });
  const ground = new THREE.Mesh(geo, groundMat(220)); ground.receiveShadow = true; scene.add(ground);
  mountainRing(scene, 500, 2400, 480, 0x6a6a7a, 61);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + .2, r = 34 + (i % 2) * 6, h = yiHouse(); h.position.set(Math.cos(a) * r, H(Math.cos(a) * r, Math.sin(a) * r) - .3, Math.sin(a) * r); h.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); scene.add(h); }
  // central tree
  const bigTree = new THREE.Mesh(leafTreeGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 })); bigTree.scale.setScalar(1.68);bigTree.position.set(-22,geo.groundY(-22,4)-.08,4); bigTree.castShadow = true; scene.add(bigTree);
  const plinth=enamel([part(new THREE.CylinderGeometry(1.3,1.52,.36,12),0x726050,{p:[0,.18,0]}),
    part(new THREE.CylinderGeometry(1.34,1.35,.12,12),0x9b7a5d,{p:[0,.4,0]}),
    part(new THREE.CylinderGeometry(.26,.38,1.9,8),0x673424,{p:[0,1.4,0]})]);
  scene.add(plinth);
  const crest=new THREE.Mesh(new THREE.CylinderGeometry(.32,.34,.41,16),new THREE.MeshStandardMaterial({map:zigTex()}));
  crest.position.y=1.91;scene.add(crest);
  scatter(scene, leafTreeGeo(), 30, () => { const a = rnd() * 6.28, r = 46 + rnd() * 60, x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, geo.groundY(x,z) - .2, z, 1 + rnd() * .6]; });
  scatter(scene, firGeo(3.8), 1450, () => { const x = -560 + rnd() * 1120, z = -560 + rnd() * 1120, r = Math.hypot(x, z); return r < 110 || r > 560 ? null : [x, geo.groundY(x,z) - .3, z, 1.6 + rnd()]; });
  // market stalls
  const cloth = new THREE.MeshStandardMaterial({ color: 0xa8201a, roughness: .9 });
  const zt = zigTex(); zt.wrapS = THREE.RepeatWrapping; zt.repeat.set(2, 1);
  const canopyM = new THREE.MeshStandardMaterial({ map: zt, roughness: .8, side: THREE.DoubleSide });
  const lac = new THREE.MeshPhysicalMaterial({ map: lacquerTex(), roughness: .25, clearcoat: 1 });
  const BOWL = [[0, 0], [.18, 0], [.2, .06], [.14, .1], [.16, .14], [.36, .22], [.48, .36], [.5, .4], [.46, .4]].map(([a, b]) => new THREE.Vector2(a, b));
  const fabrics=[woven(),woven(['#101b31','#118992','#f29736','#e8cfaf']),woven(['#2d1224','#b02656','#ffb435','#f9edd8'])];
  const dye=[0xbc272b,0xe49d24,0x166e89,0xb62460,0xffd99c,0x333352];
  const A0=.62,RA=A0+Math.PI,STALL=[-1.37,-.89,-.44,.14,.63,1.14].map(a=>a+RA);
  for (let i = 0; i < 6; i++) {
    const a = STALL[i], r = 15, x = Math.cos(a) * r, z = Math.sin(a) * r, g = new THREE.Group();
    const woodM = new THREE.MeshStandardMaterial({ map: woodTex([110, 74, 46], 6, 256, 128), roughness: .8 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.6, .1, 1.6), woodM); top.position.y = .88; top.castShadow = top.receiveShadow = true; g.add(top);
    [[-1.7, -.72], [1.7, -.72], [-1.7, .72], [1.7, .72]].forEach(([px, pz]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(.1, .84, .1), woodM); l.position.set(px, .42, pz); g.add(l); });
    const run = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .75), canopyM); run.position.set(0, .52, .81); g.add(run);
    const runTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, .02, 1.62), cloth); runTop.position.y = .94; g.add(runTop);

    [[-1.7, -.7], [1.7, -.7], [-1.7, .7], [1.7, .7]].forEach(([px, pz]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 2.6, 6), new THREE.MeshStandardMaterial({ color: 0x4a3222 })); p.position.set(px, 1.3, pz); g.add(p); });
    const cn = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), canopyM); cn.rotation.x = -Math.PI / 2 + .15; cn.position.y = 2.6; cn.castShadow = true; g.add(cn); for (let k = 0; k < 10; k++) { const sc = new THREE.Mesh(new THREE.CircleGeometry(.2, 12, Math.PI, Math.PI), cloth); sc.position.set(-1.8 + k * .4, 2.45, .989); g.add(sc); } [-1, 1].forEach(k => { const rp = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, 2.1), new THREE.MeshStandardMaterial({ color: 0x4a3222 })); rp.position.set(k * 1.7, 2.55, 0); rp.rotation.x = .15; g.add(rp); });
    if (i % 2) { for (let k = 0; k < 5; k++) { const b = vessel(BOWL, 32, lac); b.scale.setScalar(.7); b.position.set(-1.4 + k * .7, .95, 0); g.add(b); } const sh = new THREE.Mesh(new THREE.BoxGeometry(3.2, .08, .4), new THREE.MeshStandardMaterial({ color: 0x5a3a22 })); sh.position.set(0, 1.7, -.6); g.add(sh); for (let k = 0; k < 6; k++) { const b = vessel(BOWL, 24, lac); b.scale.setScalar(.45); b.position.set(-1.3 + k * .52, 1.75, -.6); g.add(b); } }
    else {
      const goods=[limb([-1.7,2.21,-.66],[1.7,2.21,-.66],.044,.044,0x714a30)];
      for(let j=0;j<5;j++){
        const tex=new THREE.MeshStandardMaterial({map:fabrics[(i+j)%3],side:THREE.DoubleSide,roughness:.95});
        const fold=new THREE.PlaneGeometry(.55,.95,16,6),p=fold.attributes.position;
        for(let n=0;n<p.count;n++)p.setZ(n,.04*Math.cos(p.getX(n)*34)+.05*p.getY(n));
        fold.computeVertexNormals();
        const shawl=new THREE.Mesh(fold,tex);shawl.position.set((j-2)*.61,1.74,-.66);g.add(shawl);
        for(let z=0;z<8;z++){
          const sx=shawl.position.x+(z-3.5)*.069;
          goods.push(limb([sx,1.275,-.68],[sx,1.17,-.68],.009,.014,dye[(z+j)%6],4));
        }
      }
      for(let j=-1;j<=1;j++){
        const x=j*1.08;
        goods.push(part(new THREE.CylinderGeometry(.416,.31,.21,16),0xbb8547,{p:[x,1.063,.27]}));
        for(let r=0;r<4;r++)goods.push(part(new THREE.TorusGeometry(.328+.027*r,.018,4,16),r%2?0xf7c378:0x724723,{p:[x,.993+.054*r,.27],r:[Math.PI/2,0,0]}));
        for(let r=0;r<7;r++){
          const a=r*1.0472,d=r===6?0:.246;
          goods.push(ball([x+d*Math.cos(a),r===6?1.344:1.197,.27+d*Math.sin(a)],.121,dye[(r+3+i+j)%6],[1,1.1,1],8));
        }
      }
      g.add(enamel(goods));
    }
    const seller=enamel([personGeo(['woman1','man','woman2'][i%3],'stand')]);
    seller.position.set(i%2?-1.12:1.08,0,-1.34);g.add(seller);
    const ends=[];
    for(let j=0;j<18;j++){
      const x=(j-8.5)*.21;
      ends.push(limb([x,2.39,.994],[x,2.20,.994],.009,.025,dye[j%2],5));
    }
    g.add(enamel(ends));
    g.position.set(x, H(x, z), z); g.rotation.y = Math.atan2(-x, -z); scene.add(g);
  }
  // Yi triangle bunting
  const flagGeo = new THREE.BufferGeometry(); flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-.35, 0, 0, .35, 0, 0, 0, -.7, 0], 3)); flagGeo.computeVertexNormals();
  const flags = new THREE.InstancedMesh(flagGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 }), 6 * 22);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  let fi = 0;
  for (let l = 0; l < 6; l++) { const a = STALL[l], b = 0, A = new THREE.Vector3(Math.cos(a) * 17, 5, Math.sin(a) * 17), B = new THREE.Vector3(0, 9, 0); for (let k = 0; k < 22; k++) { const u = (k + .5) / 22, p = A.clone().lerp(B, u); p.y -= Math.sin(u * Math.PI) * 1.4; q.setFromAxisAngle(v.set(0, 1, 0), -a); m4.compose(p, q, s); flags.setMatrixAt(fi, m4); flags.setColorAt(fi++, C([0xa8201a, 0xe3a72f, 0x1a1210][k % 3])); } }
  scene.add(flags);
  const flagAnchors=Array.from({length:fi},(_,i)=>{
    flags.getMatrixAt(i,m4);return new THREE.Vector3().setFromMatrixPosition(m4);
  }),swing=new THREE.Euler();
  const mastM=new THREE.MeshStandardMaterial({color:0x69442a,roughness:.9});
  const ropeM=new THREE.LineBasicMaterial({color:0xf1cd89});
  const mast=new THREE.Mesh(new THREE.CylinderGeometry(.075,.15,9.2,8),mastM);mast.position.y=4.6;scene.add(mast);
  for(const a of STALL){
    const x=Math.cos(a)*17,z=Math.sin(a)*17;
    const post=new THREE.Mesh(new THREE.CylinderGeometry(.065,.1,5.1,8),mastM);post.position.set(x,2.5,z);scene.add(post);
    const pts=Array.from({length:33},(_,i)=>{const u=i/32;return new THREE.Vector3(x*(1-u),5+u*4-1.4*Math.sin(Math.PI*u),z*(1-u))});
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),ropeM));
  }
  // people: locals and visitors
  const PN = 48, people = []; for (let i = 0; i < PN; i++) { const lane = i % 8, k = Math.floor(i / 8); people.push({ a: k / 6 * 6.283 + lane * .7 + (rnd() - .5) * .2, r: 4.3 + lane * 1.05, sp: (lane % 2 ? 1 : -1) * (.72 + lane * .035)/(4.3+lane*1.05), ph: rnd() * 6 }); }
  const folk = crowd(scene, PN, ['woman1', 'tourist1', 'manCape', 'woman2', 'tourist2', 'woman3', 'man'], 'walk', () => {});
  crowd(scene,6,['woman3','tourist1','man','tourist2'],'stand',(i,set)=>{
    const a=STALL[i]-.058;set(i,Math.cos(a)*13.55,0,Math.sin(a)*13.55,Math.atan2(Math.cos(a),Math.sin(a)),1);
  });
  return {
    scene, camera, bloom: [.1, .4, .96], exposure: .7, shift: .15, ao: true,
    update(dt, t) {
      flagAnchors.forEach((p,i)=>{
        const a=STALL[Math.floor(i/22)],wind=.21+.22*Math.sin(t*2.3+.57*p.x+.42*p.z);
        q.setFromEuler(swing.set(wind,-a,0,'YXZ'));flags.setMatrixAt(i,m4.compose(p,q,s));
      });flags.instanceMatrix.needsUpdate=true;
      people.forEach((p, i) => { const a = p.a + t * p.sp, x = Math.cos(a) * p.r, z = Math.sin(a) * p.r; const phase=t*Math.abs(p.sp)*p.r*2*Math.PI/.82+p.ph;
        folk.set(i,x,H(x,z),z,Math.atan2(-Math.sin(a)*p.sp,Math.cos(a)*p.sp),1,phase); });
      folk.commit();
      const a=A0+.24*Math.sin(t*.063),r=17+4*Math.cos(t*.135);
      camera.position.set(Math.cos(a)*r,5.74+1.8*Math.cos(t*.135),Math.sin(a)*r);
      camera.lookAt(-5.9,2.8,-5.8);
    }
  };
}

/* ================= COVER: the lacquer sun and the torch ================= */
function buildCover() {
  const scene = new THREE.Scene(); scene.background = C(0x080303);
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .1, 500);
  scene.add(new THREE.HemisphereLight(0x3a2030, 0x100404, .5));
  const discTex = canvasTex(1024, 1024, (g) => {
    g.fillStyle = '#0e0504'; g.fillRect(0, 0, 1024, 1024); const c = 512;
    const ring = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
    ring(480, 40, '#a8201a'); ring(440, 8, '#e3a72f'); ring(300, 6, '#e3a72f'); ring(170, 26, '#a8201a');
    g.fillStyle = '#e3a72f'; for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283; g.beginPath(); g.moveTo(c + Math.cos(a - .045) * 430, c + Math.sin(a - .045) * 430); g.lineTo(c + Math.cos(a) * 385, c + Math.sin(a) * 385); g.lineTo(c + Math.cos(a + .045) * 430, c + Math.sin(a + .045) * 430); g.fill(); }
    g.strokeStyle = '#d23b2c'; g.lineWidth = 10; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.save(); g.translate(c + Math.cos(a) * 345, c + Math.sin(a) * 345); g.rotate(a + Math.PI / 2); g.beginPath(); g.moveTo(0, 10); g.bezierCurveTo(-30, 6, -40, -20, -24, -34); g.bezierCurveTo(-8, -46, 12, -30, 4, -18); g.moveTo(0, 10); g.bezierCurveTo(30, 6, 40, -20, 24, -34); g.bezierCurveTo(8, -46, -12, -30, -4, -18); g.stroke(); g.restore(); }
    g.fillStyle = '#a8201a'; for (let i = 0; i < 96; i++) { const a = i / 96 * 6.283; g.beginPath(); g.arc(c + Math.cos(a) * 240, c + Math.sin(a) * 240, 5, 0, 7); g.fill(); }
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5, 128), new THREE.MeshPhysicalMaterial({ map: discTex, roughness: .28, clearcoat: 1, clearcoatRoughness: .08 }));
  disc.position.set(8, 0, -2); scene.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.05, .1, 16, 160), new THREE.MeshStandardMaterial({ color: 0xe3a72f, metalness: .9, roughness: .25 })); rim.position.copy(disc.position); scene.add(rim);
  // torch
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.16, .12, 4.4, 12), new THREE.MeshStandardMaterial({ color: 0x5a321c, roughness: .8 })); handle.position.set(8, -2.6, .6); scene.add(handle);
  [-1.1, -1.8, -2.5].forEach(y => { const b = new THREE.Mesh(new THREE.TorusGeometry(.17, .04, 8, 24), new THREE.MeshStandardMaterial({ color: 0xe3a72f, metalness: .8, roughness: .3 })); b.rotation.x = Math.PI / 2; b.position.set(8, y, .6); scene.add(b); });
  const fire = firePoints(60, { height: 4, radius: .4, size: .06, speed: .8, kind: 1 }); fire.position.set(8, -.4, .6); scene.add(fire);
  const cf = flame(1.9, 4.2, 1, 4); cf.position.set(8, -.45, .6); scene.add(cf);
  const embers = firePoints(160, { height: 9, radius: 2.4, size: .05, speed: .2, kind: 1 }); embers.position.set(8, -.6, .6); scene.add(embers);
  const fl = new THREE.PointLight(0xff8a3a, 40, 18, 1.4); fl.position.set(8, .6, 1.4); scene.add(fl);
  // orbiting gold triangles
  const TN = 60, tri = new THREE.InstancedMesh(new THREE.ConeGeometry(.08, .22, 3), new THREE.MeshStandardMaterial({ color: 0xf2c25a, metalness: .9, roughness: .25, emissive: 0x5a3008 }), TN);
  scene.add(tri);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
  return {
    scene, camera, bloom: [.38, .45, .82], exposure: 1,
    update(dt, t) {
      fire.material.uniforms.time.value = t; embers.material.uniforms.time.value = t; cf.userData.tick(t, camera);
      fl.intensity = 36 + Math.sin(t * 12) * 4 + Math.sin(t * 7) * 3;
      disc.rotation.z = t * .05; rim.rotation.z = -t * .05;
      for (let i = 0; i < TN; i++) { const a = i / TN * 6.283 - t * .15, r = 5.8 + Math.sin(i * 3.1) * .25; e.set(t + i, t * .7 + i, 0); q.setFromEuler(e); m4.compose(v.set(8 + Math.cos(a) * r, Math.sin(a) * r, -1.6 + Math.sin(a * 3 + t) * .3), q, s); tri.setMatrixAt(i, m4); }
      tri.instanceMatrix.needsUpdate = true;
      camera.position.set(Math.sin(t * .08) * 1.2, Math.sin(t * .11) * .4, 17); camera.lookAt(2.4, 0, 0);
    }
  };
}

/* ================= HOME: a night by the firepit ================= */
function buildHome() {
  const scene = new THREE.Scene(); scene.background = C(0x050304);
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .05, 200);
  scene.fog = new THREE.FogExp2(0x140a06, .012);
  scene.add(new THREE.HemisphereLight(0x8a7a8a, 0x4a2a14, 1.1)); scene.add(new THREE.AmbientLight(0xffb070, .35));
  const floorTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#3a2618'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '20,12,6' : '90,64,40'},${rnd() * .25})`; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 6, 2 + rnd() * 6); } }, [4, 4]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 18), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ map: woodTex([96, 60, 36], 7), roughness: .85 }); wallMat.map.wrapS = wallMat.map.wrapT = THREE.RepeatWrapping; wallMat.map.repeat.set(3, 1);
  const wall = (w, h, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); m.position.set(x, h / 2, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); return m; };
  wall(22, 4.2, 0, -8, 0); wall(22, 4.2, 0, 8, Math.PI); wall(16, 4.2, -10, 0, Math.PI / 2); wall(16, 4.2, 10, 0, -Math.PI / 2);
  { const fm = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: .8 });
    for (let x = -11; x <= 11; x += 2.75) { const p = new THREE.Mesh(new THREE.BoxGeometry(.24, 4.2, .2), fm); p.position.set(x, 2.1, -7.88); scene.add(p); }
    for (let z = -8; z <= 8; z += 2.67) [-9.88, 9.88].forEach(x => { const p = new THREE.Mesh(new THREE.BoxGeometry(.2, 4.2, .24), fm); p.position.set(x, 2.1, z); scene.add(p); });
    [[22, -7.86, 0], [16, -9.86, Math.PI / 2], [16, 9.86, Math.PI / 2]].forEach(([w, c, ry]) => [1.3, 3.0].forEach(y => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, .2, .18), fm); b.rotation.y = ry; if (ry) b.position.set(c, y, 0); else b.position.set(0, y, c); scene.add(b); }));
    const meatM = new THREE.MeshStandardMaterial({ color: 0x5a1e12, roughness: .55 }), fatM = new THREE.MeshStandardMaterial({ color: 0xd8c8a8, roughness: .6 }), strM = new THREE.MeshStandardMaterial({ color: 0xb89a6a });
    [[-4.8, -2.6], [-4.8, -1.3], [-7.2, -3.4], [4.8, -2.8], [7.2, -3.6], [7.2, -2.2], [-7.2, -1.8]].forEach(([x, z], k) => { const L = .5 + (k % 3) * .12, str = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .5, 4), strM); str.position.set(x, 3.95, z); scene.add(str); const slab = new THREE.Mesh(new THREE.BoxGeometry(.26, L, .09), meatM); slab.position.set(x, 3.7 - L / 2, z); slab.rotation.y = k; slab.castShadow = true; scene.add(slab); const fat = new THREE.Mesh(new THREE.BoxGeometry(.27, .08, .095), fatM); fat.position.set(x, 3.7 - .04, z); fat.rotation.y = k; scene.add(fat); });
    const cornM = new THREE.MeshStandardMaterial({ color: 0xe0a83a, roughness: .7 });
    [[-9.7, -5], [-9.7, -3], [9.7, -5.4], [9.7, -3.6]].forEach(([x, cz], j) => { for (let k = 0; k < 6; k++) { const c2 = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), cornM); c2.scale.set(1, 2.4, 1); c2.position.set(x + (x < 0 ? .2 : -.2), 1.95 - k * .26, cz + (k % 2 ? .07 : -.07)); c2.rotation.z = (k % 2 ? .25 : -.25); scene.add(c2); } });
  }
  const roofMat = new THREE.MeshStandardMaterial({ map: woodTex([70, 46, 30], 10), roughness: .9, side: THREE.DoubleSide });
  const slope = Math.atan2(2.6, 8), L = Math.hypot(8, 2.6) + .6;
  [-1, 1].forEach(sg => { const g = new THREE.PlaneGeometry(22, L); g.rotateX(-Math.PI / 2); g.rotateX(sg < 0 ? -slope : slope); g.translate(0, 5.6, sg * 4); const r = new THREE.Mesh(g, roofMat); r.receiveShadow = true; scene.add(r); });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x2e1c12, roughness: .8 });
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(22, .35, .35), beamMat); ridge.position.set(0, 6.9, 0); scene.add(ridge);
  for (let i = -4; i <= 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.28, .28, 16.4), beamMat); b.position.set(i * 2.4, 4.3, 0); b.castShadow = true; scene.add(b); }
  // carved posts with lacquer bands
  const lt = lacquerTex();
  [[-6.5, -5.6], [6.5, -5.6], [-8.6, 4.2], [8.6, 4.2]].forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, 4.3, 12), beamMat); p.position.set(x, 2.15, z); p.castShadow = true; scene.add(p); const band = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .6, 16, 1, true), new THREE.MeshStandardMaterial({ map: lt, roughness: .35 })); band.position.set(x, 3.4, z); scene.add(band); });
  // hearth: ring of stones + three guozhuang stones + iron pot
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: .95 });
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, k = .13 + rnd() * .06, st = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4e4844, roughness: .95, map: detailTex })); st.scale.set(k * 1.3, k * .7, k); st.position.set(Math.cos(a) * 1.22, k * .45, Math.sin(a) * 1.22); st.rotation.y = a; st.receiveShadow = true; scene.add(st); }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 1, emissive: 0x401004, emissiveIntensity: .6 })); ash.rotation.x = -Math.PI / 2; ash.position.y = .02; scene.add(ash);
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + .5, g = new THREE.SphereGeometry(1, 14, 12); const pp = g.attributes.position; for (let j = 0; j < pp.count; j++) { const x = pp.getX(j), y = pp.getY(j), z = pp.getZ(j), d = 1 + N4(x * 2.3 + i, y * 2.3 + z) * .12; pp.setXYZ(j, x * d, y * d, z * d); } g.computeVertexNormals(); const st = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5c554e, roughness: .9, map: detailTex })); st.scale.set(.2, .34, .2); st.position.set(Math.cos(a) * .58, .3, Math.sin(a) * .58); scene.add(st); }
  const pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.2, .01], [.42, .12], [.52, .3], [.5, .46], [.44, .54], [.47, .58], [.45, .6]].map(([a, b]) => new THREE.Vector2(a, b)), 40), new THREE.MeshStandardMaterial({ color: 0x1c1a18, metalness: .55, roughness: .55, side: THREE.DoubleSide })); pot.position.y = .38; pot.material.side=THREE.FrontSide; pot.add(new THREE.Mesh(pot.geometry, new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: .7, side: THREE.BackSide }))); pot.castShadow = true; scene.add(pot);
  // logs and fire
  const iron=[];
  for(const k of [-1,1])iron.push(part(new THREE.TorusGeometry(.136,.022,7,26),0x393530,{p:[k*.5,.83,0],r:[0,0,k*-.43]}));
  iron.push(part(new THREE.TorusGeometry(.457,.021,7,42),0x423e3b,{p:[0,.97,0],r:[Math.PI/2,0,0]}));
  scene.add(enamel(iron,{roughness:.42,metalness:.38}));
  const stock=new THREE.Mesh(new THREE.CircleGeometry(.433,40),new THREE.MeshStandardMaterial({color:0x6b3618,roughness:.19}));
  stock.rotation.x=-Math.PI/2;stock.position.y=.897;scene.add(stock);
  const coals=[];
  for(let j=0;j<92;j++){
    const a=j*2.399,r=.16+.76*Math.sqrt(rnd());
    coals.push(part(new THREE.IcosahedronGeometry(.035+rnd()*.063,0),[0x4e150d,0xf97619,0x241717,0xf03b09][j%4],{p:[Math.cos(a)*r,.066,Math.sin(a)*r],s:[1,.62,1.18]}));
  }
  const embBed=enamel(coals,{emissive:0xc33006,emissiveIntensity:.5});scene.add(embBed);
  for (let i = 0; i < 5; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, 1.3, 6), new THREE.MeshStandardMaterial({ color: 0x2a160c, emissive: 0x7a2004, emissiveIntensity: .8 })); lg.rotation.z = Math.PI / 2; lg.rotation.y = i * 1.25; lg.position.y = .12; scene.add(lg); }
  const fire = firePoints(40, { height: 1.4, radius: .3, size: .05, speed: .9, kind: 1 }); fire.position.y = .1; scene.add(fire);
  const flames = flame(.88, .67, .95, 4); flames.position.y = .05; scene.add(flames);
  const embers = firePoints(70, { height: 4, radius: .5, size: .045, speed: .45, kind: 1 }); scene.add(embers);
  const smoke = firePoints(28, { height: 1.0, radius: .3, size: .39, speed: .15, kind: 2 }); smoke.position.y = .97; scene.add(smoke);
  const fl = new THREE.PointLight(0xff9b52, 50, 30, 1.2); fl.position.set(0, .42, 0); fl.castShadow = true; fl.shadow.mapSize.set(1024, 1024); fl.shadow.bias = -.002; scene.add(fl);
  const fl2 = new THREE.PointLight(0xff5a1a, 8, 10, 2); fl2.position.set(.54,.31,.07); scene.add(fl2);
  scene.add(new THREE.HemisphereLight(0xffcf9a, 0x3a2010, .45));
  const family=crowd(scene,4,['woman1','manCape','woman3','man'],'sit',()=>{},{shadow:false});
  for (let i = 0; i < 4; i++) { const a = [2.4, 3.5, 4.6, 5.6][i], st = new THREE.Mesh(new THREE.CylinderGeometry(.22, .24, .3, 12), new THREE.MeshStandardMaterial({ map: woodTex([110, 70, 40], 3, 128, 128), roughness: .8 })); st.position.set(Math.cos(a) * 2.45, .15, Math.sin(a) * 2.45); scene.add(st); }
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.16, .17, .05, 18), new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: .9, map: detailTex })); b.position.set(1.74, .51 + i * .05, 1.32); b.rotation.y = i; scene.add(b); }
  // low table with lacquerware
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.4, .12, 1), new THREE.MeshStandardMaterial({ map: woodTex([110, 70, 40], 3, 256, 256), roughness: .7 })); table.position.set(2.6, .42, 1.6); table.castShadow = table.receiveShadow = true; scene.add(table);
  [1.6, 3.6].forEach(x => { const l = new THREE.Mesh(new THREE.BoxGeometry(.1, .4, .8), beamMat); l.position.set(x, .2, 1.6); scene.add(l); });
  const lacMat = new THREE.MeshPhysicalMaterial({ map: lt, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 });
  const bowlProf = [[0, 0], [.18, 0], [.2, .06], [.14, .1], [.16, .14], [.36, .22], [.48, .36], [.5, .4], [.46, .4]].map(([a, b]) => new THREE.Vector2(a, b));
  const cupProf = [[0, 0], [.16, 0], [.16, .04], [.05, .08], [.05, .32], [.16, .38], [.2, .52], [.18, .52]].map(([a, b]) => new THREE.Vector2(a, b));
  [[2.35, 1.65, bowlProf, .9], [3.0, 1.3, cupProf, 1], [3.42, 1.32, cupProf, .9], [3.4, 1.88, bowlProf, .6]].forEach(([x, z, pr, k]) => { const m = vessel(pr, 40, lacMat); m.position.set(x, .48, z); m.scale.setScalar(k); m.castShadow = true; scene.add(m); });
  // big lacquer platter of tuotuo meat
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(.9, .7, .2, 40), lacMat); plate.position.set(-3.2, .15, 2.9); plate.castShadow = true; scene.add(plate);
  for (let i = 0; i < 14; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.2, .16, .18), new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: .7 })); c.position.set(-3.2 + (rnd() - .5) * 1, .32 + rnd() * .1, 2.9 + (rnd() - .5) * 1); c.rotation.set(rnd(), rnd(), rnd()); scene.add(c); }
  // charva cape hanging on the wall, with fringe
  const charva = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.5, 2.3, 24, 1, true, Math.PI * .1, Math.PI * .8), new THREE.MeshStandardMaterial({ color: 0x1b1414, roughness: 1, side: THREE.DoubleSide })); charva.position.set(-6, 2.4, -7.85); charva.scale.set(1, 1, .18); scene.add(charva);
  for (let i = 0; i < 40; i++) { const a = Math.PI * .1 + i / 40 * Math.PI * .8, f = new THREE.Mesh(new THREE.BoxGeometry(.03, .5, .03), new THREE.MeshStandardMaterial({ color: 0x241c1a })); f.position.set(-6 + Math.sin(a) * 1.5, 1, -7.85 + Math.cos(a) * 1.5 * .18); scene.add(f); }
  // lacquer plate on the wall and Yi zigzag tapestry
  const wp = new THREE.Mesh(new THREE.CircleGeometry(.8, 48), new THREE.MeshPhysicalMaterial({ map: canvasTex(256, 256, (g) => { g.fillStyle = '#120807'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#a8201a'; g.lineWidth = 18; g.beginPath(); g.arc(128, 128, 110, 0, 7); g.stroke(); g.fillStyle = '#e3a72f'; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; g.beginPath(); g.moveTo(128 + Math.cos(a - .1) * 92, 128 + Math.sin(a - .1) * 92); g.lineTo(128 + Math.cos(a) * 72, 128 + Math.sin(a) * 72); g.lineTo(128 + Math.cos(a + .1) * 92, 128 + Math.sin(a + .1) * 92); g.fill(); } g.fillStyle = '#a8201a'; g.beginPath(); g.arc(128, 128, 40, 0, 7); g.fill(); g.fillStyle = '#e3a72f'; g.beginPath(); g.arc(128, 128, 16, 0, 7); g.fill(); }), roughness: .3, clearcoat: 1 }));
  
  const tap = new THREE.Mesh(new THREE.PlaneGeometry(5, .6), new THREE.MeshStandardMaterial({ map: zigTex(), roughness: .8 })); tap.material.map.wrapS = THREE.RepeatWrapping; tap.material.map.repeat.set(3, 1); tap.position.set(0, 2.85, -7.95); scene.add(tap);
  // firewood stack and sheepskin
  for (let i = 0; i < 18; i++) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.09, .1, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: .9 })); w.rotation.z = Math.PI / 2; w.position.set(7.8, .1 + Math.floor(i / 6) * .19, -3 + (i % 6) * .2); w.castShadow = true; scene.add(w); }
  const matTex = canvasTex(256, 256, (g) => { g.fillStyle = '#8a6a3a'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 8) for (let x = 0; x < 256; x += 16) { g.fillStyle = ((x + y) / 8) % 2 ? '#a07c46' : '#7a5a30'; g.fillRect(x + ((y / 8) % 2) * 8, y, 14, 6); } g.strokeStyle = '#a8201a'; g.lineWidth = 10; g.strokeRect(10, 10, 236, 236); });
  const strawMat = new THREE.Mesh(new THREE.BoxGeometry(2.2, .03, 1.3), new THREE.MeshStandardMaterial({ map: matTex, roughness: 1 })); strawMat.position.set(-2.4, .015, -2.1); strawMat.rotation.y = .3; strawMat.receiveShadow = true; scene.add(strawMat);
  // window with moonlight
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1), new THREE.MeshBasicMaterial({ color: 0x223a66 })); win.position.set(9.97, 2.6, -2); win.rotation.y = -Math.PI / 2; scene.add(win);
  const moonL = new THREE.SpotLight(0x6f8ccc, 6, 30, .5, .8); moonL.position.set(14, 5, -2); moonL.target.position.set(4, 0, -1); scene.add(moonL, moonL.target);
  lattice(win,1.3,1);
  const textile=new THREE.MeshStandardMaterial({map:woven(),roughness:1});
  const rug=new THREE.Mesh(new THREE.PlaneGeometry(3.7,1.8),textile);
  rug.rotation.x=-Math.PI/2; rug.position.set(2.95,.009,1.76);rug.receiveShadow=true;scene.add(rug);
  const backCloth=new THREE.Mesh(new THREE.PlaneGeometry(3.4,1.84),textile);
  backCloth.position.set(-4.12,2.09,-7.66);scene.add(backCloth);
  const cool=new THREE.DirectionalLight(0x91bafa,.84);cool.position.set(-2,3,-7);scene.add(cool);
  const grain=[];
  for(let i=0;i<15;i++){
    const a=i*2.399,r=.27*Math.sqrt(i/15);
    grain.push(ball([2.35+r*Math.cos(a),.812+.09*(1-i/15),1.65+r*Math.sin(a)],.064,i%2?0xe4b559:0xf5d88f,[1,.86,1.1],7));
  }
  for(let k=0;k<2;k++)grain.push(limb([1.87+k*.038,.494,1.9],[2.49+k*.038,.494,2.01],.008,.013,0xad753b,6));
  scene.add(enamel(grain));
  return {
    scene, camera, bloom: [.17, .45, 1.02], exposure: 1.14, shift: .14, ao: true,
    update(dt, t) {
      [fire, embers, smoke].forEach(p => p.material.uniforms.time.value = t); flames.userData.tick(t, camera);
      [2.4,3.5,4.6,5.6].forEach((a,i)=>family.set(i,Math.cos(a)*2.3,0,Math.sin(a)*2.3,Math.atan2(-Math.cos(a),-Math.sin(a)),1,t*(.64+i*.08)+i*2.32));
      family.commit();
      embBed.material.emissiveIntensity=.59+.14*Math.sin(8*t);
      fl.intensity=29+Math.sin(t*11)*2+Math.sin(t*17.3)*1.6+Math.sin(t*5.1)*1.9;
      fl2.intensity = 5 + Math.sin(t * 13) * 2;
      const a = 1.08 + Math.sin(t * .076) * .43;
      camera.position.set(Math.cos(a)*5.42,2.51+.42*Math.cos(t*.115),Math.sin(a)*4.66+.74);
      camera.lookAt(0, .7, 0);
    }
  };
}

/* ================= TORCH: Butuo, the festival night ================= */
function buildTorch() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .5, 6000);
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: {},
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h=vP.y; vec3 top=vec3(.009,.019,.067); vec3 hor=vec3(.34,.134,.12); vec3 c=mix(mix(hor,vec3(.043,.084,.212),smoothstep(.01,.30,h)),top,smoothstep(.31,.74,h)); gl_FragColor=vec4(c,1.); }' });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), skyMat));
  const sg = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 2500; i++) { const u = rnd() * 6.283, vv = .08 + rnd() * .9; sp.push(Math.cos(u) * Math.cos(vv) * 3500, Math.sin(vv) * 3500, Math.sin(u) * Math.cos(vv) * 3500); }
  sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff0d8, size: 1.35, sizeAttenuation: false,fog:false })));
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xdfe8ff, transparent: true, depthWrite: false })); moon.scale.set(260, 260, 1); moon.position.set(-1500, 1300, -2600); scene.add(moon);
  scene.fog = new THREE.FogExp2(0x202541, .0024);
  scene.add(new THREE.HemisphereLight(0x6a7aa8, 0x3a2414, 1.0)); const moonL = new THREE.DirectionalLight(0x9ab0e0, 2.0); moonL.position.set(-300, 400, -500); scene.add(moonL);
  const nH = makeNoise(303);
  const H = (x, z) => { const r = Math.hypot(x, z); return smooth(60, 320, r) * 62 + ridged(nH, x * .006, z * .006, 5) * 42 * smooth(80, 340, r) + fbm(nH, x * .03, z * .03, 3) * 2 * smooth(26,49,r); };
  const geo = buildHeightfield(1400, 1400, 260, 260, H, (c, x, y, z, ny) => { const n = (nH(x * .03, z * .03) + 1) / 2; c.copy(C(0x2a3a1c)).lerp(C(0x4a4026), n); if (ny < .8) c.lerp(C(0x3a2c22), .5); if (Math.hypot(x, z) < 45) c.set(0x4a3a2a); });
  const terrain = new THREE.Mesh(geo, groundMat(176)); terrain.receiveShadow = true; scene.add(terrain);
  // bonfire
  const embersTex=canvasTex(512,512,(g,w,h)=>{
    const grad=g.createRadialGradient(256,256,0,256,256,256);
    for(const [u,col] of [[0,'#ff8302'],[.14,'#ff5e06b5'],[.43,'#e45b042e'],[.86,'#ff6d0009'],[1,'#ff660000']])grad.addColorStop(u,col);
    g.fillStyle=grad;g.fillRect(0,0,w,h);
  });
  const pool=new THREE.Mesh(new THREE.PlaneGeometry(49,49),new THREE.MeshBasicMaterial({map:embersTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
  pool.position.y=.034;pool.rotation.x=-Math.PI/2;scene.add(pool);
  const ashRing=[];
  for(let i=0;i<96;i++){
    const a=i*2.399,r=3.46+rnd()*1.6;
    ashRing.push(part(new THREE.IcosahedronGeometry(.2+rnd()*.24,0),i%3?0x5a4940:0x3e342c,{p:[r*Math.sin(a),.05,r*Math.cos(a)],s:[1,.66,1.32]}));
  }scene.add(enamel(ashRing));
  for (let i = 0; i < 16; i++) { const lg = new THREE.Mesh(new THREE.CylinderGeometry(.28, .38, 8, 7), new THREE.MeshStandardMaterial({ color: 0x2a160c, emissive: 0x5a1604, emissiveIntensity: .7, map: detailTex })); const a = i / 16 * 6.283, base = new THREE.Vector3(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2), top = new THREE.Vector3(Math.cos(a) * .3, 6.5, Math.sin(a) * .3); lg.position.copy(base).lerp(top, .5); lg.lookAt(top); lg.rotateX(Math.PI / 2); scene.add(lg); }
  const fire = firePoints(160, { height: 10, radius: 2.4, size: .3, speed: .7, kind: 1 }); fire.position.y = .5; scene.add(fire);
  const bonfire = flame(9, 17, .95, 5); bonfire.position.y = .3; scene.add(bonfire);
  const sparks = firePoints(300, { height: 40, radius: 3, size: .22, speed: .25, kind: 1 }); scene.add(sparks);
  const fl = new THREE.PointLight(0xff7a2a, 1300, 220, 1.5); fl.position.set(0, 9, 0); scene.add(fl);
  scene.add(new THREE.HemisphereLight(0x9a90c0, 0x6a3a1a, .55));
  // dancers: inner ring hand in hand, outer ring carrying torches
  const IN = 38, OUT = 56;
  const inner = crowd(scene, IN, ['woman1', 'woman2', 'woman3', 'manCape', 'man'], 'dance', () => {}, { shadow: false });
  const outer = crowd(scene, OUT, ['manCape', 'man', 'woman1', 'woman3'], 'torch', () => {}, { shadow: false });
  const hg = new THREE.BufferGeometry(), hpos = new Float32Array(OUT * 3), hseed = new Float32Array(OUT); for (let i = 0; i < OUT; i++) hseed[i] = rnd();
  hg.setAttribute('position', new THREE.BufferAttribute(hpos, 3)); hg.setAttribute('seed', new THREE.BufferAttribute(hseed, 1));
  const tipLocal = new THREE.Vector3(.5, 2.40, .14), tipW = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  // torch processions coming down the hills
  const paths = [];
  for (let p = 0; p < 5; p++) {
    const a0 = p / 5 * 6.283 + .4, pts = [];
    for (let k = 0; k <= 12; k++) { const r = 330 - k * 23.1, a = a0 + Math.sin(k * .9 + p) * .25 + k * .05; const x = Math.cos(a) * r, z = Math.sin(a) * r; pts.push(new THREE.Vector3(x, H(x, z) + 2.2, z)); }
    paths.push(new THREE.CatmullRomCurve3(pts));
  }
  const guides=paths.map(path=>Array.from({length:769},(_,i)=>{
    const p=path.getPointAt(i/768);p.y=H(p.x,p.z)+2.45;return p;
  }));
  const TN = 850, tg = new THREE.BufferGeometry(), tpos = new Float32Array(TN * 3), tseed = new Float32Array(TN), tdata = [];
  for (let i = 0; i < TN; i++) { tseed[i] = rnd(); tdata.push([i%5,(Math.floor(i/5)+rnd()*.63)/(TN/5),.0032+(i%5)*.00021]); }
  tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3)); tg.setAttribute('seed', new THREE.BufferAttribute(tseed, 1));
  const torchMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, proj: PROJ },
    vertexShader: 'attribute float seed; uniform float time,proj; varying float vF; void main(){ vF=.75+.25*sin(time*(9.+seed*7.)+seed*40.); vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=(1.6+seed*.8)*vF*proj/-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying float vF; void main(){ vec2 c=gl_PointCoord-.5; float d=length(c); float a=1.-smoothstep(0.,.5,d); vec3 col=mix(vec3(1.,.95,.7),vec3(1.,.45,.12),smoothstep(.0,.35,d)); gl_FragColor=vec4(col*1.1,a*vF*.75); }' });
  const torches = new THREE.Points(tg, torchMat); torches.frustumCulled = false; scene.add(torches);
  const handTorches = new THREE.Points(hg, torchMat); handTorches.frustumCulled = false; scene.add(handTorches);
  const cores=new THREE.InstancedMesh(new THREE.ConeGeometry(.112,.57,6),new THREE.MeshBasicMaterial({color:0xffbf51}),OUT);
  cores.frustumCulled=false;scene.add(cores);
  const shadowTex=canvasTex(64,64,g=>{
    const f=g.createRadialGradient(32,32,5,32,32,32);
    f.addColorStop(0,'rgba(20,9,4,.82)');f.addColorStop(1,'rgba(30,9,3,0)');
    g.fillStyle=f;g.fillRect(0,0,64,64);
  });
  const contacts=new THREE.InstancedMesh(new THREE.PlaneGeometry(2.1,3.3).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}),OUT+IN);
  scene.add(contacts);
  // village houses with lit windows around the basin
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const lan = [];
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283 + rnd() * .032, r = 42 + rnd() * 4, x = Math.cos(a) * r, z = Math.sin(a) * r, hs = yiHouse(1.4); hs.position.set(x, H(x, z) - .4, z); hs.rotation.y = Math.atan2(-x, -z); scene.add(hs);
    [-3.2, 3.2].forEach(dx => { const p = new THREE.Vector3(dx, 2.9, 3.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), hs.rotation.y); lan.push(x + p.x, H(x, z) - .4 + p.y, z + p.z); }); }
  const lanGeo = new THREE.BufferGeometry(); lanGeo.setAttribute('position', new THREE.Float32BufferAttribute(lan, 3));
  scene.add(new THREE.Points(lanGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffa850, size: 3.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  const lanL = new THREE.PointLight(0xffa050, 300, 120, 1.6); lanL.position.set(0, 30, 0); scene.add(lanL);
  // fireworks
  const FW = 3, FP = 220, fwg = new THREE.BufferGeometry(), fpos = new Float32Array(FW * FP * 3), fcol = new Float32Array(FW * FP * 3), vel = [], bursts = [];
  fwg.setAttribute('position', new THREE.BufferAttribute(fpos, 3)); fwg.setAttribute('color', new THREE.BufferAttribute(fcol, 3));
  const fw = new THREE.Points(fwg, new THREE.PointsMaterial({ size: 1.48, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: glowTex })); fw.frustumCulled = false; scene.add(fw);
  for (let i = 0; i < FW; i++) bursts.push({ t: 3.2-i*1.26, c: new THREE.Vector3(), col: C(0xffd070) });
  for (let i = 0; i < FW * FP; i++) { const d = new THREE.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize().multiplyScalar(8 + rnd() * 9); vel.push(d); }
  return {
    scene, camera, bloom: [.33, .45, .92], exposure: 1.12, shift: .15,
    update(dt, t) {
      fire.material.uniforms.time.value = t; sparks.material.uniforms.time.value = t; torchMat.uniforms.time.value = t;
      fl.intensity=1000+Math.sin(t*9)*95+Math.sin(t*15)*63;
      for (let i = 0; i < IN; i++) { const a = i / IN * Math.PI*2 + t * .076, x = Math.cos(a) * 13, z = Math.sin(a) * 13; inner.set(i,x,H(x,z),z,Math.atan2(-x,-z),1.52,t*6.4); }
      for (let i = 0; i < OUT; i++) { const a = i / OUT * Math.PI*2 - t * .064, x = Math.cos(a) * 21, z = Math.sin(a) * 21, yaw = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI; outer.set(i,x,H(x,z),z,yaw,1.6,t*6.436+i*.42); tipW.copy(tipLocal).multiplyScalar(1.6).applyAxisAngle(UP, yaw); hpos[i * 3] = x + tipW.x; hpos[i * 3 + 1] = H(x, z) + tipW.y; hpos[i * 3 + 2] = z + tipW.z; }
      inner.commit(); outer.commit(); hg.attributes.position.needsUpdate = true;
      pool.material.opacity=.81+.07*Math.sin(t*9)+.09*Math.cos(t*4.3);
      for(let i=0;i<OUT+IN;i++){
        const j=i<OUT?i:i-OUT,a=j*2*Math.PI/(i<OUT?OUT:IN)+t*(i<OUT?-.064:.076),r=(i<OUT?21:13)+.55;
        q.setFromAxisAngle(UP,Math.PI/2-a);contacts.setMatrixAt(i,m4.compose(v.set(r*Math.cos(a),.014,r*Math.sin(a)),q,s.set(1,1,1)));
        if(i<OUT){
          const k=.93+.24*Math.sin(i*.7+t*9);
          cores.setMatrixAt(i,m4.compose(v.set(hpos[i*3],hpos[i*3+1]+.22*k,hpos[i*3+2]),q,s.set(1,k,1)));
        }
      }
      cores.instanceMatrix.needsUpdate=contacts.instanceMatrix.needsUpdate=true;
      bonfire.userData.tick(t, camera);
      for(let i=0;i<TN;i++){
        const [path,o,speed]=tdata[i],at=((o+t*speed)%1)*768,j=Math.floor(at),lane=guides[path];
        v.copy(lane[j]).lerp(lane[j+1],at-j);
        tpos[3*i]=v.x+.53*Math.sin(i);tpos[3*i+1]=v.y;tpos[3*i+2]=v.z+.53*Math.cos(i);
      }
      tg.attributes.position.needsUpdate = true;
      bursts.forEach((b, bi) => {
        b.t += dt; if (b.t > 3.8) { b.t = 0; const cd = new THREE.Vector3(-camera.position.x, 0, -camera.position.z).normalize(), sd = new THREE.Vector3(-cd.z, 0, cd.x); b.c.copy(cd).multiplyScalar(55+rnd()*41).addScaledVector(sd,(rnd()-.5)*80); b.c.y=27+rnd()*11; b.col = C([0xffd070, 0xff6a4a, 0xfff0d0, 0xffa030][Math.floor(rnd() * 4)]); }
        const k = Math.max(0, b.t), fade = b.c.y>0 && b.t>=0 ? Math.max(0, 1 - k / 2.6) : 0;
        for (let j = 0; j < FP; j++) { const i = bi * FP + j, d = vel[i]; const e = 1 - Math.exp(-k * 2.2); fpos[i * 3] = b.c.x + d.x * e; fpos[i * 3 + 1] = b.c.y + d.y * e - k * k * 2.2; fpos[i * 3 + 2] = b.c.z + d.z * e; fcol[i * 3] = b.col.r * fade; fcol[i * 3 + 1] = b.col.g * fade; fcol[i * 3 + 2] = b.col.b * fade; }
      });
      fwg.attributes.position.needsUpdate = fwg.attributes.color.needsUpdate = true;
      const a=.031*t,lift=.5-.5*Math.cos(.139*t),r=36+47*lift;
      camera.position.set(Math.cos(a)*r,6.4+lift*32,Math.sin(a)*r);
      camera.lookAt(0,6.25+lift*1.25,0);


    }
  };
}

/* ================= engine ================= */
const builders = { map: buildMap, cover: buildCover, village: buildVillage, lake: buildLake, cliff: buildCliff, workshop: buildWorkshop, home: buildHome, torch: buildTorch, coop: buildCoop };
let active = null, activeKey = null, running = true;
const fader = document.getElementById('fader');
function get(key) {
  if (!SC[key]) {
    SC[key] = builders[key](); SC[key].elapsed=0;
    if (PH) SC[key].scene.traverse(o => { if (o.shadow && o.shadow.mapSize.x > 1024) o.shadow.mapSize.set(1024, 1024); });
  }
  return SC[key];
}
function activate(key) {
  if(active?.controls)active.controls.enabled=false;
  activeKey = key; active = key ? get(key) : null;
  if(active)active.elapsed=0;
  lastFrame=performance.now();
  if (!active) return;
  renderPass.scene = active.scene; renderPass.camera = active.camera;
  if (active.ao && !PH) {
    if (!gtao) { gtao = new GTAOPass(active.scene, active.camera, innerWidth, innerHeight); gtao.blendIntensity = .85; composer.insertPass(gtao, 1); }
    gtao.scene = active.scene; gtao.camera = active.camera;
  }
  if (gtao) gtao.enabled = !!(active.ao && HD && !PH);
  bloom.strength = active.bloom[0] * (HD ? 1 : .8); bloom.radius = active.bloom[1]; bloom.threshold = active.bloom[2];
  renderer.toneMappingExposure = active.exposure;
  if (active.controls) active.controls.enabled = true;
  if (active.onEnter) active.onEnter();
  resize();
}
function show(key, instant) {
  if (key === activeKey) return Promise.resolve();
  return new Promise(res => {
    if (instant) { activate(key); res(); return; }
    fader.classList.add('on');
    setTimeout(() => { activate(key); requestAnimationFrame(() => { fader.classList.remove('on'); res(); }); }, 520);
  });
}
let lastFrame=performance.now();
document.addEventListener('visibilitychange',()=>{lastFrame=performance.now()});
renderer.setAnimationLoop(() => {
  const now=performance.now(),elapsed=Math.min((now-lastFrame)/1000,.25);
  lastFrame=now;
  if (!active || !running || document.hidden) return;
  const dt=Math.max(0,elapsed);
  if(active.elapsed>1){
    slowTime=dt>.046?slowTime+dt:Math.max(0,slowTime-dt*2);
    fastTime=dt<.022?fastTime+dt:Math.max(0,fastTime-dt*2);
    if(slowTime>1.9&&budget>.73){budget=Math.max(.72,budget-.14);slowTime=fastTime=0;resize()}
    if(fastTime>10&&budget<1){budget=Math.min(1,budget+.14);slowTime=fastTime=0;resize()}
  }
  active.elapsed+=dt;
  active.update(dt,active.elapsed);
  composer.render(dt);
  if (activeKey === 'map' && window.LOF.onFrame) window.LOF.onFrame();
});
addEventListener('resize', resize);
resize();

window.LOF = {
  show, get,
  get activeKey() { return activeKey; },
  setHD(v) { HD = v; renderer.shadowMap.enabled = v; resize(); if (active) bloom.strength = active.bloom[0] * (v ? 1 : .8); if (gtao) gtao.enabled = !!(active && active.ao && v && !PH); },
  warm(key) { if (!SC[key]) setTimeout(() => get(key), 0); },
  setRunning(v) { if(running!==v)lastFrame=performance.now();running=v; },
  project(v) { const c = SC.map.camera, p = v.clone().project(c); return { x: (p.x * .5 + .5) * innerWidth, y: (-p.y * .5 + .5) * innerHeight, vis: p.z < 1 }; },
  prebuild() { ['village', 'lake', 'cliff', 'workshop', 'home', 'torch', 'coop'].reduce((pr, k) => pr.then(() => new Promise(r => setTimeout(() => { get(k); r(); }, 60))), Promise.resolve()); }
};
document.dispatchEvent(new Event('lof-ready'));
