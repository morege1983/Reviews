const SITE = 'https://snagreview.vercel.app'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
const stars = n => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n))
function page({ title, desc, to, image }) {
  const img = image || `${SITE}/api/app?a=icon`
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="SnagReview"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(img)}">
<meta name="description" content="${esc(desc)}"></head>
<body style="background:#0f0f0f;color:#fff;font-family:sans-serif;padding:40px;text-align:center">
<img src="${esc(img)}" alt="" style="max-width:240px;border-radius:12px"><br>
<h1 style="margin:16px 0 8px">${esc(title)}</h1>
<p style="color:#ccc;margin-bottom:20px">${esc(desc)}</p>
<a style="color:#e8b955;font-weight:600" href="${esc(to)}">Open on SnagReview</a>
</body></html>`
}
module.exports = { SITE, page, stars }
