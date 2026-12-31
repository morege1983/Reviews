const SITE = 'https://snapreviews-one.vercel.app'
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';')
const stars = n => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n))
function page({ title, desc, to, image }) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="SnagReview"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">${image ? `<meta property="og:image" content="${esc(image)}">` : ''}
<meta name="twitter:card" content="summary_large_image"></head>
<body style="background:#0f0f0f;color:#fff;font-family:sans-serif;padding:40px;text-align:center"><a style="color:#e8b955" href="${esc(to)}">Open on SnagReview</a>
</body></html>`
}
module.exports = { SITE, page, stars }
