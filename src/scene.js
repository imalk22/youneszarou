// Two fixed canvases. #bg paints each section's pigment with powder seams between them.
// #fx sits above the page: portrait, title, thrown powder and the butterflies.
import * as THREE from 'three'

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const small = matchMedia('(max-width: 760px)').matches
const rgb = h => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace) // keep raw sRGB values, no conversion

// base, cloud: sampled from the portrait's powder and the butterfly wings
const PIGMENT = {
  top: ['#f4ecfd', '#d3b2f3'], lanka: ['#ffb02e', '#ff7f45'], tricks: ['#5a20b8', '#8a35d6'],
  watched: ['#0b69dd', '#12b0ee'], latest: ['#d6227c', '#ff5f62'], years: ['#fbd5e8', '#f08fc3'], beyond: ['#2c0f57', '#5a20b8'], follow: ['#f4ecfd', '#d3b2f3'],
}

const NOISE = /* glsl */`
  float h21(vec2 p){ p=fract(p*vec2(234.34,435.345)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
  uniform sampler2D nz; // baked once: .r four octaves, .g one octave, both tile every 8 units
  float vn(vec2 p){ return texture2D(nz,p*.125).g; }
  float fbm(vec2 p){ return texture2D(nz,p*.125).r; }
  // when a given patch of the portrait turns to powder, 0..1. Powder side goes first.
  float gone(vec2 uv){ vec2 w=vec2(fbm(uv*2.7),fbm(uv*2.7+9.7)); mat2 r=mat2(.8,.6,-.6,.8);
    return clamp((1.-uv.x)*.6 + fbm(r*uv*6.+w*3.4)*.62 + uv.y*.08 - .2, 0., 1.); }`

// Noise is the expensive part of every effect here, so compute it once and look it up on the GPU.
function bakeNoise() {
  const S = 256, out = new Uint16Array(S * S * 4), half = THREE.DataUtils.toHalfFloat
  const oct = [8, 16, 32, 64].map(n => ({ n, v: Float32Array.from({ length: n * n }, Math.random) }))
  const at = ({ n, v }, x, y) => {
    const X = x * n / S, Y = y * n / S, i = X | 0, j = Y | 0, u = X - i, w = Y - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w), i1 = (i + 1) % n, j1 = (j + 1) % n
    return (v[j * n + i] * (1 - a) + v[j * n + i1] * a) * (1 - b) + (v[j1 * n + i] * (1 - a) + v[j1 * n + i1] * a) * b
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = oct.map(k => at(k, x, y)), p = (y * S + x) * 4
    out[p] = half((o[0] * .5 + o[1] * .25 + o[2] * .125 + o[3] * .0625) / .9375); out[p + 1] = half(o[0]); out[p + 3] = half(1)
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat, THREE.HalfFloatType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true
  return t
}

// Quality steps. The scene starts at a guess for the graphics chip and steps down if frames run long.
// Phones have few pixels to fill but dense screens, so they keep the portrait sharp and save elsewhere.
const TIERS = small
  ? [{ dpr: 2, dust: 1, bg: 1 }, { dpr: 1.75, dust: .7, bg: .75 }, { dpr: 1.5, dust: .45, bg: .5 }, { dpr: 1.4, dust: .25, bg: .4 }]
  : [{ dpr: 1.75, dust: 1, bg: 1 }, { dpr: 1.25, dust: .6, bg: .75 }, { dpr: 1, dust: .35, bg: .5 }, { dpr: .7, dust: .2, bg: .34 }]

export function createScene({ onReady, onTier }) {
  const nz = { value: bakeNoise() }
  const root = document.documentElement
  const view = document.getElementById('fx') // as tall as the screen with the address bar hidden, so it never resizes mid-scroll
  let W = root.clientWidth, H = view.clientHeight

  /* ---------- background pigment ---------- */
  const secs = Object.keys(PIGMENT).map(id => document.getElementById(id)), N = secs.length
  const bgR = new THREE.WebGLRenderer({ canvas: document.getElementById('bg'), antialias: false, powerPreference: 'high-performance' })
  bgR.outputColorSpace = THREE.LinearSRGBColorSpace
  const bgU = {
    nz, R: { value: new THREE.Vector2() }, T: { value: 0 }, K: { value: 1 },
    tops: { value: new Float32Array(N) }, A: { value: secs.map(s => rgb(PIGMENT[s.id][0])) }, B: { value: secs.map(s => rgb(PIGMENT[s.id][1])) },
  }
  const bgScene = new THREE.Scene(), bgCam = new THREE.Camera()
  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false,
    vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: /* glsl */`
      uniform vec2 R; uniform float T,K; uniform float tops[${N}]; uniform vec3 A[${N}],B[${N}]; ${NOISE}
      void main(){
        vec2 p=vec2(gl_FragCoord.x/K, R.y-gl_FragCoord.y/K);
        vec2 w=p/620.+vec2(T*.012,-T*.02);
        float c=smoothstep(.48,.86,fbm(w+.7*fbm(w*1.7+3.)));
        float g=h21(floor(p*1.3)+.5);
        vec3 col=mix(A[0],B[0],c);
        for(int i=1;i<${N};i++){
          float y=p.y-tops[i];
          if(y<-360.) continue;
          float a=1.;
          if(y<360.){
            float edge=(fbm(vec2(p.x/300.+float(i)*9., p.y/300.-T*.06))-.5)*330.+(fbm(p/46.+float(i))-.5)*110.;
            float d=y+edge;
            a=smoothstep(-55.,55.,d+(g-.5)*105.);
            if(d<0.){ // grains kicked up above the seam
              vec2 q=p/9.+vec2(0.,T*.25), id=floor(q);
              float r=h21(id+float(i)*7.);
              float s=length(fract(q)-.25-.5*vec2(h21(id+3.),h21(id+8.)));
              a=max(a,step(1.-.7*exp(d/80.),r)*smoothstep(.04+.24*h21(id+5.),.02,s));
            }
          }
          col=mix(col,mix(A[i],B[i],c),a);
        }
        gl_FragColor=vec4(col+(g-.5)*.035,1.);
      }`,
  })))

  /* ---------- foreground ---------- */
  const R = new THREE.WebGLRenderer({ canvas: document.getElementById('fx'), alpha: true, antialias: !small, powerPreference: 'high-performance' })
  R.outputColorSpace = THREE.LinearSRGBColorSpace
  const gpu = (() => { const g = R.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '' })()
  let tier = +(localStorage.getItem('tier') ?? (/swiftshader|basic render|llvmpipe/i.test(gpu) ? 3 : /apple/i.test(gpu) ? +small : (navigator.hardwareConcurrency ?? 8) <= 4 || (navigator.deviceMemory ?? 8) <= 4 ? 2 : small || /intel|radeon\(tm\) graphics|vega/i.test(gpu) ? 1 : 0))
  tier = Math.min(Math.max(tier || 0, 0), 3)
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, 10, 6000)
  const load = new THREE.TextureLoader()
  const tex = u => { const t = load.load(u); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t }

  // one world unit is one CSS pixel at z = 0
  const sx = x => x - W / 2, sy = y => H / 2 - y

  const pU = { nz, map: { value: null }, matte: { value: null }, P: { value: 1 }, T: { value: 0 }, layer: { value: 0 }, S: { value: 1 }, D: { value: 1 }, wide: { value: 1 } }
  const layerMat = layer => new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { ...pU, layer: { value: layer } },
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`
      varying vec2 u; uniform sampler2D map,matte; uniform float P,layer,wide; ${NOISE}
      void main(){
        vec3 c=texture2D(map,u).rgb; float m=texture2D(matte,u).r;
        float e=smoothstep(0.,mix(.02,.3,wide),u.x)*smoothstep(1.,mix(.98,.72,wide),u.x)*smoothstep(1.,.84,u.y)*smoothstep(0.,mix(.34,.001,wide),u.y);
        float keep=1.;
        if(P>.002){
          float th=gone(u)+(h21(floor(u*900.))-.5)*.1, p=P*1.25-.1;
          keep=smoothstep(p-.015,p+.035,th);
          vec3 pig=mix(vec3(.62,.3,.86),vec3(.07,.5,.88),smoothstep(.5,.62,fbm(u*7.+3.)));
          c=mix(mix(pig,c,.25),c,smoothstep(p,p+.085,th)); // pigment glows along the crumbling edge
        }
        float side=smoothstep(0.,mix(.001,.1,wide),u.x)*smoothstep(1.,mix(.999,.9,wide),u.x)*smoothstep(1.,.955,u.y)*smoothstep(mix(.04,0.,wide),mix(.36,.001,wide),u.y);
        gl_FragColor=vec4(c,(layer<.5 ? e : m*side)*keep);
      }`,
  })
  const plane = new THREE.PlaneGeometry(1, 1)
  const back = new THREE.Mesh(plane, layerMat(0)), front = new THREE.Mesh(plane, layerMat(1))
  back.renderOrder = 1; front.renderOrder = 3

  // title: real text painted to a texture, so he can stand in front of it
  const tU = { nz, map: { value: null }, P: pU.P, ink: { value: rgb('#2c0f57') } }
  const title = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: tU,
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`
      varying vec2 u; uniform sampler2D map; uniform float P; uniform vec3 ink; ${NOISE}
      void main(){
        float th=fbm(u*vec2(22.,7.))*.8+.1+(h21(floor(u*vec2(1400.,420.)))-.5)*.2, p=P*1.4-.2;
        vec2 q=u+vec2(1.,.6)*smoothstep(p+.16,p-.05,th)*.03;
        gl_FragColor=vec4(mix(vec3(.62,.3,.86),ink,smoothstep(p,p+.2,th)),texture2D(map,q).a*smoothstep(p-.03,p+.05,th));
      }`,
  }))
  title.renderOrder = 2
  const tc = document.createElement('canvas'), tx = tc.getContext('2d')
  const tTex = new THREE.CanvasTexture(tc); tTex.colorSpace = THREE.NoColorSpace; tU.map.value = tTex
  const FONT = getComputedStyle(document.body).fontFamily
  function paintTitle() {
    const s = Math.min(devicePixelRatio, 2), narrow = W < 760
    const h = narrow ? W * .56 : Math.min(H * .5, W * .22)
    tc.width = W * s; tc.height = h * s; tx.scale(s, s)
    const set = px => { tx.font = `800 ${px}px ${FONT}`; tx.letterSpacing = `${-px * .055}px` }
    tx.textBaseline = 'alphabetic'
    if (narrow) {
      set(100); set(100 * (W - 36) / tx.measureText('Younes').width * .97)
      const px = parseFloat(tx.font.split(' ')[1])
      tx.fillText('Younes', 16, px * .8); tx.textAlign = 'right'; tx.fillText('Zarou', W - 10, px * 1.62); tx.textAlign = 'left'
    } else {
      const px = Math.min(W * .131, H * .3); set(px)
      tx.fillText('Younes', W * .028, h * .72); tx.textAlign = 'right'; tx.fillText('Zarou', W * .967, h * .72); tx.textAlign = 'left'
    }
    title.scale.set(W, h, 1); title.userData.h = h
    tTex.dispose(); tTex.needsUpdate = true
  }

  // the powder the portrait turns into
  const COUNT = still ? 0 : small ? 26000 : 80000
  const g = new THREE.BufferGeometry(), a = new Float32Array(COUNT * 3), r = new Float32Array(COUNT)
  for (let i = 0; i < COUNT; i++) { a[i * 3] = Math.random() - .5; a[i * 3 + 1] = Math.random() - .5; r[i] = Math.random() }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('r', new THREE.BufferAttribute(r, 1))
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: pU,
    vertexShader: /* glsl */`
      attribute float r; uniform sampler2D map; uniform float P,T,S,D; varying vec4 c; ${NOISE}
      void main(){
        vec2 u=position.xy+.5; float t=clamp((P*1.25-.1-gone(u))/.42,0.,1.);
        vec3 q=position; float k=t*t;
        q.xy+=vec2(.34+r*.5,.16+.42*fract(r*7.3))*k;
        q.xy+=(vec2(vn(u*6.+T*.15+r),vn(u*6.+31.-T*.12+r))-.5)*.55*t;
        vec4 mv=modelViewMatrix*vec4(q,1.); mv.z+=k*(fract(r*13.7)-.35)*900.; gl_Position=projectionMatrix*mv;
        float big=step(.965,r);
        gl_PointSize=t<=0.?0.:D*S/900.*mix(1.2+3.2*fract(r*31.),16.+20.*fract(r*57.),big);
        vec3 s=texture2D(map,u).rgb; s=mix(s,mix(vec3(.66,.36,.88),vec3(.1,.5,.9),step(.72,fract(r*91.))),.25+.45*t);
        c=vec4(s,smoothstep(0.,.05,t)*(1.-t)*mix(.95,.12,big));
      }`,
    fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.22,d)); }',
  }))
  dust.frustumCulled = false; dust.renderOrder = 4

  const hero = new THREE.Group(); hero.add(back, front, dust); scene.add(hero, title)

  /* ---------- thrown powder ---------- */
  const POOL = small ? 2500 : 6000
  const bg = new THREE.BufferGeometry(), attr = {}
  for (const [k, n] of [['position', 3], ['vel', 3], ['col', 3], ['life', 3]]) bg.setAttribute(k, attr[k] = new THREE.BufferAttribute(new Float32Array(POOL * n), n).setUsage(THREE.DynamicDrawUsage))
  for (let i = 0; i < POOL; i++) attr.life.array[i * 3] = -99
  const bU = { nz, T: pU.T, D: pU.D }
  const burstPts = new THREE.Points(bg, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: bU,
    vertexShader: /* glsl */`
      attribute vec3 vel,col,life; uniform float T,D; varying vec4 c; ${NOISE}
      void main(){
        float t=(T-life.x)/life.y, age=T-life.x, k=(1.-exp(-3.2*age))/3.2;
        vec3 p=position+vel*k; p.y-=age*age*26.; p.xy+=(vec2(vn(position.xy*.01+age*.8+life.z),vn(position.yx*.01-age*.7+life.z))-.5)*110.*age;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=(t<0.||t>1.)?0.:life.z*D*(life.z>12.?.5+1.5*sqrt(t):1.);
        c=vec4(col,(1.-t)*(life.z>12.?.16:.95));
      }`,
    fragmentShader: /* glsl */`varying vec4 c; void main(){ float d=length(gl_PointCoord-.5); if(c.a<.005) discard; gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.12,d)); }`,
  }))
  burstPts.frustumCulled = false; burstPts.renderOrder = 6; scene.add(burstPts)
  const PALETTES = [['#8a35d6', '#b45be0', '#1184e0'], ['#ff5a4e', '#ffcf3d', '#d6227c'], ['#ff7ad0', '#ffc13d', '#38c6ff'], ['#ffffff', '#ffd23e', '#ff6fb0'], ['#d6227c', '#7b2fd0', '#ff8f3a']].map(p => p.map(rgb))
  let head = 0, lastBurst = -99
  function burst(x, y, n = 260, power = 620, palette = 0, dx = 0, dy = 0) {
    if (still) return
    n = Math.max(4, n * (1 - tier * .22) | 0)
    const pal = PALETTES[palette % PALETTES.length], from = head
    for (let i = 0; i < n; i++) {
      const j = head, an = Math.random() * 6.283, v = power * Math.pow(Math.random(), .6), puff = Math.random() < .1
      head = (head + 1) % POOL
      const col = pal[(Math.random() * pal.length) | 0]
      attr.position.setXYZ(j, sx(x) + (Math.random() - .5) * 14, sy(y) + (Math.random() - .5) * 14, 0)
      attr.vel.setXYZ(j, Math.cos(an) * v + dx, Math.sin(an) * v - dy, (Math.random() - .3) * power)
      attr.col.setXYZ(j, col.r, col.g, col.b)
      attr.life.setXYZ(j, pU.T.value, .9 + Math.random() * 1.5, puff ? 40 + Math.random() * 90 : 1.2 + Math.random() * 3.6)
    }
    for (const k in attr) {
      const A = attr[k], s = A.itemSize, first = Math.min(n, POOL - from)
      A.addUpdateRange(from * s, first * s)
      if (n > first) A.addUpdateRange(0, (n - first) * s)
      A.needsUpdate = true
    }
    lastBurst = pU.T.value
  }

  /* ---------- butterflies, cut from his portrait ---------- */
  const bodyCanvas = document.createElement('canvas'); bodyCanvas.width = 64; bodyCanvas.height = 160
  { const c = bodyCanvas.getContext('2d'); c.strokeStyle = c.fillStyle = '#1d1024'; c.lineWidth = 3; c.lineCap = 'round'
    c.beginPath(); c.ellipse(32, 88, 6.5, 40, 0, 0, 7); c.fill(); c.beginPath(); c.arc(32, 46, 7, 0, 7); c.fill()
    c.beginPath(); c.moveTo(30, 42); c.quadraticCurveTo(24, 20, 12, 8); c.moveTo(34, 42); c.quadraticCurveTo(40, 20, 52, 8); c.stroke() }
  const bodyTex = new THREE.CanvasTexture(bodyCanvas); bodyTex.colorSpace = THREE.NoColorSpace
  const WING = [
    { map: tex('./media/wing-a.webp'), ratio: 498 / 585, hx: .13, hy: .36 },
    { map: tex('./media/wing-c.webp'), ratio: 460 / 442, hx: .02, hy: .46 },
  ].map(w => ({ ...w, geo: new THREE.PlaneGeometry(w.ratio, 1).translate(w.ratio * (.5 - w.hx), w.hy - .5, 0) }))
  const mat = m => new THREE.MeshBasicMaterial({ map: m, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthTest: false, depthWrite: false })
  const flies = Array.from({ length: small ? 3 : 5 }, (_, i) => {
    const w = WING[i % 2], g = new THREE.Group(), L = new THREE.Group(), R = new THREE.Group()
    const l = new THREE.Mesh(w.geo, mat(w.map)), r = new THREE.Mesh(w.geo, mat(w.map)), b = new THREE.Mesh(new THREE.PlaneGeometry(.34, .85), mat(bodyTex))
    L.scale.x = -1; L.add(l); R.add(r); l.renderOrder = r.renderOrder = 7; b.renderOrder = 8
    g.add(L, R, b); scene.add(g)
    const size = (small ? 40 : 58) * (1 + (i * 37 % 10) / 14)
    return { g, L, R, l, r, i, size, x: i % 2 ? innerWidth + 80 : -80, y: innerHeight * (.15 + i * .15), vx: 0, vy: 0, ph: i * 2.1, wing: .5, rot: 0 }
  })
  const spots = [...document.querySelectorAll('[data-perch]')].map(e => [e, e.closest('section')])
  const perches = () => {
    const out = []
    for (const [e, sec] of spots) {
      if ('asleep' in sec.dataset) continue
      const b = e.getBoundingClientRect()
      if (b.bottom > 40 && b.top < H - 20 && b.right > 0 && b.left < W) out.push([b.left + b.width / 2, b.top + b.height / 2])
    }
    return out
  }
  function fly(dt, t) {
    const P = perches()
    for (const f of flies) {
      const free = !P[f.i]
      // no perch in this section: wait off screen, clear of the text
      const tx = free ? (f.i % 2 ? W + 150 : -150) : P[f.i][0]
      const ty = free ? H * (.24 + .13 * f.i) + Math.sin(t * .55 + f.ph * 2) * H * .1 : P[f.i][1]
      const dx = tx - f.x, dy = ty - f.y, dist = Math.hypot(dx, dy), far = Math.min(1, dist / 200)
      const k = 9 + 24 * (1 - far), damp = 4 + 5 * (1 - far)
      f.vx += (dx * k * (.6 + .4 * (1 - far)) + Math.sin(t * 2.3 + f.ph) * 900 * far - f.vx * damp) * dt
      f.vy += (dy * k * (.6 + .4 * (1 - far)) + Math.cos(t * 3.1 + f.ph) * 1100 * far - f.vy * damp) * dt
      f.x += f.vx * dt; f.y += f.vy * dt
      const v = Math.hypot(f.vx, f.vy), busy = free ? .6 : Math.min(1, v / 260)
      f.ph += dt * (1.1 + 17 * busy)
      f.wing += ((.55 + .5 * busy) - f.wing) * Math.min(1, dt * 6)
      const ang = .25 + (Math.sin(f.ph) * .5 + .5) * f.wing * 1.15
      f.L.rotation.y = ang; f.R.rotation.y = -ang
      const lit = 1 - .32 * Math.sin(ang); f.l.material.color.setScalar(lit); f.r.material.color.setScalar(Math.min(1, lit + .1))
      const want = v > 60 ? Math.atan2(-f.vy, f.vx) - Math.PI / 2 : (f.i % 2 ? .35 : -.3)
      f.rot += Math.atan2(Math.sin(want - f.rot), Math.cos(want - f.rot)) * Math.min(1, dt * 4)
      f.g.position.set(sx(f.x), sy(f.y) + Math.sin(f.ph) * 5 * busy, 40); f.g.rotation.set(-.35, 0, f.rot); f.g.scale.setScalar(f.size)
    }
  }

  /* ---------- frame ---------- */
  // section positions, measured only when the page changes size
  const boxOf = {}
  const measure = () => { for (const s of document.querySelectorAll('main > section')) { const b = s.getBoundingClientRect(); boxOf[s.id] = { top: b.top + scrollY, bottom: b.bottom + scrollY } } }
  new ResizeObserver(measure).observe(document.querySelector('main')); measure()
  let bgAt = -1, blank = false
  const state = { hero: 1, outro: 1 } // 1 = all powder, 0 = whole portrait
  function resize(full = true) {
    W = root.clientWidth; H = view.clientHeight
    const q = TIERS[tier], k = q.bg * Math.min(1, 1600 / W), dpr = Math.min(devicePixelRatio, q.dpr)
    bgU.K.value = k; bgU.R.value.set(W, H); bgR.setPixelRatio(1); bgR.setSize(W * k, H * k, false); bgAt = -1
    pU.D.value = dpr; R.setPixelRatio(dpr); R.setSize(W, H, false); g.setDrawRange(0, COUNT * q.dust | 0)
    cam.aspect = W / H; cam.position.z = H / 2 / Math.tan(cam.fov * Math.PI / 360); cam.updateProjectionMatrix()
    if (full) paintTitle()
  }
  function draw(dt, t) {
    pU.T.value = bgU.T.value = t
    let moved = false; const scroll = scrollY
    secs.forEach((s, i) => { const y = Math.fround(boxOf[s.id].top - scroll); if (y !== bgU.tops.value[i]) { bgU.tops.value[i] = y; moved = true } })
    // the clouds drift slowly, so 15 frames a second is plenty while the page is at rest
    if (moved || bgAt < 0 || (!still && t - bgAt > 1 / 15)) { bgR.render(bgScene, bgCam); bgAt = t }

    const o = { top: boxOf.outro.top - scroll, bottom: boxOf.outro.bottom - scroll }, ending = o.top < H, p = ending ? state.outro : state.hero
    const show = p < .999 && (ending || boxOf.top.bottom > scroll)
    hero.visible = show && !!pU.map.value; title.visible = hero.visible && !ending
    if (hero.visible) {
      const narrow = W < 760, S = narrow ? Math.max(W * 1.28, H * .66) : Math.max(H * 1.05, W * .5)
      // with reduced motion there is no dissolve, so the portrait leaves with its section instead
      const up = still && !ending ? Math.max(0, scroll + H - boxOf.top.bottom) : 0, bottom = ending ? o.bottom : H - up
      const cx = ending && !narrow ? W * .7 : narrow ? W * .46 : W * .5
      hero.position.set(sx(cx), sy(bottom - (narrow ? S * .5 + H * (ending ? .16 : .05) : S * .47)), 0); hero.scale.set(S, S, 1)
      pU.P.value = p; pU.S.value = S; pU.wide.value = narrow ? 0 : 1
      dust.visible = p > .02
      title.position.set(0, sy((narrow ? H * .1 + title.userData.h / 2 : H * .43) - up), 0)
    }
    fly(dt, t)
    burstPts.visible = t - lastBurst < 2.6
    for (const f of flies) f.g.visible = f.x > -130 && f.x < W + 130 && f.y > -130 && f.y < H + 130
    const busy = hero.visible || burstPts.visible || flies.some(f => f.g.visible)
    if (busy || !blank) R.render(scene, cam)
    blank = !busy
  }
  addEventListener('resize', () => { if (W !== root.clientWidth || H !== view.clientHeight) resize() })
  resize()

  Promise.all([load.loadAsync('./media/portrait.jpg'), load.loadAsync('./media/matte.jpg'), document.fonts.load(`800 100px "Inter Variable"`, 'Younes Zarou').catch(() => {})]).then(([m, k]) => {
    m.colorSpace = k.colorSpace = THREE.NoColorSpace; m.anisotropy = 8
    pU.map.value = m; pU.matte.value = k
    paintTitle()
    // draw every material once, off to one side, so no shader is compiled mid-scroll
    for (const o of [hero, title, dust, burstPts]) o.visible = true
    pU.P.value = .5; for (const f of flies) f.g.position.set(0, 0, 0)
    dust.material.visible = true; R.setScissorTest(true); R.setScissor(0, 0, 2, 2); R.render(scene, cam); R.setScissorTest(false); R.clear()
    bgAt = -1; ready = performance.now(); onReady()
  }).catch(() => onReady()) // without the portrait the rest of the page still opens

  const frames = []
  let slowBefore = 0, settled = false
  let ready = Infinity
  const setTier = n => { tier = Math.min(3, n); try { localStorage.setItem('tier', tier) } catch {} frames.length = 0; onTier(tier); resize(false) }
  const govern = ms => {
    if (settled || document.hidden || ms > 90) return // a one-off hitch says nothing about steady speed
    if (frames.push(ms) < 50) return
    const mid = frames.sort((a, b) => a - b)[30]; frames.length = 0
    if (mid <= 20 || still) return
    // if the last step down didn't help, drawing isn't the bottleneck (or the phone caps itself at 30): undo it and stop
    if (slowBefore && mid > slowBefore * .88) { settled = true; return setTier(tier - 1) }
    if (tier < 3) { slowBefore = mid; setTier(tier + 1) }
  }
  onTier(tier)

  let last = performance.now(), acc = 0
  const tick = now => {
    if (now - ready > 4500) govern(now - last)
    const dt = Math.min(.04, (now - last) / 1000); last = now; acc += dt
    draw(dt, acc)
  }
  return { state, burst, tick, boxOf, get tier() { return tier } }
}
