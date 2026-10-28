'use strict';
const fs = require('fs');
const JSZip = require('jszip');

(async () => {
  const [file, ...needles] = process.argv.slice(2);
  if (!file) { console.error('Usage: node test/verify-pptx.js <file.pptx> [needle...]'); process.exit(2); }
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const names = Object.keys(zip.files)
    .filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)/)[1]) - Number(b.match(/(\d+)/)[1]));
  const xmls = await Promise.all(names.map(n => zip.file(n).async('string')));
  console.log(`slides: ${xmls.length}`);
  let ok = true;
  for (const needle of needles) {
    const hit = xmls.some(x => x.includes(needle));
    console.log(`${hit ? 'found' : 'MISSING'}: ${needle}`);
    if (!hit) ok = false;
  }
  process.exit(ok ? 0 : 1);
})();
