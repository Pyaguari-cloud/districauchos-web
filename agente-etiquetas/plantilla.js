// GENERADO por sacar-plantilla.js desde ventas.html del POS (2026-12-12). No editar a mano.
function rcEsc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function rcCodPrecio(p) {
  return (Math.round((parseFloat(p) || 0) * 100) / 100).toFixed(2).replace(/[0-9]/g, function(d) { return d === '0' ? 'J' : 'ABCDEFGHI'.charAt(Number(d) - 1); });
}
var RC_C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112'];
function rcCode128Valores(txt) {
  txt = String(txt || '').replace(/[^\x20-\x7e]/g, '');
  var n = txt.length, i = 0, vals = [], set;
  var dig = function(p) { var k = p; while (k < n && txt.charCodeAt(k) >= 48 && txt.charCodeAt(k) <= 57) k++; return k - p; };
  var d0 = dig(0);
  if (d0 >= 4 || (d0 === n && n >= 2 && n % 2 === 0)) { set = 'C'; vals.push(105); } else { set = 'B'; vals.push(104); }
  while (i < n) {
    if (set === 'C') {
      if (dig(i) >= 2) { vals.push(Number(txt.substr(i, 2))); i += 2; continue; }
      vals.push(100); set = 'B'; continue;
    }
    var r = dig(i);
    if (r >= 6 || (r >= 4 && i + r === n)) {
      if (r % 2) { vals.push(txt.charCodeAt(i) - 32); i++; }
      vals.push(99); set = 'C'; continue;
    }
    vals.push(txt.charCodeAt(i) - 32); i++;
  }
  var suma = vals[0];
  for (var j = 1; j < vals.length; j++) suma += vals[j] * j;
  vals.push(suma % 103); vals.push(106);
  return vals;
}
function rcCode128SvgMm(txt, anchoMax, altoMm) {
  var anchos = rcCode128Valores(txt).map(function(v) { return RC_C128[v]; }).join('');
  var mods = 0; for (var i = 0; i < anchos.length; i++) mods += Number(anchos.charAt(i));
  var total = mods + 20;   // 10 módulos blancos a cada lado
  var X = [0.375, 0.25].filter(function(m) { return total * m <= anchoMax; })[0] || anchoMax / total;
  var x = 10, rects = '';
  for (var j = 0; j < anchos.length; j++) { var w = Number(anchos.charAt(j)); if (j % 2 === 0) rects += '<rect x="' + x + '" y="0" width="' + w + '" height="100"/>'; x += w; }
  return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' 100" preserveAspectRatio="none" shape-rendering="crispEdges" style="display:block; width:' + (total * X).toFixed(3) + 'mm; height:' + altoMm + 'mm;">' + rects + '</svg>', modulo: X };
}
var RC_ETQ3825_LOGO = 'ARRIBA';
var RC_LOGO_CARRO = 340 / 140;   // el carrito ocupa los primeros 340 px de 900 (alto 140) del logo
// En la ventana: si el código no cabe a lo ancho o la descripción a lo alto, se achica de a medio punto (medido ya dibujado)
var RC_ETQ3825_AJUSTE = '<scr' + 'ipt>Array.prototype.forEach.call(document.querySelectorAll(".c"), function(c) { var t = parseFloat(c.style.fontSize) || 10; while (c.scrollWidth > c.clientWidth + 0.5 && t > 7) { t -= 0.5; c.style.fontSize = t + "pt"; } });' +
  'Array.prototype.forEach.call(document.querySelectorAll(".d"), function(d) { var k = d.firstChild, t = parseFloat(d.style.fontSize) || 8; while (k && k.offsetHeight > d.clientHeight + 0.5 && t > 6) { t -= 0.5; d.style.fontSize = t + "pt"; }' +
  ' if (k && k.offsetHeight > d.clientHeight + 0.5) { var lh = parseFloat(getComputedStyle(k).lineHeight) || t * 1.4, n = Math.max(1, Math.floor((d.clientHeight + 0.5) / lh)); d.style.alignItems = "flex-start"; k.style.display = "-webkit-box"; k.style.webkitBoxOrient = "vertical"; k.style.webkitLineClamp = String(n); k.style.overflow = "hidden"; } });</scr' + 'ipt>';
var RC_ETQ3825_AJUSTE = '<scr' + 'ipt>Array.prototype.forEach.call(document.querySelectorAll(".c"), function(c) { var t = parseFloat(c.style.fontSize) || 10; while (c.scrollWidth > c.clientWidth + 0.5 && t > 7) { t -= 0.5; c.style.fontSize = t + "pt"; } });' +
  'Array.prototype.forEach.call(document.querySelectorAll(".d"), function(d) { var k = d.firstChild, t = parseFloat(d.style.fontSize) || 8; while (k && k.offsetHeight > d.clientHeight + 0.5 && t > 6) { t -= 0.5; d.style.fontSize = t + "pt"; }' +
  ' if (k && k.offsetHeight > d.clientHeight + 0.5) { var lh = parseFloat(getComputedStyle(k).lineHeight) || t * 1.4, n = Math.max(1, Math.floor((d.clientHeight + 0.5) / lh)); d.style.alignItems = "flex-start"; k.style.display = "-webkit-box"; k.style.webkitBoxOrient = "vertical"; k.style.webkitLineClamp = String(n); k.style.overflow = "hidden"; } });</scr' + 'ipt>';
function rcEtq3825Html(lista, modo, logo) {
  var W = 38, util = W - 2;   // 1 mm de margen a cada lado
  var arriba = modo === 'ARRIBA', medio = modo === 'MEDIO';
  var altoT = medio ? 6 : arriba ? 5.2 : 5.4, altoLogo = 3.8, altoD = 7, altoB = arriba ? 6.4 : medio ? 9.4 : 10;   // la descripción necesita hasta 3 líneas
  var anchoCarro = medio ? (altoT - 0.6) * RC_LOGO_CARRO : 0;
  var tamCod = function(c, pre) {   // lo más grande posible en el ancho libre (letra negrita ≈ 0,62 de su alto de ancho)
    var libre = util - String(pre).length * 9 * 0.7 * 0.3528 - 2.2 - (medio ? anchoCarro + 1.6 : 0);
    return Math.max(7, Math.min(15, libre / (Math.max(1, String(c).length) * 0.7 * 0.3528))).toFixed(1);
  };
  var tamDesc = function(d) {
    var n = Math.max(1, String(d || '').length), tams = [9, 8.5, 8, 7.5, 7, 6.5, 6];
    for (var i = 0; i < tams.length; i++) {
      var porLinea = Math.floor(util / (tams[i] * 0.3528 * 0.74)), caben = Math.min(3, Math.floor(altoD / (tams[i] * 1.05 * 0.3528)));
      if (caben >= 1 && Math.ceil(n / porLinea) <= caben) return tams[i];
    }
    return 6;
  };
  var css = '@page { size: 38mm 25mm; margin: 0; } * { box-sizing: border-box; } html, body { margin: 0; padding: 0; } body { font-family: Arial, Helvetica, sans-serif; color: #000; }' +
    '.e { width: 38mm; height: 25mm; page-break-after: always; overflow: hidden; display: flex; flex-direction: column; padding: 0.7mm 1mm 0.6mm; }' +
    '.l { height: ' + altoLogo + 'mm; text-align: center; border-bottom: 0.25mm solid #000; padding-bottom: 0.3mm; margin-bottom: 0.3mm; } .l img { height: 100%; max-width: 100%; object-fit: contain; }' +
    '.t { display: flex; align-items: center; justify-content: space-between; gap: 0.8mm; height: ' + altoT + 'mm; }' +
    '.c { font-weight: 900; white-space: nowrap; overflow: hidden; line-height: 1; flex: 1 1 auto; min-width: 0; }' +
    '.k { height: ' + (altoT - 0.6) + 'mm; width: ' + anchoCarro.toFixed(2) + 'mm; overflow: hidden; flex: none; } .k img { height: 100%; width: auto; display: block; }' +
    '.p { font-weight: 900; white-space: nowrap; font-size: 9pt; line-height: 1; border: 0.3mm solid #000; border-radius: 0.8mm; padding: 0.3mm 0.6mm; flex: none; }' +
    '.d { font-weight: bold; line-height: 1.05; text-align: center; overflow: hidden; height: ' + altoD + 'mm; margin-top: 0.4mm; display: flex; align-items: center; justify-content: center; }' +
    '.bw { flex: 1; display: flex; justify-content: center; align-items: flex-end; min-height: 0; } .bw rect { fill: #000; }';
  var html = lista.map(function(x) {
    var cod = x.alterno || x.codigo, pre = rcCodPrecio(x.precio), b = rcCode128SvgMm(cod, W, altoB);
    return '<div class="e">' + (arriba ? '<div class="l"><img src="' + logo + '"></div>' : '') +
      '<div class="t"><div class="c" style="font-size:' + tamCod(cod, pre) + 'pt;">' + rcEsc(cod) + '</div>' + (medio ? '<div class="k"><img src="' + logo + '"></div>' : '') + '<div class="p">' + rcEsc(pre) + '</div></div>' +
      '<div class="d" style="font-size:' + tamDesc(x.descripcion) + 'pt;"><div>' + rcEsc(x.descripcion) + '</div></div><div class="bw">' + b.svg + '</div></div>';
  }).join('');
  return { css: css, html: html };
}
