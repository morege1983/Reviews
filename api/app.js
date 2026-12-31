const { Pool } = require('pg')
const crypto = require('crypto')

const CATS = ['Electronics', 'Clothing', 'Home', 'Beauty', 'Food', 'Sports', 'Other']
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex')
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex')
const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)))

let pool, ready
function db() {
  if (!pool) {
    const raw = process.env.POSTGRES_URL
    if (!raw) throw new Error('Database is not connected')
    const local = raw.includes('127.0.0.1')
    pool = new Pool({ connectionString: raw.split('?')[0], ssl: local ? false : { rejectUnauthorized: false }, max: local ? 1 : 3, idleTimeoutMillis: local ? 0 : 5000 })
    pool.on('error', () => {})
  }
  return pool
}
const q = (t, p) => db().query(t, p).then(r => r.rows)

const SCHEMA = `
create schema if not exists snapreview;
create table if not exists snapreview.users (
  id serial primary key, email text unique not null, name text not null,
  pw text not null, admin boolean not null default false, created timestamptz default now());
create table if not exists snapreview.sessions (
  token text primary key, uid int references snapreview.users on delete cascade, expires timestamptz not null);
create table if not exists snapreview.reviews (
  id serial primary key, uid int references snapreview.users on delete cascade,
  product text not null, pkey text not null, category text not null,
  rating int not null check (rating between 1 and 5), body text not null default '',
  photo bytea not null, created timestamptz default now());
create index if not exists reviews_pkey on snapreview.reviews (pkey);
create table if not exists snapreview.reports (
  id serial primary key, rid int references snapreview.reviews on delete cascade,
  uid int references snapreview.users on delete cascade, reason text not null,
  open boolean not null default true, created timestamptz default now(), unique (rid, uid));
create table if not exists snapreview.attempts (k text not null, at timestamptz default now());
`
function setup() {
  if (!ready) ready = q('select to_regclass(\'snapreview.attempts\') t').then(r => r[0].t || q(SCHEMA)).catch(e => { ready = null; throw e })
  return ready
}

class Bad extends Error { constructor(m, s = 400) { super(m); this.s = s } }
const str = (v, max) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, max)

async function limit(k, n, mins) {
  const [{ c }] = await q(`select count(*)::int c from snapreview.attempts where k=$1 and at > now() - ($2 || ' minutes')::interval`, [k, String(mins)])
  if (c >= n) throw new Bad('Too many tries. Please wait a bit and try again.', 429)
  await q('insert into snapreview.attempts (k) values ($1)', [k])
}

const COLS = 'r.id, r.uid, r.product, r.pkey, r.category, r.rating, r.body, r.created, u.name'
const FROM = 'from snapreview.reviews r join snapreview.users u on u.id = r.uid'

async function login(res, uid) {
  const t = crypto.randomBytes(32).toString('hex')
  await q(`insert into snapreview.sessions values ($1, $2, now() + interval '60 days')`, [sha(t), uid])
  res.setHeader('Set-Cookie', `sr=${t}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=5184000`)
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
  if (req.query.a === 'icon') {
    res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=604800')
    return res.status(200).send(icon())
  }
  try {
    await setup()
    const a = req.query.a
    const tok = (/(?:^|;\s*)sr=([a-f0-9]{64})/.exec(req.headers.cookie || '') || [])[1]
    const send = d => { res.setHeader('Cache-Control', 'no-store'); res.status(200).json(d) }

    if (req.method === 'GET' && a === 'photo') {
      const [r] = await q('select photo from snapreview.reviews where id=$1', [parseInt(req.query.id) || 0])
      if (!r) return res.status(404).end()
      res.setHeader('Content-Type', 'image/jpeg')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400')
      return res.status(200).send(r.photo)
    }

    const [me] = tok ? await q('select u.id, u.name, u.email, u.admin from snapreview.sessions s join snapreview.users u on u.id=s.uid where s.token=$1 and s.expires>now()', [sha(tok)]) : []
    const need = () => { if (!me) throw new Bad('Please sign in first.', 401) }
    const admin = () => { need(); if (!me.admin) throw new Bad('Admins only.', 403) }

    if (req.method === 'GET') {
      if (a === 'me') return send({ me: me || null })
      if (a === 'feed') {
        const s = '%' + str(req.query.q, 80).replace(/[%_\\]/g, '\\$&') + '%'
        const c = CATS.includes(req.query.c) ? req.query.c : ''
        return send({ items: await q(`select pkey, (array_agg(product order by id desc))[1] product,
          (array_agg(category order by id desc))[1] category, max(id) id, round(avg(rating),1)::float avg, count(*)::int n
          from snapreview.reviews group by pkey
          having bool_or(product ilike $1 or body ilike $1 or category ilike $1) and ($2='' or bool_or(category=$2))
          order by max(id) desc limit 100`, [s, c]) })
      }
      if (a === 'product') return send({ items: await q(`select ${COLS} ${FROM} where r.pkey=$1 order by r.id desc limit 200`, [str(req.query.k, 80)]) })
      if (a === 'mine') { need(); return send({ items: await q(`select ${COLS} ${FROM} where r.uid=$1 order by r.id desc`, [me.id]) }) }
      if (a === 'reports') { admin(); return send({ items: await q(`select ${COLS}, array_agg(p.reason) reasons from snapreview.reports p join snapreview.reviews r on r.id=p.rid join snapreview.users u on u.id=r.uid where p.open group by r.id, u.name order by max(p.id) desc`) }) }
      throw new Bad('Not found', 404)
    }
    if (req.method !== 'POST' || !String(req.headers['content-type']).includes('application/json')) throw new Bad('Bad request')
    const b = req.body || {}
    const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0]
    const id = parseInt(b.id) || 0

    if (a === 'signup' || a === 'signin') {
      const email = str(b.email, 200).toLowerCase(), pw = String(b.password || '').slice(0, 200)
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Bad('Enter a valid email.')
      await limit('auth:' + ip, 20, 15)
      if (a === 'signup') {
        const name = str(b.name, 30)
        if (name.length < 2) throw new Bad('Enter a display name.')
        if (pw.length < 8) throw new Bad('Use at least 8 characters for your password.')
        const salt = crypto.randomBytes(16).toString('hex')
        const [u] = await q('insert into snapreview.users (email,name,pw) values ($1,$2,$3) on conflict (email) do nothing returning id', [email, name, salt + ':' + hashPw(pw, salt)])
        if (!u) throw new Bad('That email already has an account. Sign in instead.')
        await login(res, u.id)
      } else {
        const [u] = await q('select id, pw from snapreview.users where email=$1', [email])
        const [salt, h] = u ? u.pw.split(':') : ['x', 'y']
        if (!same(hashPw(pw, salt), h)) throw new Bad('Wrong email or password.', 401)
        await login(res, u.id)
      }
      return send({ ok: true })
    }
    if (a === 'signout') {
      if (tok) await q('delete from snapreview.sessions where token=$1', [sha(tok)])
      res.setHeader('Set-Cookie', 'sr=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0')
      return send({ ok: true })
    }
    need()
    if (a === 'post') {
      const product = str(b.product, 80), rating = parseInt(b.rating)
      const category = CATS.includes(b.category) ? b.category : 'Other'
      const body = String(b.body || '').trim().slice(0, 1000)
      const img = Buffer.from(String(b.photo || ''), 'base64')
      if (!product) throw new Bad('Enter the product name.')
      if (!(rating >= 1 && rating <= 5)) throw new Bad('Pick a star rating.')
      if (img.length < 100 || img[0] !== 0xff || img[1] !== 0xd8) throw new Bad('Add a photo first.')
      if (img.length > 1000000) throw new Bad('That photo is too large.')
      await limit('post:' + me.id, 20, 60)
      const k = product.toLowerCase()
      await q('insert into snapreview.reviews (uid,product,pkey,category,rating,body,photo) values ($1,$2,$3,$4,$5,$6,$7)', [me.id, product, k, category, rating, body, img])
      return send({ k })
    }
    if (a === 'report') {
      const reason = str(b.reason, 300)
      if (!reason) throw new Bad('Tell us what is wrong.')
      await limit('rep:' + me.id, 20, 60)
      await q('insert into snapreview.reports (rid,uid,reason) select id,$2::int,$3::text from snapreview.reviews where id=$1 on conflict do nothing', [id, me.id, reason])
      return send({ ok: true })
    }
    if (a === 'delete') {
      await q('delete from snapreview.reviews where id=$1 and (uid=$2 or $3::boolean)', [id, me.id, me.admin])
      return send({ ok: true })
    }
    if (a === 'dismiss') { admin(); await q('update snapreview.reports set open=false where rid=$1', [id]); return send({ ok: true }) }
    if (a === 'claim') {
      await limit('claim:' + ip, 5, 60)
      const code = process.env.ADMIN_CODE
      if (!code || !same(str(b.code, 50).toUpperCase(), code)) throw new Bad('That code is not right.', 403)
      await q('update snapreview.users set admin=true where id=$1', [me.id])
      return send({ ok: true })
    }
    throw new Bad('Not found', 404)
  } catch (e) {
    if (!e.s) console.error(e)
    res.status(e.s || 500).json({ error: e.s ? e.message : 'Something went wrong. Please try again.' })
  }
}
