// Copia del POS (ventas.html) las funciones que dibujan las etiquetas de 38 x 25 mm, para que el programa imprima
// EXACTAMENTE igual que la computadora. Volver a correrlo si cambia el diseño de la etiqueta en el POS.
// Uso: node sacar-plantilla.js <ventas.html del POS>
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/);
const piezas = ['function rcEsc(', 'function rcCodPrecio(', 'var RC_C128 =', 'function rcCode128Valores(', 'function rcCode128SvgMm(',
  'var RC_ETQ3825_LOGO =', 'var RC_LOGO_CARRO =', 'var RC_ETQ3825_AJUSTE =', 'function rcEtq3825Html('];
let out = '// GENERADO por sacar-plantilla.js desde ventas.html del POS (' + new Date().toISOString().slice(0, 10) + '). No editar a mano.\n';
for (const p of piezas) {
  const idx = src.map((l, i) => l.indexOf(p) === 0 ? i : -1).filter(i => i >= 0);
  if (idx.length !== 1) throw new Error('esperaba 1 "' + p + '" y hay ' + idx.length);
  let i = idx[0], prof = 0, txt = [];
  for (;; i++) {
    const l = src[i];
    if (l === undefined) throw new Error('no terminó: ' + p);
    txt.push(l);
    for (const c of l) { if (c === '{' || c === '[' || c === '(') prof++; else if (c === '}' || c === ']' || c === ')') prof--; }
    if (prof === 0 && /[};]\s*$/.test(l)) break;
  }
  out += txt.join('\n') + '\n';
}
fs.writeFileSync(__dirname + '/plantilla.js', out);
console.log('plantilla.js: ' + out.length + ' caracteres');
