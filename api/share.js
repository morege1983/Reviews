const SITE = 'https://snagreview.vercel.app'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
const stars = n => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n))
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }

function htmlPage({ title, desc, to, image, url, body, status }) {
  const img = image || `${SITE}/api/app?a=icon`
  const canon = url || SITE + '/'
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="SnagReview"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(img)}"><meta property="og:url" content="${esc(canon)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
<link rel="icon" type="image/svg+xml" href="/icon.svg">
<style>
body{margin:0;background:#0f0f0f;color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.45}
main{max-width:560px;margin:0 auto;padding:28px 20px 48px;text-align:center}
img.hero{max-width:100%;max-height:360px;border-radius:16px;object-fit:cover}
h1{margin:16px 0 8px;font-size:26px}
p{color:#ccc;margin:0 0 12px}
.stars{color:#e8b955;letter-spacing:1px;margin-bottom:8px}
.muted{color:#999;font-size:14px}
a.cta{display:inline-block;margin-top:8px;color:#e8b955;font-weight:600}
footer{margin-top:36px;font-size:13px}
footer a{color:#aaa;margin:0 8px}
.draft{display:inline-block;background:#2c2c2c;color:#bbb;font-size:12px;padding:3px 9px;border-radius:10px;margin-bottom:10px}
.beta-row{display:flex;align-items:center;justify-content:center;gap:10px;flex-wrap:wrap;margin:0 0 16px}
.beta{display:inline-block;background:#2a2416;color:#e8b955;border:1px solid #5a4a22;font-size:12px;font-weight:600;letter-spacing:.02em;padding:4px 10px;border-radius:999px}
.feedback-link{color:#e8b955;font-size:13px;font-weight:600}
</style></head>
<body><main>
<p class="beta-row"><span class="beta" role="status">Beta, in development</span><a class="feedback-link" href="/feedback">Feedback</a></p>
<script>document.querySelector('.feedback-link').href='/feedback?from='+encodeURIComponent(location.pathname+location.search+location.hash)</script>
${body || `<img class="hero" src="${esc(img)}" alt="">
<h1>${esc(title)}</h1>
<p>${esc(desc)}</p>
<a class="cta" href="${esc(to || '/')}">Open on SnagReview</a>`}
<footer><a href="/">Home</a><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></footer>
</main></body></html>`
}

function missingPage() {
  return htmlPage({
    title: 'Not found · SnagReview',
    desc: 'That product or review is not on SnagReview.',
    url: SITE + '/',
    body: `<p class="draft">404</p><h1>Not found</h1><p>That product or review is not on SnagReview. It may have been removed, or the link may be incomplete.</p><a class="cta" href="/">Back to SnagReview</a>`
  })
}

function queryOf(req) {
  if (req.query && (req.query.id || req.query.t)) return req.query
  try { return Object.fromEntries(new URL(req.url, 'http://localhost').searchParams) } catch { return {} }
}
function siteOf(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host
  if (!host) return SITE
  const forwarded = req.headers['x-forwarded-proto']
  const proto = forwarded ? String(forwarded).split(',')[0] : (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : 'https')
  return proto + '://' + String(host).split(',')[0]
}

module.exports = async (req, res) => {
  const send = (status, html) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', status === 200 ? 'public, max-age=0, s-maxage=300' : 'no-store')
    if (typeof res.status === 'function') return res.status(status).send(html)
    res.statusCode = status
    res.end(html)
  }
  try {
    const q = queryOf(req), id = parseInt(q.id, 10) || 0, one = q.t === 'r'
    if (!id) return send(404, missingPage())
    let s = null
    try { s = await require('./app.js').shareInfo(id) } catch (e) { console.error(e); throw e }
    if (!s) return send(404, missingPage())
    const { r, n, avg, photo } = s
    const title = one ? `${r.product} ${stars(r.rating)}` : `${r.product}: ${avg.toFixed(1)} out of 5`
    const desc = one
      ? `${r.body ? '“' + clip(r.body, 160) + '” ' : ''}Reviewed by ${r.name} on SnagReview`
      : `${stars(avg)} from ${n} review${n > 1 ? 's' : ''} on SnagReview`
    const site = siteOf(req)
    const img = photo ? `${site}/api/app?a=photo&id=${r.id}` : `${site}/api/app?a=icon`
    const url = `${site}/${one ? 'r' : 'p'}/${r.id}`
    const to = '/#p/' + encodeURIComponent(r.pkey)
    const reviewBits = one
      ? `<div class="stars">${esc(stars(r.rating))}</div><p>${r.body ? esc(r.body) : 'No written review.'}</p><p class="muted">${esc(r.name)}</p>`
      : `<div class="stars">${esc(stars(avg))} <span class="muted">${avg.toFixed(1)} · ${n} review${n > 1 ? 's' : ''}</span></div><p>${esc(desc)}</p>`
    return send(200, htmlPage({
      title, desc, to, image: img, url,
      body: `<img class="hero" src="${esc(img)}" alt="">
<h1>${esc(r.product)}</h1>
${reviewBits}
<a class="cta" href="${esc(to)}">Open on SnagReview</a>`
    }))
  } catch (e) {
    console.error(e)
    return send(500, htmlPage({
      title: 'SnagReview',
      desc: 'Something went wrong. Please try again.',
      url: SITE + '/',
      body: `<h1>Something went wrong</h1><p>Please try again in a moment.</p><a class="cta" href="/">Back to SnagReview</a>`
    }))
  }
}
module.exports.SITE = SITE
module.exports.page = htmlPage
module.exports.stars = stars
