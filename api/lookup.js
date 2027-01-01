const cache = new Map()
async function get(u) {
  const r = await fetch(u, { headers: { 'User-Agent': 'SnagReview/1.0 (https://snagreview.vercel.app)', Accept: 'application/json' }, signal: AbortSignal.timeout(6000) })
  if (!r.ok) return null
  return r.json()
}
async function lookup(code) {
  if (cache.has(code)) return cache.get(code)
  let out = null
  try {
    const d = await get('https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json')
    if (d && d.product && d.product.product_name) out = { name: d.product.product_name, category: 'Food', brand: d.product.brands || '' }
  } catch {}
  if (!out) {
    try {
      const d = await get('https://api.upcitemdb.com/prod/trial/lookup?upc=' + encodeURIComponent(code))
      if (d && d.items && d.items[0]) out = { name: d.items[0].title, category: 'Other', brand: d.items[0].brand || '' }
    } catch {}
  }
  if (out) cache.set(code, out)
  return out
}
module.exports = async (req, res) => {
  try {
    const code = String(req.query.code || '').replace(/\D/g, '')
    if (code.length < 8 || code.length > 14) return res.status(400).json({ error: 'Enter a valid barcode' })
    const result = await lookup(code)
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.status(200).json(result || { name: null })
  } catch (e) {
    res.status(500).json({ error: 'Lookup failed' })
  }
}
