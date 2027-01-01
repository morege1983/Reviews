// barcode scanner — patched by build.js
(() => {
const out = document.createElement('div')
out.style.cssText = 'margin:8px 0;font-size:14px;color:#ccc'
function note(s) { out.textContent = s }
async function lookup(code) {
  note('Looking up ' + code + '…')
  try {
    const r = await fetch('/api/lookup?code=' + code)
    const d = await r.json()
    if (d.name) {
      const f = document.querySelector('#panel form')
      if (f) { f.product.value = d.name; if (d.category) f.category.value = d.category }
      note('Found: ' + d.name)
    } else out.textContent = `Read barcode ${code}, but couldn’t find this product. Type the name below and SnagReview will remember it next time.`
  } catch (e) { note('Lookup failed. Type the name manually.') }
}
function attach() {
  const panel = document.querySelector('#panel')
  if (!panel || panel.dataset.scan) return
  const pick = panel.querySelector('.pick')
  if (!pick) return
  panel.dataset.scan = '1'
  pick.after(out)
  if ('BarcodeDetector' in window) {
    const det = new BarcodeDetector({ formats: ['ean_13','ean_8','upc_a','upc_e','code_128','code_39','qr_code'] })
    pick.querySelectorAll('input').forEach(i => i.addEventListener('change', async () => {
      if (!i.files[0]) return
      try {
        const bmp = await createImageBitmap(i.files[0])
        const codes = await det.detect(bmp)
        if (codes[0]) lookup(codes[0].rawValue)
      } catch {}
    }))
  }
}
new MutationObserver(attach).observe(document.body, { childList: true, subtree: true })
attach()
})()
