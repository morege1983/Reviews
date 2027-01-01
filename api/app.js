const blob = require('@vercel/blob')
const crypto = require('crypto')

const CATS = ['Electronics', 'Clothing', 'Home', 'Beauty', 'Food', 'Sports', 'Other']
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex')
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex')
const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)))
const sign = s => crypto.createHmac('sha256', process.env.BLOB_READ_WRITE_TOKEN).update(s).digest('hex')

class Bad extends Error { constructor(m, s = 400) { super(m); this.s = s } }
const str = (v, max) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, max)
const tries = new Map()
function limit(k, n) {
  const now = Date.now(), t = (tries.get(k) || []).filter(x => now - x < 900000)
  if (t.length >= n) throw new Bad('Too many tries. Please wait a bit and try again.', 429)
  tries.set(k, [...t, now])
}

const DB = 'db.bin'
const read = async (p, useCache) => {
  const r = await blob.get(p, { access: 'private', useCache })
  return r && { buf: Buffer.from(await new Response(r.stream).arrayBuffer()), etag: r.blob.etag }
}
async function load() {
  const r = await read(DB, false)
  const db = r ? JSON.parse(r.buf) : { users: [], reviews: [], feedback: [] }
  db.users = db.users || []; db.reviews = db.reviews || []; db.feedback = db.feedback || []
  return r ? { db, etag: r.etag.replace(/^W\//, '') } : { db, etag: null }
}
async function update(fn) {
  for (let i = 0; i < 5; i++) {
    const cur = await load(), out = fn(cur.db)
    try {
      await blob.put(DB, Buffer.from(JSON.stringify(cur.db)), { access: 'private', contentType: 'application/octet-stream', addRandomSuffix: false, allowOverwrite: !!cur.etag, ...(cur.etag ? { ifMatch: cur.etag } : {}) })
      return out
    } catch (e) {
      if (cur.etag && !(e instanceof blob.BlobPreconditionFailedError)) throw e
      await new Promise(r => setTimeout(r, 150 * (i + 1)))
    }
  }
  throw new Bad('Busy right now. Please try again.', 503)
}
const view = (db, { reports, ...r }) => ({ ...r, name: (db.users.find(u => u.id === r.uid) || {}).name || 'User' })
const login = (res, u) => {
  const v = u.id + '.' + (Date.now() + 5184000000)
  res.setHeader('Set-Cookie', `sr=${v}.${sign(v + u.pw)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=5184000`)
}
const sendImg = (res, type, buf) => {
  res.setHeader('Content-Type', type); res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800')
  return res.status(200).send(buf)
}
let iconBuf
function icon() {
  if (iconBuf) return iconBuf
  const zlib = require('zlib'), N = 256, raw = Buffer.alloc(N * (N * 3 + 1))
  const rr = (x, y, cx, cy, w, h, r) => { const dx = Math.abs(x - cx) - w + r, dy = Math.abs(y - cy) - h + r; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r }
  const V = [0, 1, 2, 3, 4, 5].map(i => [38 * Math.cos((i * 60 - 90) * Math.PI / 180), 38 * Math.sin((i * 60 - 90) * Math.PI / 180)])
  const px = (x, y) => {
    const d = rr(x, y, 256, 262, 172, 128, 58)
    if (Math.abs(d) < 11 || (d > 0 && rr(x, y, 178, 128, 42, 20, 14) < 0)) return [255, 255, 255]
    const u = x - 256, v = y - 262
    if (Math.hypot(u, v) < 98) {
      let inside = true
      for (let i = 0; i < 6; i++) {
        const [ax, ay] = V[i], [bx, by] = V[(i + 1) % 6], ex = (bx - ax) / 38, ey = (by - ay) / 38
        const along = (u - ax) * ex + (v - ay) * ey, side = (u - ax) * ey - (v - ay) * ex
        if (side > 0) inside = false
        if (along > 0 && Math.abs(side) < 5) return [22, 22, 22]
      }
      if (!inside) { const t = Math.min(1, Math.max(0, (u + v + 196) / 392)); return [246 - 45 * t, 220 - 71 * t, 156 - 93 * t] }
    }
    return [22, 22, 22]
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const s = [0, 0, 0]
    for (const [a, b] of [[.5, .5], [1.5, .5], [.5, 1.5], [1.5, 1.5]]) px(i * 2 + a, j * 2 + b).forEach((c, k) => s[k] += c / 4)
    for (let k = 0; k < 3; k++) raw[j * (N * 3 + 1) + 1 + i * 3 + k] = s[k]
  }
  const T = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0 }
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]); let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(~c >>> 0, b.length + 4); return o }
  const hd = Buffer.alloc(13); hd.writeUInt32BE(N, 0); hd.writeUInt32BE(N, 4); hd[8] = 8; hd[9] = 2
  return iconBuf = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
module.exports = async (req, res) => {
  try {
    const a = req.query.a
    const send = d => { res.setHeader('Cache-Control', 'no-store'); res.status(200).json(d) }
    if (a === 'icon') return sendImg(res, 'image/png', icon())
    if (a === 'photo') {
      const r = await read(`photos/${parseInt(req.query.id) || 0}.jpg`, true)
      return r ? sendImg(res, 'image/jpeg', r.buf) : res.status(404).end()
    }
    const tok = /(?:^|;\s*)sr=(\d+)\.(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie || '')
    if (a === 'me' && !tok) return send({ me: null })
    const { db } = await load()
    let me = tok && db.users.find(u => u.id === +tok[1])
    if (me && (+tok[2] < Date.now() || !same(tok[3], sign(tok[1] + '.' + tok[2] + me.pw)))) me = null
    const need = () => { if (!me) throw new Bad('Please sign in first.', 401) }
    const list = f => db.reviews.filter(f).reverse().map(r => view(db, r))

    if (req.method === 'GET') {
      if (a === 'me') return send({ me: me ? { id: me.id, name: me.name, email: me.email, admin: !!me.admin } : null })
      if (a === 'feed') {
        const s = str(req.query.q, 80).toLowerCase(), c = CATS.includes(req.query.c) ? req.query.c : '', g = new Map()
        for (const r of db.reviews) {
          const p = g.get(r.pkey) || { pkey: r.pkey, sum: 0, n: 0 }
          Object.assign(p, { id: r.id, product: r.product, category: r.category, sum: p.sum + r.rating, n: p.n + 1 })
          if (`${r.product} ${r.body} ${r.category}`.toLowerCase().includes(s)) p.hit = 1
          if (!c || r.category === c) p.cat = 1
          g.delete(r.pkey); g.set(r.pkey, p)
        }
        return send({ items: [...g.values()].filter(p => p.hit && p.cat).reverse().slice(0, 100).map(({ sum, hit, cat, ...p }) => ({ ...p, avg: Math.round(sum / p.n * 10) / 10 })) })
      }
      if (a === 'product') return send({ items: list(r => r.pkey === str(req.query.k, 80)) })
      need()
      if (a === 'mine') return send({ items: list(r => r.uid === me.id) })
      if (a === 'reports') {
        if (!me.admin) throw new Bad('Admins only.', 403)
        return send({ items: db.reviews.filter(r => r.reports && r.reports.length).reverse().map(r => ({ ...view(db, r), reasons: r.reports.map(x => x.reason) })) })
      }
      throw new Bad('Not found', 404)
    }
    if (req.method !== 'POST' || !String(req.headers['content-type']).includes('application/json')) throw new Bad('Bad request')
    const b = req.body || {}, ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0], id = parseInt(b.id) || 0

    if (a === 'feedback') {
      if (str(b.company, 80)) return send({ ok: true })
      const kind = b.type === 'bug' || b.type === 'feedback' ? b.type : ''
      const message = String(b.message || '').trim()
      const email = str(b.email, 200).toLowerCase()
      const page = str(b.page, 300)
      if (!kind) throw new Bad('Pick feedback or a bug report.')
      if (message.length < 8) throw new Bad('Please write a bit more detail.')
      if (message.length > 2000) throw new Bad('Please keep the message under 2000 characters.')
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('Enter a valid email, or leave it blank.')
      limit('fb:' + ip, 5)
      await update(d => {
        d.feedback = d.feedback || []
        d.feedback.push({ id: Date.now(), type: kind, message, email, page, created: new Date().toISOString() })
        if (d.feedback.length > 500) d.feedback = d.feedback.slice(-500)
      })
      return send({ ok: true })
    }
    if (a === 'feedback-admin') {
      limit('fba:' + ip, 10)
      const code = process.env.FEEDBACK_ADMIN_CODE
      if (!code || !same(String(b.code || ''), code)) throw new Bad('That code is not right.', 403)
      return send({ items: [...(db.feedback || [])].reverse() })
    }
    if (a === 'signup' || a === 'signin') {
      const email = str(b.email, 200).toLowerCase(), pw = String(b.password || '').slice(0, 200)
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('Enter a valid email.')
      limit('auth:' + ip, 15)
      if (a === 'signup') {
        const name = str(b.name, 30)
        if (name.length < 2) throw new Bad('Enter a display name.')
        if (pw.length < 8) throw new Bad('Use at least 8 characters for your password.')
        const salt = crypto.randomBytes(16).toString('hex')
        const u = { id: Date.now(), email, name, pw: salt + ':' + hashPw(pw, salt) }
        await update(d => { if (d.users.some(x => x.email === email)) throw new Bad('That email already has an account. Sign in instead.'); d.users.push(u) })
        login(res, u)
      } else {
        const u = db.users.find(x => x.email === email), [salt, h] = u ? u.pw.split(':') : ['x', 'y']
        if (!same(hashPw(pw, salt), h)) throw new Bad('Wrong email or password.', 401)
        login(res, u)
      }
      return send({ ok: true })
    }
    if (a === 'signout') { res.setHeader('Set-Cookie', 'sr=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0'); return send({ ok: true }) }
    need()
    if (a === 'post') {
      const product = str(b.product, 80), rating = parseInt(b.rating), img = Buffer.from(String(b.photo || ''), 'base64')
      if (!product) throw new Bad('Enter the product name.')
      if (!(rating >= 1 && rating <= 5)) throw new Bad('Pick a star rating.')
      if (img.length < 100 || img[0] !== 0xff || img[1] !== 0xd8) throw new Bad('Add a photo first.')
      if (img.length > 1000000) throw new Bad('That photo is too large.')
      if (db.reviews.filter(r => r.uid === me.id && Date.now() - r.id / 10 < 3600000).length >= 15) throw new Bad('Too many posts. Please try again later.', 429)
      const rid = Date.now() * 10 + crypto.randomInt(10), k = product.toLowerCase()
      await blob.put(`photos/${rid}.jpg`, img, { access: 'private', contentType: 'image/jpeg', addRandomSuffix: false })
      await update(d => { d.reviews.push({ id: rid, uid: me.id, product, pkey: k, category: CATS.includes(b.category) ? b.category : 'Other', rating, body: String(b.body || '').trim().slice(0, 1000), created: new Date().toISOString() }) })
      return send({ k })
    }
    if (a === 'claim') {
      limit('claim:' + ip, 5)
      const code = process.env.ADMIN_CODE
      if (!code || !same(str(b.code, 50).toUpperCase(), code)) throw new Bad('That code is not right.', 403)
      await update(d => { d.users.find(u => u.id === me.id).admin = true })
      return send({ ok: true })
    }
    const edit = fn => update(d => { const r = d.reviews.find(x => x.id === id); if (!r) throw new Bad('That review is gone.', 404); fn(d, r) })
    if (a === 'report') {
      const reason = str(b.reason, 300)
      if (!reason) throw new Bad('Tell us what is wrong.')
      limit('rep:' + me.id, 10)
      await edit((d, r) => { r.reports = r.reports || []; if (!r.reports.some(x => x.uid === me.id)) r.reports.push({ uid: me.id, reason }) })
      return send({ ok: true })
    }
    if (a === 'delete') {
      await edit((d, r) => { if (r.uid !== me.id && !me.admin) throw new Bad('Not allowed.', 403); d.reviews = d.reviews.filter(x => x.id !== id) })
      await blob.del(`photos/${id}.jpg`).catch(() => {})
      return send({ ok: true })
    }
    if (a === 'dismiss') {
      if (!me.admin) throw new Bad('Admins only.', 403)
      await edit((d, r) => { delete r.reports })
      return send({ ok: true })
    }
    throw new Bad('Not found', 404)
  } catch (e) {
    if (!e.s) console.error(e)
    res.status(e.s || 500).json({ error: e.s ? e.message : 'Something went wrong. Please try again.' })
  }
}
module.exports.shareInfo = async id => {
  const { db } = await load(), r = db.reviews.find(x => x.id === id)
  if (!r) return null
  const all = db.reviews.filter(x => x.pkey === r.pkey)
  let photo = false
  try { photo = !!(await read(`photos/${r.id}.jpg`, true)) } catch {}
  return { r: view(db, r), n: all.length, avg: all.reduce((s, x) => s + x.rating, 0) / all.length, photo }
}
