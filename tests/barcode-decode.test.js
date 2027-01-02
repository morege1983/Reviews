const fs = require('fs')
const path = require('path')
const { withCheck, barcodeImage, rotate } = require('./barcode-helpers')

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'scan.js'), 'utf8')
const start = src.indexOf('const L = ')
const end = src.indexOf('const cv = ')
if (start < 0 || end < 0) throw new Error('Could not extract decoder from public/scan.js')
const api = {}
const fn = new Function('api', src.slice(start, end) + '\napi.validCode = validCode; api.normalizeCode = normalizeCode; api.readImage = readImage;')
fn(api)

let failed = 0
function check(name, got, expected) {
  const ok = got === expected
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (ok ? '' : ` (got ${got}, expected ${expected})`))
  if (!ok) failed++
}

const nutella = '3017620422003'
const upcA = '036000291452'
const ean8 = withCheck('5512345')

check('nutella checksum', api.validCode(nutella), true)
check('upc-a checksum', api.validCode(upcA), true)
check('ean-8 checksum', api.validCode(ean8), true)
check('rejects bad checksum', api.validCode('3017620422000'), false)
check('normalize strips spaces', api.normalizeCode('3017 6204 22003'), nutella)

check('decode nutella', api.readImage(barcodeImage(nutella)), nutella)
check('decode upc-a as ean-13', api.readImage(barcodeImage(upcA)), '0' + upcA)
check('decode ean-8', api.readImage(barcodeImage(ean8)), ean8)
check('decode small nutella', api.readImage(barcodeImage(nutella, { scale: 2, height: 56 })), nutella)
check('decode rotated 12deg', api.readImage(rotate(barcodeImage(nutella), 12)), nutella)
check('decode rotated 20deg', api.readImage(rotate(barcodeImage(nutella), 20)), nutella)
check('blank image', api.readImage({ data: new Uint8ClampedArray(80 * 40 * 4).fill(255), width: 80, height: 40 }), null)

if (failed) {
  console.error(failed + ' barcode decoder tests failed')
  process.exit(1)
}
console.log('All barcode decoder tests passed')
