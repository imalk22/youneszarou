// Refreshes public/live.json: follower counts, newest videos and press coverage.
// Needs no keys. A source that fails or returns nonsense keeps its previous value.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const FILE = fileURLToPath(new URL('../public/live.json', import.meta.url))
const CHANNEL = 'UClR74BSOFXxMOKtuaaPu91Q'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'

const get = async url => {
  const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'en' }, signal: AbortSignal.timeout(25000) })
  if (!r.ok) throw new Error(`${r.status} ${url}`)
  return r.text()
}
const unescape = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, '&')
const tag = (x, t) => unescape(x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? '').trim()

/** Accept a new count only if it is a sane number that hasn't collapsed since last time. */
export const saneCount = (next, prev) => Number.isFinite(next) && next > 0 && (!prev || next > prev * .7) ? next : prev
export const parseShort = s => { const m = String(s).match(/([\d.,]+)\s*([KMB]?)/); return m ? +m[1].replace(/,/g, '') * { '': 1, K: 1e3, M: 1e6, B: 1e9 }[m[2]] : NaN }
/** Two-letter country of the first flag emoji in a title, or null. */
export const flagOf = s => { const m = s.match(/[\u{1F1E6}-\u{1F1FF}]{2}/u); return m ? [...m[0]].map(c => String.fromCharCode(c.codePointAt(0) - 0x1F1E6 + 65)).join('') : null }
export const cleanTitle = s => s.replace(/#[\p{L}\p{N}_]+/gu, '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim() || 'New video'

const SKIP = /verm[öo]gen|net worth|freundin|girlfriend|liebe dich|steckbrief|top-earning|imdb|polizei|police|detain|arrest|festgenommen/i
/** Google shows each country different stories, so add to what we have instead of replacing it. Drops repeats, gossip, police stories and anything over a year old. */
export const mergeNews = (next, prev, now = Date.now()) => {
  const seen = new Set()
  return [...next, ...prev]
    .filter(n => /zarou|bianco/i.test(n.title) && !SKIP.test(n.title + n.source) && n.url.startsWith('https://') && now - new Date(n.date) < 366 * 864e5)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter(n => { const k = n.title.toLowerCase().replace(/[^a-z]/g, '').slice(0, 44); return !seen.has(k) && seen.add(k) }).slice(0, 10)
}

const tiktok = async name => {
  const h = await get(`https://www.tiktok.com/@${name}`)
  return { followers: +h.match(/"followerCount":(\d+)/)?.[1], likes: +h.match(/"heartCount":(\d+)/)?.[1] }
}
const youtube = async () => {
  const h = await get('https://www.youtube.com/@YounesZarou/about')
  return { subs: parseShort(h.match(/"subscriberCountText":"([^"]+)"/)?.[1]), views: parseShort(h.match(/"viewCountText":"([^"]+)"/)?.[1]) }
}
const videos = async () => {
  const x = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`)
  return x.split('<entry>').slice(1).map(e => ({
    id: tag(e, 'yt:videoId'), raw: tag(e, 'title'), title: cleanTitle(tag(e, 'title')), date: tag(e, 'published'),
    views: +e.match(/views="(\d+)"/)?.[1] || 0, short: e.includes('/shorts/'),
  })).filter(v => /^[\w-]{11}$/.test(v.id))
}
const news = async () => {
  const feeds = await Promise.allSettled(['hl=de&gl=DE&ceid=DE:de', 'hl=en-IN&gl=IN&ceid=IN:en', 'hl=en&gl=GB&ceid=GB:en'].map(q => get(`https://news.google.com/rss/search?q=%22Younes+Zarou%22&${q}`)))
  return feeds.flatMap((f, k) => f.status !== 'fulfilled' ? [] : f.value.split('<item>').slice(1).map(i => {
    const source = tag(i, 'source'), title = tag(i, 'title')
    return { title: title.endsWith(' - ' + source) ? title.slice(0, -source.length - 3) : title, source, date: new Date(tag(i, 'pubDate')).toISOString(), url: tag(i, 'link'), lang: k ? 'en' : 'de' }
  }))
}

export async function update(log = console.log) {
  const old = await readFile(FILE, 'utf8').then(JSON.parse).catch(() => ({ counts: {}, latest: [], news: [] }))
  const names = ['tiktok', 'tiktok-de', 'youtube', 'videos', 'news']
  const res = await Promise.allSettled([tiktok('youneszarou'), tiktok('youneszar'), youtube(), videos(), news()])
  const [tt, de, yt, vids, press] = res.map(r => r.status === 'fulfilled' ? r.value : null)
  const c = old.counts, counts = {
    tiktok: saneCount(tt?.followers, c.tiktok), tiktokLikes: saneCount(tt?.likes, c.tiktokLikes), tiktokDe: saneCount(de?.followers, c.tiktokDe),
    youtube: saneCount(yt?.subs, c.youtube), youtubeViews: saneCount(yt?.views, c.youtubeViews),
  }
  const flagged = vids?.find(v => flagOf(v.raw))
  const live = {
    updated: new Date().toISOString(), counts,
    place: flagged ? { flag: flagOf(flagged.raw), date: flagged.date } : old.place,
    latest: vids?.length ? vids.map(({ raw, ...v }) => v) : old.latest,
    news: mergeNews(press ?? [], old.news),
  }
  await writeFile(FILE + '.tmp', JSON.stringify(live, null, 1)); await rename(FILE + '.tmp', FILE) // never leaves a half-written file
  log(`live.json updated (${names.map((n, i) => `${n}: ${res[i].status === 'fulfilled' ? 'ok' : 'kept old, ' + res[i].reason.message}`).join('; ')})`)
  return live
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await update()
