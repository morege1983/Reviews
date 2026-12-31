const cache = new Map()
const cut = (v, n = 60) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n)
const get = async u => {
  const r = await fetch(u, { headers: { 'User-Agent': 'SnapReview/1.0 (https://snapreviews-one.vercel.app)', Accept: 'application/json' }, signal: AbortSignal.timeout(6000) })
  if (r.status === 404) return {}
  if (!r.ok) throw new Error(u + ' ' + r.status)
  return r.json()
}
function category(c = '') {
  const t = c.toLowerCase()
  for (const [re, k] of [[/electronic|computer|camera|phone|software/, 'Electronics'], [/apparel|clothing|shoe|accessor/, 'Clothing'], [/beauty|cosmetic|personal care|health/, 'Beauty'], [/food|beverage|drink/, 'Food'], [/sport|fitness|outdoor/, 'Sports'], [/home|garden|furniture|kitchen|hardware|appliance/, 'Home']]) if (re.test(t)) return k
  return 'Other'
}
async function openFacts(code) {
  const { product: p } = await get(`https://world.openfoodfacts.org/api/v2/product/${code}.json?product_type=all&fields=product_name,product_name_en,brands,quantity,product_type,categories`)
  const name = cut(p && (p.product_name_en || p.product_name), 80)
  if (!name) return null
  const brands = String(p.brands || '').split(',').map(b => cut(b)).filter(Boolean)
  const brand = brands.find(b => name.toLowerCase().includes(b.toLowerCase())) || brands[0] || ''
  const type = { food: ['Food', 'Open Food Facts'], beauty: ['Beauty', 'Open Beauty Facts'], petfood: ['Other', 'Open Pet Food Facts'] }[p.product_type] || [category(p.categories), 'Open Products Facts']
  return { name: cut(brand && !name.toLowerCase().includes(brand.toLowerCase()) ? brand + ' ' + name : name, 80), brand, size: cut(p.quantity), category: type[0], source: type[1] }
}
async function upc(code) {
  const key = process.env.UPCITEMDB_KEY
  const d = key ? await (await fetch(`https://api.upcitemdb.com/prod/v1/lookup?upc=${code}`, { headers: { user_key: key, key_type: '3scale' }, signal: AbortSignal.timeout(6000) })).json() : await get(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`)
  const i = d.items && d.items[0]
  if (!i || !i.title) return null
  return { name: cut(i.title, 80), brand: cut(i.brand), size: cut(i.size || i.weight), model: cut(i.model), color: cut(i.color), category: category(i.category), source: 'UPCitemdb' }
}
module.exports = async (req, res) => {
  let code = String(req.query.code || '')
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return res.status(400).json({ error: 'Invalid barcode.' })
  if (code.length === 12) code = '0' + code
  try {
    const saved = await require('./app.js').byCode(code)
    if (saved) { res.setHeader('Cache-Control', 'no-store'); return res.status(200).json(saved) }
  } catch (e) { console.error(e) }
  let hit = cache.get(code), failed = false
  if (!hit) for (const src of [openFacts, upc]) {
    try { hit = await src(code); if (hit) break } catch (e) { failed = true; console.error(e.message) }
  }
  if (hit) { if (cache.size > 500) cache.clear(); cache.set(code, hit) }
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json(hit || { name: null, failed })
}
