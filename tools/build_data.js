// Genera data/abxapp_data.js a partir de los JSON extraídos del APK de AntibioticApp.
// Uso: node tools/build_data.js <carpeta_con_json> <archivo_salida.js>
const fs = require('fs');
const path = require('path');

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error('Uso: node tools/build_data.js <carpeta_json> <salida.js>');
  process.exit(1);
}

const SECTIONS = {
  recommended_treatments: 'tratamientos',
  antimicrobials: 'antimicrobianos',
  prophylaxis: 'profilaxis',
  hiv_recommended_treatments: 'hiv',
  vaccines: 'vacunas',
  infection_control: 'control',
  coronavirus: 'coronavirus',
  dengue: 'dengue',
  microbiology: 'microbiologia'
};

const data = { meta: { built: new Date().toISOString(), source: 'AntibioticApp (APK, res/raw/*_v2.json)' }, sections: {} };
const counts = {};

for (const [file, key] of Object.entries(SECTIONS)) {
  const f = path.join(src, `${file}_v2.json`);
  if (!fs.existsSync(f)) { console.warn(`Falta ${file}_v2.json`); continue; }
  const arr = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
  data.sections[key] = arr.map((e) => ({
    id: e.id,
    p: e.path || [],
    c: (e.cards || []).map((c) => [c.title || '', c.content || '']),
    d: (e.doseCards || []).map((c) => [c.title || '', c.content || '']),
    s: e.source || '',
    r: e.revision || '',
    u: Math.max(e.updatedAt || 0, ...(e.cards || []).map((c) => c.updatedAt || 0))
  }));
  counts[key] = arr.length;
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `window.ABX_DATA=${JSON.stringify(data)};\n`, 'utf8');
console.log('OK', JSON.stringify(counts), `${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
