import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import Lenis from 'lenis'
import { createScene } from './scene.js'
import landPath from './lanka-path.js'
import { watched as ranked, tricks, stops, trip, years, platforms, projects } from './data.js'

// most watched in the middle, the rest falling away to both sides like a podium
const watched = [8, 6, 4, 2, 0, 1, 3, 5, 7, 9].map(i => ranked[i])

gsap.registerPlugin(ScrollTrigger, SplitText)
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)]
const clamp = gsap.utils.clamp
const lite = () => document.documentElement.classList.contains('lite')
const soft = px => lite() ? 'none' : `blur(${px}px)` // text blurs cost too much on the slowest machines
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const fine = matchMedia('(pointer: fine)').matches
const media = f => `./media/${f}`
const live = await fetch('./live.json', { cache: 'no-store' }).then(r => r.json()).catch(() => ({ counts: {}, latest: [], news: [] }))
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`)
const short = n => n >= 1e9 ? (n / 1e9).toFixed(1).replace('.0', '') + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'K' : String(n)
const rel = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const ago = d => { const s = (new Date(d) - Date.now()) / 1000, a = Math.abs(s); return a < 3600 ? rel.format(Math.round(s / 60), 'minute') : a < 86400 ? rel.format(Math.round(s / 3600), 'hour') : a < 2592e3 ? rel.format(Math.round(s / 86400), 'day') : new Date(d).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }

history.scrollRestoration = 'manual'

/* ---------- scroll ---------- */
// phones scroll natively: a scroll library makes the browser wait for script on every finger move
const lenis = still || !fine ? null : new Lenis({ lerp: .1, anchors: false })
document.documentElement.classList.toggle('touch', !fine)
ScrollTrigger.config({ ignoreMobileResize: true })
const goto = (el, now) => {
  const y = el.getBoundingClientRect().top + scrollY + (el.id === 'top' ? 0 : innerHeight * (el.querySelector('.stick') ? .12 : 0))
  lenis ? lenis.scrollTo(y, { duration: 1.5, immediate: now, easing: t => t < .5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2 }) : scrollTo({ top: y, behavior: now || still ? 'instant' : 'smooth' })
}

/* ---------- markup from data ---------- */
const clip = (d, cap = true) => {
  const b = document.createElement('button')
  b.className = 'clip'; b.type = 'button'; b.setAttribute('aria-label', `Play “${d.title}”, ${d.views} views`)
  b.innerHTML = (d.yt ? `<img src="https://i.ytimg.com/vi/${d.id}/${d.short ? 'oardefault' : 'hqdefault'}.jpg" alt="" loading="lazy" decoding="async" draggable="false">`
    : `<img src="${media(d.id + '.jpg')}" alt="" loading="lazy" decoding="async" draggable="false"><video muted loop playsinline preload="none" src="${media(d.id + '.mp4')}"></video>`) +
    (cap ? `<span class="cap">${esc(d.title)}<small>${d.views} views, ${d.date}</small></span>` : '')
  b.data = d
  return b
}
stops.forEach(s => $('#deck').append(clip(s)))
trip.forEach(s => $('#trip-row').append(clip(s)))
watched.forEach(d => { const li = document.createElement('li'); li.append(clip(d, false)); $('#flow ul').append(li) })
$('#tunnel').innerHTML = years.map(y => `<li class="${y.tall ? 'tall' : ''}"><div class="in">${y.img ? `<img src="${media(y.img)}" alt="" loading="lazy" decoding="async">` : ''}<h3><span class="sr">${y.year}: </span>${y.title}</h3><p>${y.text}</p></div></li>`).join('')
$('#apps').innerHTML = platforms.map(p => `<a href="${p.url}" target="_blank" rel="noopener" style="--s:${Math.sqrt(p.n).toFixed(2)}"><span class="ico" style="background:${p.bg}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p.d}"/></svg>${p.name === 'Threads' ? '<i data-perch></i>' : ''}</span><span><b class="num" data-key="${p.key || ''}">${p.n}M</b>${p.name}</span></a>`).join('')
$('#trick-list').innerHTML = tricks.map((t, i) => `<button type="button" role="radio" aria-checked="${!i}" tabindex="${i ? -1 : 0}"><strong>${t.name}</strong><span><em>${t.how}</em></span></button>`).join('')
$('#map').innerHTML = `<svg viewBox="-8 -8 330 545" role="img" aria-label="Map of Sri Lanka with his route from Colombo to Kandy to Jaffna">
  <path class="land" d="${landPath}"/><path class="route" pathLength="1" d="M46.5 393C70 330 118 390 146.3 345.7S140 150 65.3 37.6"/>
  ${stops.map(s => `<circle class="pin" cx="${s.x}" cy="${s.y}" r="6"/><text x="${s.x + (s.id === 'colombo' ? 16 : 17)}" y="${s.y + (s.id === 'kandy' ? 22 : 6)}">${s.city}</text>`).join('')}</svg><i data-perch></i>`

$('#projects').innerHTML = projects.map(p => `<li><a href="${p.url}" target="_blank" rel="noopener"><strong>${p.name}</strong><span>${p.text}</span></a></li>`).join('')

/* ---------- live data: follower counts, newest videos, press ---------- */
function applyLive(d) {
  const c = d.counts || {}
  if (d.updated) $('#updated').textContent = `Straight from his YouTube channel. Checked ${ago(d.updated)}.`
  roll($('#yt-views'), short(c.youtubeViews || 25e9)); roll($('#tt-likes'), short(c.tiktokLikes || 1.4e9))
  $('#tt-de').textContent = short(c.tiktokDe || 7e6)
  let total = 0
  for (const p of platforms) { const n = c[p.key] || p.n * 1e6; total += n; if (c[p.key]) { const b = $(`#apps [data-key="${p.key}"]`); roll(b, short(n)); b.closest('a').style.setProperty('--s', Math.sqrt(n / 1e6).toFixed(2)) } }
  if (c.tiktok) $('#hero-count').textContent = short(c.tiktok).replace('M', '')
  if ($('#total')) $('#total').textContent = Math.floor(total / 1e6)
  // the trip is only "right now" while his newest tagged posts are still from Sri Lanka
  const here = d.place?.flag === 'LK' && Date.now() - new Date(d.place.date) < 10 * 864e5
  if (!here && $('#lanka-title').textContent.includes('right now')) { $('#lanka-title').textContent = 'His Sri Lanka trip'; $('#hero-where').textContent = 'Follow his Sri Lanka trip' }
  const ids = d.latest.map(v => v.id).join()
  if (d.latest.length && $('#latest-row').dataset.ids !== ids) {
    $('#latest-row').dataset.ids = ids
    $('#latest-row').replaceChildren(...d.latest.slice(0, 12).map(v => clip({ ...v, yt: true, views: short(v.views), date: ago(v.date), url: `https://www.youtube.com/${v.short ? 'shorts/' : 'watch?v='}${v.id}` })))
  }
  $('#latest').hidden = !d.latest.length
  $('#news-list').innerHTML = d.news.slice(0, 7).map(n => `<li><a href="${esc(n.url)}" target="_blank" rel="noopener"><strong${n.lang === 'de' ? ' lang="de"' : ''}>${esc(n.title)}</strong><span>${esc(n.source)}, ${ago(n.date)}${n.lang === 'de' ? ', in German' : ''}</span></a></li>`).join('')
}
applyLive(live)
setInterval(() => document.hidden || fetch('./live.json', { cache: 'no-store' }).then(r => r.json()).then(applyLive).catch(() => {}), 10 * 60e3)

/* ---------- scene ---------- */
const fx = createScene({ onReady: intro, onTier: n => document.documentElement.classList.toggle('lite', n >= 2) })
gsap.ticker.add(t => { lenis?.raf(t * 1000); fx.tick(performance.now()) })
gsap.ticker.lagSmoothing(0)
lenis?.on('scroll', ScrollTrigger.update)

let introP = 1, heroP = 0
const setHero = () => fx.state.hero = Math.max(introP, heroP)
function intro() {
  if (still) { introP = 0; setHero(); $('#island').classList.remove('boot'); return }
  const o = { p: 1 }
  gsap.to(o, { p: 0, duration: 2.9, delay: .15, ease: 'power2.inOut', onUpdate() { introP = o.p; setHero() } })
  gsap.delayedCall(1.3, () => $('#island').classList.remove('boot'))
  gsap.from('.hero-copy > *, .hint', { autoAlpha: 0, y: 26, filter: 'blur(10px)', duration: 1.1, stagger: .1, delay: 2, ease: 'expo.out', clearProps: 'all' })
}
$('#island').classList.add('boot')

// progress of a tall section with a sticky child, 0..1
const scrub = (id, fn, end = 'bottom bottom') => ScrollTrigger.create({ trigger: id, start: 'top top', end, onUpdate: s => fn(s.progress), onRefresh: s => fn(s.progress) })
if (!still) {
  const narrow = matchMedia('(max-width: 760px)').matches // on phones the powder lasts until Sri Lanka rises into it
  scrub('#top', p => { heroP = clamp(0, 1, p * 1.04); setHero(); gsap.set('.hero-copy, .hint', { opacity: 1 - p * 3.4, y: -p * 160, pointerEvents: p > .2 ? 'none' : '' }) }, narrow ? 'bottom 40%' : undefined)
  ScrollTrigger.create({ trigger: '#outro', start: 'top 70%', end: 'bottom bottom', onUpdate: s => fx.state.outro = 1 - s.progress, onRefresh: s => fx.state.outro = 1 - s.progress })
} else fx.state.outro = 0

/* ---------- headings settle out of powder ---------- */
// split each heading only as it arrives: letters waiting off screen would be dozens of layers carried through every frame
if (!still) document.fonts.ready.then(() => $$('[data-powder]').forEach(el => {
  el.style.opacity = 0
  ScrollTrigger.create({ trigger: el, start: 'top 82%', once: true, onEnter() {
    const slow = lite(), s = new SplitText(el, slow ? { type: 'words', wordsClass: 'ch' } : { type: 'words,chars', charsClass: 'ch' })
    el.style.opacity = ''
    gsap.from(slow ? s.words : s.chars, {
      opacity: 0, ...(slow || !fine ? {} : { filter: 'blur(16px)' }), x: () => gsap.utils.random(-70, 110), y: () => gsap.utils.random(-90, 60), rotation: () => gsap.utils.random(-50, 50), scale: () => gsap.utils.random(.4, 1.9),
      duration: 1.25, ease: 'expo.out', stagger: { each: slow ? .06 : .018, from: 'random' }, onComplete: () => s.revert(),
    })
  } })
}))

/* ---------- iOS-style rolling digits ---------- */
function roll(el, text) {
  if (el.dataset.v === text) return
  const old = el.dataset.v || ''; el.dataset.v = text
  if (still) { el.textContent = text; return }
  el.replaceChildren(...[...text].map((c, i) => {
    const s = document.createElement('span'); s.className = 'roll'; s.textContent = c
    const was = old[old.length - text.length + i] ?? old[i]
    if (was !== c) {
      s.animate([{ transform: 'translateY(.55em) scale(.6)', opacity: 0, filter: soft(9) }, { transform: 'none', opacity: 1, filter: soft(0) }], { duration: 520, delay: i * 34, easing: 'cubic-bezier(.2,1.3,.3,1)', fill: 'backwards' })
      if (was) {
        const g = document.createElement('span'); g.textContent = was; g.setAttribute('aria-hidden', 'true'); g.style.cssText = 'position:absolute;left:0;top:0'
        s.append(g); g.animate([{ opacity: 1 }, { transform: 'translateY(-.55em) scale(.6)', opacity: 0, filter: soft(9) }], { duration: 340, delay: i * 34, fill: 'both' }).finished.then(() => g.remove(), () => {})
      }
    }
    return s
  }))
}

/* ---------- video playback: only what is on screen ---------- */
// starting a decoder can block the graphics chip for a few frames, so wait until the page is at rest and start one at a time
const queue = new Set()
const start = v => v.play().then(() => v.classList.add('on')).catch(() => {})
const play = v => { queue.add(v) }
const stop = v => { queue.delete(v); v.pause(); v.classList.remove('on') }
let rest = 0, wasY = 0
if (!still) setInterval(() => { rest = Math.abs(scrollY - wasY) > 3 ? 0 : rest + 1; wasY = scrollY; if (rest < 2 || !queue.size) return; const [v] = queue; queue.delete(v); start(v) }, 90)
// four clips decoding at once is heavy, so on slower machines they play on hover instead
const seen = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && !still && fx.tier < 1 ? play(e.target) : stop(e.target)), { threshold: .5 })
$$('#trip-row .clip').forEach(c => { const v = $('video', c); seen.observe(v); c.onpointerenter = () => still || play(v); c.onpointerleave = () => fx.tier && stop(v) })
const compareVideo = $('.frame video')
new IntersectionObserver(([e]) => { compareVideo.vis = e.isIntersecting; e.isIntersecting && !still ? play(compareVideo) : stop(compareVideo) }, { threshold: .3 }).observe($('.frame'))

/* ---------- sri lanka: map route and card deck ---------- */
{
  const cards = $$('#deck .clip'), pins = $$('#map .pin'), route = $('#map .route'), perch = $('#map [data-perch]'), info = $('#stop-info')
  gsap.set(route, { strokeDasharray: '1 1', strokeDashoffset: 1 })
  let cur = -1
  const pick = i => {
    if (i === cur) return
    const dir = i > cur ? 1 : -1, first = cur < 0; cur = i
    const s = stops[i], el = document.createElement('div')
    el.innerHTML = `<strong>${s.city}, ${s.date}</strong><p>${s.text}</p>`
    const prev = [...info.children]
    info.append(el)
    prev.forEach(o => gsap.to(o, { opacity: 0, y: -26 * dir, filter: soft(8), duration: .3, overwrite: true, onComplete: () => o.remove() }))
    if (!still) gsap.from(el, { opacity: 0, y: 30 * dir, filter: soft(8), duration: .7, delay: first ? 0 : .12, ease: 'expo.out' })
    pins.forEach((p, k) => p.classList.toggle('on', k === i))
    cards.forEach((c, k) => { c.inert = k !== i; k === i && near ? play($('video', c)) : stop($('video', c)) })
    if (!first) { const r = $('#deck').getBoundingClientRect(); fx.burst(r.left + r.width / 2, r.top + r.height * .55, 520, 900, 1) }
  }
  let near = false
  new IntersectionObserver(([e]) => { near = e.isIntersecting; const v = cards[Math.max(cur, 0)]?.querySelector('video'); v && (near && !still ? play(v) : stop(v)) }).observe($('#deck'))
  let mapBox
  const measureMap = () => { const s = $('#map svg').getBoundingClientRect(), b = $('#map').getBoundingClientRect(); return { left: s.left - b.left, top: s.top - b.top, k: s.height / 545 } }
  addEventListener('resize', () => mapBox = null)
  const n = stops.length
  scrub('#lanka', p => {
    const t = clamp(0, n - 1, p * (n + .3) - .65) // dwell on the first and last stop
    const e = Math.floor(t) + gsap.parseEase('power2.inOut')(t % 1)
    pick(Math.round(e))
    gsap.set(route, { strokeDashoffset: 1 - [0, .3, 1][Math.floor(e)] - ([.3, .7, 0][Math.floor(e)]) * (e % 1) })
    cards.forEach((c, i) => {
      const d = i - e // >0 waiting underneath, <0 dealt away
      gsap.set(c, d >= 0
        ? { zIndex: 10 - i, x: d * 26, y: -d * 20, z: -d * 130, rotation: d * 4, rotationY: 0, opacity: d > 2.6 ? 0 : 1 }
        : { zIndex: 20 - i, x: d * innerWidth * .62, y: d * -70, z: -d * 260, rotation: d * 26, rotationY: d * -58, opacity: clamp(0, 1, 1.5 + d * 1.6) })
    })
    const c = stops[Math.round(e)], { left, top, k } = mapBox ??= measureMap()
    perch.style.left = left + (c.x + 8) * k + 'px'; perch.style.top = top + (c.y - 22) * k + 'px'
  })
  if (still) pick(0)
}

/* ---------- tricks: drag to reveal ---------- */
{
  const frame = $('.frame'), range = $('input', frame), final = $('.final', frame), btns = $$('#trick-list button')
  const setX = v => { range.value = v; frame.style.setProperty('--x', v + '%'); frame.style.setProperty('--l', v > 32 ? 1 : 0); frame.style.setProperty('--r', v < 72 ? 1 : 0) }
  range.addEventListener('input', () => { gsap.killTweensOf(range); setX(+range.value) })
  // a native range jumps to the pointer; follow it from anywhere in the frame
  const sweep = (seq = [100, 22, 50]) => { if (still) return setX(50); const o = { v: seq[0] }; setX(o.v); gsap.killTweensOf(range); gsap.timeline({ onUpdate() { if (range.matches(':active')) { this.kill(); return } setX(o.v) } }).to(o, { v: seq[1], duration: 1.1, ease: 'power3.inOut', delay: .35 }).to(o, { v: seq[2], duration: 1, ease: 'elastic.out(1,.7)' }) }
  const load = t => { final.src = media(t.id + '-final.jpg'); final.alt = `Final photo: ${t.name}`; compareVideo.poster = media(t.id + '.jpg'); compareVideo.src = media(t.id + '.mp4'); if (compareVideo.vis && !still) play(compareVideo) }
  let cur = 0
  const choose = i => {
    if (i === cur) return
    const dir = i > cur ? 1 : -1; cur = i
    btns.forEach((b, k) => { b.setAttribute('aria-checked', k === i); b.tabIndex = k === i ? 0 : -1 })
    if (still) return load(tricks[i])
    const r = frame.getBoundingClientRect()
    fx.burst(r.left + r.width / 2, r.top + r.height / 2, 900, 1150, 2)
    gsap.timeline({ overwrite: true })
      .to(frame, { rotationY: 90 * dir, scale: .82, duration: .26, ease: 'power2.in' })
      .add(() => load(tricks[i])).set(frame, { rotationY: -90 * dir })
      .to(frame, { rotationY: 0, scale: 1, duration: .95, ease: 'elastic.out(1,.72)' })
      .add(() => sweep(), '<.1')
  }
  btns.forEach((b, i) => b.addEventListener('click', () => choose(i)))
  $('#trick-list').addEventListener('keydown', e => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return
    e.preventDefault(); const i = (cur + d + btns.length) % btns.length; choose(i); btns[i].focus({ preventScroll: true })
  })
  load(tricks[0]); setX(50)
  ScrollTrigger.create({ trigger: frame, start: 'top 55%', once: true, onEnter: () => sweep() })
}

/* ---------- cover flow ---------- */
{
  const flow = $('#flow'), items = $$('#flow li'), cards = items.map(l => $('.clip', l))
  let cur = -1, moved = false, visible = false
  const lay = () => {
    const mid = flow.scrollLeft + flow.clientWidth / 2, w = items[0].offsetWidth, cw = cards[0].offsetWidth
    let best = 0, bd = 1e9
    items.forEach((li, i) => {
      const o = (li.offsetLeft + w / 2 - mid) / w, c = clamp(-1, 1, o), a = Math.abs(o)
      if (a < bd) { bd = a; best = i }
      li.style.zIndex = 50 - Math.round(a * 2)
      cards[i].style.transform = `perspective(1100px) translateX(${c * cw * .36}px) translateZ(${-Math.min(a, 1) * 190 - Math.max(0, a - 1) * 40}px) rotateY(${-c * 62}deg)`
    })
    if (best !== cur) {
      cur = best
      roll($('#flow-views'), watched[cur].views)
      const t = $('#flow-title'); t.innerHTML = `${watched[cur].title}<br>${watched[cur].date}`
      if (!still) t.animate([{ opacity: 0, filter: soft(6) }, { opacity: 1, filter: soft(0) }], 350)
      $('#flow-prev').disabled = cur === 0; $('#flow-next').disabled = cur === items.length - 1
      cards.forEach((c, i) => { c.tabIndex = i === cur ? 0 : -1; i === cur && visible && !still ? play($('video', c)) : stop($('video', c)) })
    }
  }
  const to = i => { const li = items[clamp(0, items.length - 1, i)]; flow.scrollTo({ left: li.offsetLeft + li.offsetWidth / 2 - flow.clientWidth / 2, behavior: still ? 'auto' : 'smooth' }) }
  flow.addEventListener('scroll', lay, { passive: true }); addEventListener('resize', lay)
  $('#flow-prev').onclick = () => to(cur - 1); $('#flow-next').onclick = () => to(cur + 1)
  flow.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); to(cur + d) } })
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible && !still ? play($('video', cards[Math.max(cur, 0)])) : cards.forEach(c => stop($('video', c))) }, { threshold: .4 }).observe(flow)
  // mouse drag with a flick; touch already gets native momentum
  let down = null
  flow.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { down = { x: e.clientX, s: flow.scrollLeft, v: 0, l: e.clientX }; moved = false } })
  addEventListener('pointermove', e => { if (!down) return; const d = e.clientX - down.x; if (Math.abs(d) > 6) { moved = true; flow.classList.add('drag') } if (moved) { down.v = .7 * down.v + .3 * (e.clientX - down.l); down.l = e.clientX; flow.scrollLeft = down.s - d } })
  addEventListener('pointerup', () => { if (!down) return; const v = down.v, w = items[0].offsetWidth; down = null; if (moved) { const i = Math.round((flow.scrollLeft - v * 9) / w); to(i); setTimeout(() => flow.classList.remove('drag'), 520) } })
  cards.forEach((c, i) => c.addEventListener('click', e => { if (moved || i !== cur) { e.stopImmediatePropagation(); if (!moved) to(i) } moved = false }, true))
  const centre = () => { const li = items[4]; flow.scrollLeft = li.offsetLeft + li.offsetWidth / 2 - flow.clientWidth / 2; lay() }
  centre(); document.fonts.ready.then(centre)
  if (!still) gsap.from(cards, { opacity: 0, duration: .8, stagger: .05, scrollTrigger: { trigger: flow, start: 'top 80%' } })
}

/* ---------- the years: fly through time ---------- */
{
  const li = $$('#tunnel li'), yr = $('#year'), n = li.length
  const side = [-1, .9, 1, -1, .8, -.9, 0, 1]
  let last = -1
  const lay = p => {
    const at = p * (n - .2) - .4, narrow = innerWidth < 760
    li.forEach((el, i) => {
      // ease around each stop so every card gets a moment to be read
      const raw = i - at, d = Math.sign(raw) * Math.pow(Math.abs(raw), 1.7) * (Math.abs(raw) < 1 ? 1 : .9)
      const z = -d * 1050
      const o = z > 0 ? clamp(0, 1, 1 - z / (narrow ? 190 : 430)) : clamp(0, 1, narrow ? 1.1 + z / 560 : 1.25 + z / 1500) // no blur on phones, so the next card stays hidden until this one has gone
      el.style.visibility = o > .01 && z < 820 ? 'visible' : 'hidden'
      el.style.opacity = o; el.style.zIndex = 100 - i
      el.style.filter = fine && !lite() && o > .01 && Math.abs(d) > .12 ? `blur(${Math.min(8, Math.round(Math.abs(d) * 5) * 2)}px)` : 'none'
      el.style.transform = `translate3d(${narrow ? 0 : side[i] * innerWidth * .2}px, ${Math.sin(i * 2) * innerHeight * .03}px, ${z}px) rotateY(${narrow ? 0 : -side[i] * 9}deg)`
    })
    const i = clamp(0, n - 1, Math.round(at))
    if (i !== last) { if (last >= 0 && years[i].year !== years[last].year) fx.burst(innerWidth / 2, innerHeight / 2, 420, 1300, 4); last = i; roll(yr, String(years[i].year)) }
  }
  if (still) { // no tunnel: a plain readable list
    $('#years').style.height = 'auto'; $('#years .stick').style.cssText = 'position:static;height:auto;display:block;padding:20vh var(--pad)'
    $('#tunnel').style.cssText = 'position:static;display:grid;gap:56px'; yr.remove(); $$('#tunnel li').forEach(l => l.style.cssText = 'position:static;margin:0'); $$('#tunnel .in').forEach(l => l.style.transform = 'none')
  } else scrub('#years', lay)
}

/* ---------- app icons ---------- */
if (!still) gsap.from('#apps .ico', { scale: 0, duration: 1.3, ease: 'elastic.out(1,.6)', stagger: .09, scrollTrigger: { trigger: '#apps', start: 'top 82%', onEnter: () => $$('#apps .ico').forEach((e, i) => { const r = e.getBoundingClientRect(); gsap.delayedCall(i * .09, () => fx.burst(r.left + r.width / 2, r.top + r.height / 2, 130, 640, 0)) }) } })

/* ---------- island ---------- */
{
  const isl = $('#island'), label = $('#island-label'), menu = $('#island-menu'), links = $$('a', menu), secs = $$('main > section')
  const open = v => { isl.classList.toggle('open', v); $('#island-toggle').setAttribute('aria-expanded', v); menu.inert = !v }
  $('#island-toggle').onclick = () => open(!isl.classList.contains('open'))
  addEventListener('pointerdown', e => { if (!isl.contains(e.target)) open(false) })
  addEventListener('keydown', e => { if (e.key === 'Escape' && isl.classList.contains('open')) { open(false); $('#island-toggle').focus() } })
  let now = 'Younes Zarou'
  const ring = $('#island-ring')
  const update = () => {
    const h = document.documentElement.scrollHeight - innerHeight
    const y = scrollY, H = innerHeight
    let s = secs[0]
    for (const x of secs) { const b = fx.boxOf[x.id]; if (b.top - y < H * .5) s = x; x.toggleAttribute('data-asleep', !(b.top - y < H * .55 && b.bottom - y > H * .4)) }
    ring.style.setProperty('--p', h ? (y / h).toFixed(2) : 0)
    if (s.dataset.label !== now) {
      now = s.dataset.label; label.classList.add('swap')
      setTimeout(() => { label.textContent = now; label.classList.remove('swap') }, still ? 0 : 190)
      links.forEach(a => a.textContent === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))
    }
  }
  // short confirmations live in the island too
  let back
  window.addEventListener('island', e => { open(false); clearTimeout(back); label.classList.add('swap'); isl.classList.add('note'); setTimeout(() => { label.textContent = e.detail; label.classList.remove('swap') }, 160); back = setTimeout(() => { label.textContent = now; isl.classList.remove('note') }, 2200) })
  addEventListener('scroll', update, { passive: true }); update()
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); open(false); goto($(a.getAttribute('href'))) }))
}

/* ---------- player: opens out of the card like an iOS app, drag down to close ---------- */
{
  const box = $('#player'), phone = $('.phone', box), veil = $('.veil', box), vid = $('video', phone), bar = $('.bar i', box), main = $('main')
  let from = null, frame = null
  const radius = c => parseFloat(getComputedStyle(c).borderRadius) || 26
  const delta = () => { // where the source card sits, relative to the open player
    const a = from.getBoundingClientRect(), w = phone.offsetWidth, h = phone.offsetHeight
    return { x: a.left + a.width / 2 - innerWidth / 2, y: a.top + a.height / 2 - innerHeight / 2, scale: a.width / w, borderRadius: radius(from) * w / a.width, h }
  }
  const open = b => {
    from = b; const d = b.data
    $('.t', box).textContent = d.title; $('.d', box).textContent = `${d.views} views, ${d.date}`; $('.meta a', box).href = d.url
    $('.meta a', box).textContent = d.yt ? 'Open on YouTube' : 'Watch with sound on TikTok'
    box.classList.toggle('yt', !!d.yt)
    if (d.yt) { vid.poster = $('img', b).src; frame = document.createElement('iframe'); frame.allow = 'autoplay; encrypted-media; picture-in-picture'; frame.title = d.title; frame.src = `https://www.youtube-nocookie.com/embed/${d.id}?autoplay=1&playsinline=1&rel=0&loop=1&playlist=${d.id}`; vid.after(frame) }
    else { vid.poster = media(d.id + '.jpg'); vid.src = media(d.id + '.mp4'); vid.currentTime = $('video', b).currentTime || 0; vid.play().catch(() => {}) }
    box.hidden = false; lenis?.stop(); main.inert = true
    const r = b.getBoundingClientRect(); fx.burst(r.left + r.width / 2, r.top + r.height / 2, 500, 1000, 3)
    const s = delta(); b.style.visibility = 'hidden'
    if (still) gsap.set([phone, veil], { clearProps: 'all' })
    else {
      gsap.killTweensOf([phone, veil, '.phone > :not(video)'])
      gsap.fromTo(phone, { x: s.x, y: s.y, scale: s.scale, borderRadius: s.borderRadius }, { x: 0, y: 0, scale: 1, borderRadius: 44, duration: .85, ease: 'elastic.out(1,.86)' })
      gsap.fromTo(veil, { opacity: 0 }, { opacity: 1, duration: .4 })
      gsap.fromTo('.phone > :not(video)', { opacity: 0 }, { opacity: 1, duration: .35, delay: .28 })
    }
    $('.close', box).focus({ preventScroll: true })
  }
  const close = () => {
    if (box.hidden || !from) return
    frame?.remove(); frame = null
    const b = from, s = delta(), done = () => { box.hidden = true; b.style.visibility = ''; vid.pause(); vid.removeAttribute('src'); vid.load(); main.inert = false; lenis?.start(); b.focus({ preventScroll: true }); from = null }
    if (still) return done()
    gsap.killTweensOf([phone, veil, '.phone > :not(video)'])
    gsap.to('.phone > :not(video)', { opacity: 0, duration: .15 })
    gsap.to(veil, { opacity: 0, duration: .4 })
    gsap.to(phone, { x: s.x, y: s.y, scale: s.scale, borderRadius: s.borderRadius, duration: .48, ease: 'power3.inOut', onComplete: done })
  }
  document.addEventListener('click', e => { const b = e.target.closest('.clip'); if (b) open(b) })
  $('.close', box).onclick = close; veil.onclick = close
  addEventListener('keydown', e => {
    if (box.hidden) return
    if (e.key === 'Escape') close()
    if (e.key === 'Tab') { const f = [$('.close', box), $('.meta a', box)]; e.preventDefault(); f[document.activeElement === f[0] ? 1 : 0].focus() }
  })
  vid.ontimeupdate = () => bar.style.transform = `scaleX(${vid.currentTime / (vid.duration || 1)})`
  let y0 = null, t0
  phone.addEventListener('pointerdown', e => { if (e.target.closest('a,button')) return; y0 = [e.clientX, e.clientY]; t0 = performance.now(); phone.setPointerCapture(e.pointerId); gsap.killTweensOf(phone) })
  phone.addEventListener('pointermove', e => { if (!y0) return; const dx = e.clientX - y0[0], dy = e.clientY - y0[1], k = clamp(0, 1, dy / 500); gsap.set(phone, { x: dx * .6, y: dy > 0 ? dy : dy * .25, scale: 1 - k * .35 }); gsap.set(veil, { opacity: 1 - k * .7 }) })
  const up = e => {
    if (!y0) return
    const dy = e.clientY - y0[1], v = dy / (performance.now() - t0), tap = Math.hypot(e.clientX - y0[0], dy) < 6; y0 = null
    if (tap) { vid.paused ? vid.play() : vid.pause() }
    if (dy > 130 || (v > .6 && dy > 40)) close()
    else { gsap.to(phone, { x: 0, y: 0, scale: 1, duration: .7, ease: 'elastic.out(1,.75)' }); gsap.to(veil, { opacity: 1, duration: .3 }) }
  }
  phone.addEventListener('pointerup', up); phone.addEventListener('pointercancel', up)
}

/* ---------- copy the address ---------- */
$('#copy').onclick = async e => {
  const ok = await navigator.clipboard.writeText('totally@atlasgames.de').then(() => true, () => false)
  dispatchEvent(new CustomEvent('island', { detail: ok ? 'Address copied' : 'Select it to copy' }))
  const r = e.target.getBoundingClientRect(); if (ok) fx.burst(r.left + r.width / 2, r.top + r.height / 2, 260, 520, 0)
}

/* ---------- throw powder ---------- */
const inkOf = () => ({ top: 0, outro: 0, follow: 0, lanka: 1, trip: 1, tricks: 2, watched: 3, latest: 3, years: 4, beyond: 2 })[$$('main > section').findLast(s => s.getBoundingClientRect().top < innerHeight * .5)?.id] ?? 0
addEventListener('click', e => { if (e.detail && !e.target.closest('a,button,input,.phone,#player')) fx.burst(e.clientX, e.clientY, 620, 760, inkOf()) })
if (fine) { let lx = 0, ly = 0, lt = 0
  addEventListener('pointermove', e => {
    const n = performance.now(), dx = e.clientX - lx, dy = e.clientY - ly, d = Math.hypot(dx, dy)
    if (n - lt > 24 && d > 14 && d < 400) { fx.burst(e.clientX, e.clientY, Math.min(16, d / 5 | 0), 70, inkOf(), dx * 4, dy * 4); lt = n; lx = e.clientX; ly = e.clientY }
    else if (d >= 400) { lx = e.clientX; ly = e.clientY }
  }, { passive: true }) }

document.fonts.ready.then(() => ScrollTrigger.refresh())
if (location.hash && $(location.hash)) requestAnimationFrame(() => goto($(location.hash), true))
if (import.meta.env.DEV) window.__site = { fx, lenis, ScrollTrigger }
