// Adds barcode and sharing support to the existing app files at build time.
const fs = require('fs')
const patch = (f, pairs) => {
  let s = fs.readFileSync(f, 'utf8')
  for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error('Patch target missing in ' + f + ': ' + a); s = s.replace(a, () => b) }
  fs.writeFileSync(f, s)
}
patch('public/index.html', [['</body>', '<script src="/scan.js"></script><script src="/share.js"></script>\n</body>'],
  ['<title>', `<meta name="description" content="Snap a photo of a product and share your review.">
<meta property="og:type" content="website"><meta property="og:site_name" content="SnapReview"><meta property="og:title" content="SnapReview">
<meta property="og:description" content="Snap a photo of a product and share your review."><meta property="og:url" content="https://snapreviews-one.vercel.app/">
<meta property="og:image" content="https://snapreviews-one.vercel.app/api/app?a=icon"><meta name="twitter:card" content="summary"><meta name="twitter:image" content="https://snapreviews-one.vercel.app/api/app?a=icon">
<title>`]])
patch('api/app.js', [
  ['created: new Date().toISOString() })', `created: new Date().toISOString(), ...(/^\\d{8,14}$/.test(b.code) ? { code: String(b.code), info: b.info ? Object.fromEntries(['brand', 'size', 'model', 'color'].map(x => [x, str(b.info[x], 60)])) : null } : {}) })`],
  ["k = product.toLowerCase()", `k = (b.code && db.reviews.find(r => r.code && +r.code === +b.code) || {}).pkey || product.toLowerCase()`],
])
fs.appendFileSync('api/app.js', `
module.exports.byCode = async code => {
  const { db } = await load(), r = [...db.reviews].reverse().find(x => x.code && +x.code === +code)
  return r ? { ...(r.info || {}), name: r.product, category: r.category, k: r.pkey, source: 'SnapReview' } : null
}
module.exports.shareInfo = async id => {
  const { db } = await load(), r = db.reviews.find(x => x.id === id)
  if (!r) return null
  const all = db.reviews.filter(x => x.pkey === r.pkey)
  return { r: view(db, r), n: all.length, avg: all.reduce((s, x) => s + x.rating, 0) / all.length }
}
`)
