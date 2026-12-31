const SITE = 'https://snapreviews-one.vercel.app'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
const stars = n => { n = Math.round(n); return '★'.repeat(n) + '☆'.repeat(5 - n) }

module.exports = async (req, res) => {
  const id = parseInt(req.query.id) || 0, one = req.query.t === 'r'
  let s = null
  try { s = await require('./app.js').shareInfo(id) } catch (e) { console.error(e) }
  if (!s) { res.statusCode = 302; res.setHeader('Location', '/'); return res.end() }
  const { r, n, avg } = s
  const title = one ? `${r.product} ${stars(r.rating)}` : `${r.product}: ${avg.toFixed(1)} out of 5`
  const desc = one ? `${r.body ? '“' + r.body.replace(/\s+/g, ' ').slice(0, 160) + '” ' : ''}Reviewed by ${r.name} on SnapReview` : `${stars(avg)} from ${n} review${n > 1 ? 's' : ''} on SnapReview`
  const img = `${SITE}/api/app?a=photo&id=${id}`, url = `${SITE}/${one ? 'r' : 'p'}/${id}`
  const to = '/#p/' + encodeURIComponent(r.pkey)
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300')
  res.status(200).send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="SnapReview"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(img)}"><meta property="og:url" content="${url}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
</head><body style="background:#0f0f0f;color:#fff;font-family:sans-serif;padding:40px;text-align:center"><a style="color:#e8b955" href="${esc(to)}">Open on SnapReview</a>
<script>try{${one ? `sessionStorage.focus=${id}` : ''}}catch(e){}location.replace(${JSON.stringify(to).replace(/</g, '\\u003c')})</script></body></html>`)
}
