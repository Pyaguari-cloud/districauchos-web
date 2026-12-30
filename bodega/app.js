// Districauchos · Bodega desde el celular: contar lo que llegó de una factura escaneando las etiquetas.
// Habla con el Apps Script del POS (window.BODEGA_API) por POST JSON. Lo contado se guarda en el POS (BD_Recepcion_Conteo);
// se confirma y se reparte aquí o en la computadora. Nunca llegan ubicaciones. El stock por local lo pidió el cliente el 14/12 y el costo el 16/12 (sabe que lo ve quien tenga el enlace).
// S.cap = lo que sabe hacer el servidor: con un POS anterior (cap < 2) no se muestran confirmar, terminar, reparto ni productos sueltos.
(function () {
  'use strict';
  var API = window.BODEGA_API;
  var LS = window.localStorage;
  var $ = function (id) { return document.getElementById(id); };
  var S = {
    token: LS.getItem('bod_token') || '', nombre: LS.getItem('bod_nombre') || '', llave: LS.getItem('bod_llave') || '', autoIntento: false,
    vista: '', facturas: [], fac: null, filtro: 'faltan', q: '', lector: null, lectorCred: null,
    ultimo: { txt: '', t: 0 }, enviando: false, pendiente: null, timer: null, avisoT: null,
    de: 1, elegir: null,
    cap: 0, leidos: [], codLin: {}, ultima: '', etqLineas: [], presencia: [], linea: '', tLinea: 0, pulsando: false, envios: 0
  };
  S.sesion = LS.getItem('bod_sesion') || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  LS.setItem('bod_sesion', S.sesion);
  var DESTINOS = ['Tabiazo', 'Cusubamba', 'Maldonado', 'Bodega'];

  // ---------- utilidades ----------
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, ''); }
  function sinEmojis(t) { return String(t).replace(/[\u2300-\u23ff\u2600-\u27bf\u2b00-\u2bff\ufe0f]|[\ud83c-\ud83e][\udc00-\udfff]/g, '').replace(/ {2,}/g, ' ').trim(); }
  function api(datos) {
    datos.token = S.token;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(datos), redirect: 'follow', keepalive: datos.accion === 'contar' })
      .catch(function () { throw new Error('No hay conexión. Revisa el internet e intenta otra vez.'); })
      .then(function (r) { if (!r.ok) throw new Error('El servidor respondió ' + r.status); return r.json().catch(function () { throw new Error('El sistema no respondió bien. Intenta otra vez.'); }); })
      .then(function (r) {
        // Sin emojis en el celular (pedido 15/12): algunos mensajes del POS los traen
        if (r) { if (r.error) r.error = sinEmojis(r.error); if (r.mensaje) r.mensaje = sinEmojis(r.mensaje); }
        if (r && r.sesion === false) { salir(r.error); throw new Error(r.error); }
        if (!r || !r.ok) { var er = new Error((r && r.error) || 'Algo salió mal.'); er.respondio = !!(r && r.error) && !/ocupado/.test(r.error); throw er; }
        return r;
      });
  }
  function aviso(txt, tipo) {
    var a = $('aviso');
    a.className = 'aviso ' + (tipo || 'ok'); a.innerHTML = txt; a.style.display = 'block'; a.onclick = function () { a.style.display = 'none'; };
    clearTimeout(S.avisoT); S.avisoT = setTimeout(function () { a.style.display = 'none'; }, tipo === 'mal' ? 6000 : 2500);
  }
  var audio = null;
  function pito(bien) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = bien ? 1250 : 300; o.type = bien ? 'sine' : 'square';
      g.gain.value = 0.12; o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + (bien ? 0.09 : 0.35));
    } catch (e) {}
    if (navigator.vibrate) navigator.vibrate(bien ? 80 : [120, 80, 120]);
  }
  function mostrar(v) {
    S.vista = v;
    ['vEntrar', 'vLista', 'vFactura', 'vNuevos', 'vEtiquetas', 'vAuditoria', 'vProveedores', 'vOrdenes'].forEach(function (id) { $(id).style.display = id === v ? 'block' : 'none'; });
    $('quien').innerHTML = S.nombre ? esc(S.nombre) + ' · <a href="#" id="bSalir">salir</a>' : '';
    var b = $('bSalir'); if (b) b.onclick = function (e) { e.preventDefault(); if (colaAud().some(function (x) { return !x.mal; })) { enviarAud(); return aviso('Espera: todavía se está guardando lo que contaste.', 'mal'); } salir(); };
    if (v !== 'vLista' && S.lectorLibre) cerrarLibre();
    cerrarOtro();
    window.scrollTo(0, 0);
  }
  function parametro(n) { var m = location.search.match(new RegExp('[?&]' + n + '=([^&]+)')); return m ? decodeURIComponent(m[1]) : ''; }

  // ---------- lector de códigos ----------
  // 12/12: solo los formatos que usan en etiquetas (Codabar y Code 93 daban lecturas falsas)
  function formatos() {
    var F = Html5QrcodeSupportedFormats;
    return [F.CODE_128, F.CODE_39, F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.ITF, F.QR_CODE];
  }
  // Visor compacto: la cámara se ve en una franja con el recuadro donde se pone el código (no la cámara entera).
  // Lectura segura: un código cuenta cuando se lee 2 veces seguidas igual; mientras la MISMA etiqueta siga frente
  // a la cámara no se vuelve a contar (antes se contaba de nuevo cada 1,5 s si se quedaba quieta). Para contar otra
  // etiqueta igual, se aparta la cámara un momento (el recuadro vuelve de verde a blanco = listo para la siguiente).
  function visorDe(div) {
    var v = div.parentNode;
    if (v.classList && v.classList.contains('visor')) return v;
    v = document.createElement('div'); v.className = 'visor';
    div.parentNode.insertBefore(v, div); v.appendChild(div);
    var g = document.createElement('div'); g.className = 'guia'; g.innerHTML = '<i></i>'; v.appendChild(g);
    var c = document.createElement('div'); c.className = 'ctrl'; v.parentNode.insertBefore(c, v.nextSibling);
    return v;
  }
  // ---------- 16/12: lector nuevo (zxing-wasm). Lee la imagen completa de la cámara; html5-qrcode la achicaba al
  // ancho de la pantalla y perdía las barras finas. El lector anterior queda de respaldo. ----------
  var FORM_NUEVO = ['Code128', 'Code39', 'EAN13', 'EAN8', 'UPCA', 'UPCE', 'ITF', 'QRCode'], motorP = null;
  function motorNuevo() {
    if (!window.ZXingWASM || typeof WebAssembly === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return null;
    if (!motorP) {
      motorP = new Promise(function (si, no) {
        setTimeout(function () { no(new Error('tardó')); }, 12000);
        window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: function () { return '/bodega/lib/zxing-reader-3.1.9.wasm'; } }, fireImmediately: true }).then(si, no);
      });
      motorP.catch(function () { motorP = null; });
    }
    return motorP;
  }
  function usarNuevo() { return LS.getItem('bod_lector') !== 'anterior'; }
  // Deja el código igual que lo daba el lector anterior: UPC-A con 12 números y UPC-E con 8 (el motor nuevo los da con 13)
  function textoBarra(r) {
    var t = String(r.text || '').trim(), f = r.format;
    // ITF no tiene protección: un pedazo del código se lee como si fuera otro más corto. Con 14 números se revisa el verificador
    if (f === 'ITF') {
      if (t.length < 6) return '';
      if (t.length !== 14) return t;
      for (var s = 0, i = 0; i < 13; i++) s += +t.charAt(i) * (i % 2 ? 1 : 3);
      return (10 - s % 10) % 10 === +t.charAt(13) ? t : '';
    }
    if (f === 'EAN13' || f === 'UPCA') return /^0\d{12}$/.test(t) ? t.slice(1) : t;
    if (f !== 'UPCE') return t;
    var u = t.length === 13 ? t.slice(1) : t;
    if (u.length !== 12) return t;
    var m = u.slice(1, 6), p = u.slice(6, 11), x = '';
    if (/[012]00$/.test(m) && p.slice(0, 2) === '00') x = m.slice(0, 2) + p.slice(2) + m.charAt(2);
    else if (/00$/.test(m) && p.slice(0, 3) === '000') x = m.slice(0, 3) + p.slice(3) + '3';
    else if (/0$/.test(m) && p.slice(0, 4) === '0000') x = m.slice(0, 4) + p.charAt(4) + '4';
    else if (p.slice(0, 4) === '0000' && p.charAt(4) >= '5') x = m + p.charAt(4);
    return x ? u.charAt(0) + x + u.charAt(11) : t;
  }
  // ITF (salvo el de 14) y UPC-E pueden salir de un PEDAZO de otro código si está inclinado (medido con miles de casos al
  // azar). Solo se aceptan sin girar la imagen, con 4 lecturas iguales y si al girarla no aparece un código más largo.
  function esDebil(r) { return r.format === 'UPCE' || (r.format === 'ITF' && textoBarra(r).length !== 14); }
  var GIROS = [8, -8, 16, -16, 26, -26, 38, -38];
  // girada(angulo) = la misma imagen girada. Devuelve la lista sin los débiles dudosos
  function sinPedazos(l, tipo, girada) {
    var fuertes = l.filter(function (r) { return !esDebil(r); });
    if (fuertes.length || !l.length) return Promise.resolve(fuertes);
    if (tipo !== 'normal' && tipo !== 'zonas') return Promise.resolve([]);
    var d = l[0], largo = textoBarra(d).length, n = 0;
    var sigue = function () {
      if (n >= GIROS.length) return Promise.resolve([d]);
      return leerBarras(girada(GIROS[n++])).then(function (x) {
        return x.some(function (y) { return !esDebil(y) || textoBarra(y).length > largo || (textoBarra(y).length === largo && textoBarra(y) !== textoBarra(d)); }) ? [] : sigue();
      });
    };
    return sigue();
  }
  function leerBarras(datos, girar, max) {
    return window.ZXingWASM.readBarcodes(datos, { formats: FORM_NUEVO, textMode: 'Plain', tryHarder: true, tryRotate: !!girar, tryInvert: false, maxNumberOfSymbols: max || 4 })
      .then(function (l) { return l.filter(function (r) { return r.isValid && textoBarra(r); }); });
  }
  // Un código cuenta cuando se lee 2 veces seguidas igual; la misma etiqueta quieta no se vuelve a contar
  // (los que no tienen verificador, "debiles", necesitan 4)
  function lecturaSegura(visor, alLeer) {
    var st = { cand: '', n: 0, tCand: 0, acc: '', tAcc: 0 }, verdeT = null;
    function marcar() {
      visor.classList.add('vista');
      clearTimeout(verdeT); verdeT = setTimeout(function () { visor.classList.remove('vista'); }, 1000);
    }
    return function (txt, debil) {
      txt = String(txt || '').trim();
      if (!txt) return false;
      var ahora = Date.now();
      if (txt === st.acc && ahora - st.tAcc < 1000) { st.tAcc = ahora; marcar(); return true; }   // la misma etiqueta sigue ahí
      if (txt === st.cand && ahora - st.tCand < 800) st.n++; else { st.cand = txt; st.n = 1; }
      st.tCand = ahora;
      if (st.n < (debil ? 4 : 2)) return false;
      st.acc = txt; st.tAcc = ahora; st.cand = ''; st.n = 0;
      marcar();
      alLeer(txt);
      return true;
    };
  }
  // Junta cada n filas en una: borra rayas, manchas y líneas en blanco de la impresora
  function promediar(d, n) {
    var w = d.width, H = Math.floor(d.height / n), p = d.data, o = new ImageData(w, H * 3), q = o.data, x, y, k, z, i, s;
    for (y = 0; y < H; y++) for (x = 0; x < w; x++) {
      for (s = 0, k = 0; k < n; k++) { i = ((y * n + k) * w + x) * 4; s += p[i] + p[i + 1] * 2 + p[i + 2]; }
      s = s / (4 * n);
      for (z = 0; z < 3; z++) { i = ((y * 3 + z) * w + x) * 4; q[i] = q[i + 1] = q[i + 2] = s; q[i + 3] = 255; }
    }
    return o;
  }
  // Sube el contraste por zonas (tinta gris, sombras, brillo). negativo: barras blancas sobre fondo negro
  function porZonas(d, r, negativo) {
    var w = d.width, h = d.height, p = d.data, o = new Uint8Array(w), n = Math.ceil(w / r), mi = new Uint8Array(n), ma = new Uint8Array(n), x, y, b, z, z2, c, t, lo, hi, v;
    for (y = 0; y < h; y++) {
      b = y * w * 4; mi.fill(255); ma.fill(0);
      for (x = 0; x < w; x++) { v = o[x] = (p[b + x * 4] + p[b + x * 4 + 1] * 2 + p[b + x * 4 + 2]) >> 2; z = (x / r) | 0; if (v < mi[z]) mi[z] = v; if (v > ma[z]) ma[z] = v; }
      for (x = 0; x < w; x++) {
        c = x / r - 0.5; z = Math.max(0, Math.min(n - 1, Math.floor(c))); z2 = Math.min(n - 1, z + 1); t = Math.max(0, Math.min(1, c - z));
        lo = mi[z] * (1 - t) + mi[z2] * t; hi = ma[z] * (1 - t) + ma[z2] * t;
        v = hi - lo < 10 ? (negativo ? 0 : 255) : Math.max(0, Math.min(255, (o[x] - lo) * 255 / (hi - lo)));
        p[b + x * 4] = p[b + x * 4 + 1] = p[b + x * 4 + 2] = negativo ? 255 - v : v;
      }
    }
    return d;
  }
  function abrirLector(divId, alLeer, alFoto) {
    var m = usarNuevo() ? motorNuevo() : null;
    if (!m) return abrirAnterior(divId, alLeer, alFoto).then(function (l) { return conCambio(l, divId, alLeer, alFoto); });
    return m.then(function () { return true; }, function () { return false; }).then(function (si) {
      if (!si) return abrirAnterior(divId, alLeer, alFoto);   // no cargó el motor: el lector de siempre
      return abrirNuevo(divId, alLeer, alFoto).then(function (l) { return conCambio(l, divId, alLeer, alFoto); });
    });
  }
  // Botón para comparar o volver al lector anterior sin cerrar la cámara
  function conCambio(l, divId, alLeer, alFoto) {
    if (!window.ZXingWASM || typeof WebAssembly === 'undefined') return l;
    var h = { dentro: l, cerrado: false, stop: function () { h.cerrado = true; return h.dentro ? h.dentro.stop() : Promise.resolve(); }, clear: function () { if (h.dentro) h.dentro.clear(); } };
    var pon = function () {
      var ctrl = $(divId).parentNode.nextSibling, b = document.createElement('button');
      b.className = 'enlace'; b.textContent = usarNuevo() ? 'Lector nuevo. ¿Problemas? Usar el anterior' : 'Lector anterior. Probar el nuevo';
      b.onclick = function () {
        b.disabled = true;
        LS.setItem('bod_lector', usarNuevo() ? 'anterior' : 'nuevo');
        var viejo = h.dentro; h.dentro = null;
        Promise.resolve(viejo.stop()).catch(function () {}).then(function () { try { viejo.clear(); } catch (e) {} if (h.cerrado) return null; return (usarNuevo() ? abrirNuevo : abrirAnterior)(divId, alLeer, alFoto); })
          .then(function (n) { if (!n) return; h.dentro = n; if (h.cerrado) return n.stop().then(function () { n.clear(); }); pon(); })
          .catch(function (e) { aviso(errorCamara(e), 'mal'); });
      };
      ctrl.appendChild(b);
    };
    pon();
    return h;
  }
  function botonFoto(visor, ctrl, alFoto) {
    if (!alFoto || S.cap < 4) return;
    var bf = document.createElement('button');
    bf.className = 'btn naranja'; bf.textContent = 'No tiene barras o no lee: leer el código escrito';
    bf.onclick = function () { var d = cuadro(visor); if (d) alFoto(d); else aviso('La cámara todavía no está lista.', 'mal'); };
    ctrl.appendChild(bf);
  }
  function abrirNuevo(divId, alLeer, alFoto) {
    var div = $(divId), visor = visorDe(div), ctrl = visor.nextSibling;
    visor.style.display = 'block'; visor.classList.remove('vista'); ctrl.innerHTML = ''; div.innerHTML = '';
    var video = document.createElement('video');
    video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.muted = true; video.autoplay = true;
    div.appendChild(video); visor.classList.add('nuevo');
    var pista = visor.querySelector('.pista') || document.createElement('div');
    pista.className = 'pista'; pista.style.display = 'none'; visor.appendChild(pista);
    var lienzo = document.createElement('canvas'), g = lienzo.getContext('2d', { willReadFrequently: true });
    var vivo = true, flujo = null, reloj = null, ajuste = {}, tEspera = Date.now(), fallosMotor = 0;
    var segura = lecturaSegura(visor, function (t) { if (vivo) alLeer(t); });
    var pista_ = function () { return flujo && flujo.getVideoTracks()[0]; };
    function pedir(cam) {
      var v = { width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' }] };
      if (cam) v.deviceId = { exact: cam }; else v.facingMode = { ideal: 'environment' };
      return navigator.mediaDevices.getUserMedia({ video: v, audio: false });
    }
    function soltar() { if (flujo) flujo.getTracks().forEach(function (t) { t.stop(); }); flujo = null; }
    function encender() {
      var cam = LS.getItem('bod_cam') || '';
      return pedir(cam).catch(function (e) {
        if (!cam || /NotAllowed/.test(e.name)) throw e;
        LS.removeItem('bod_cam'); return pedir('');   // esa cámara ya no existe: la normal
      }).then(function (f) {
        if (!vivo) { f.getTracks().forEach(function (t) { t.stop(); }); return; }
        flujo = f; ajuste = {}; video.srcObject = f;
        var p = video.play(); if (p && p.catch) p.catch(function () {});
        tEspera = Date.now();
        dibujarControles();
      });
    }
    function aplicar() {
      var t = pista_(); if (!t || !t.applyConstraints) return Promise.resolve();
      var a = { focusMode: 'continuous' }; if (ajuste.zoom) a.zoom = ajuste.zoom; if (ajuste.torch !== undefined) a.torch = ajuste.torch;
      return t.applyConstraints({ advanced: [a] }).catch(function () {});
    }
    var capaz = {
      getRunningTrackCameraCapabilities: function () {
        var t = pista_(), c = (t && t.getCapabilities && t.getCapabilities()) || {};
        return {
          zoomFeature: function () { return { isSupported: function () { return !!c.zoom; }, min: function () { return c.zoom.min; }, max: function () { return c.zoom.max; }, apply: function (v) { ajuste.zoom = v; return aplicar(); } }; },
          torchFeature: function () { return { isSupported: function () { return !!c.torch; }, apply: function (v) { ajuste.torch = v; return aplicar(); } }; }
        };
      },
      applyVideoConstraints: aplicar
    };
    function dibujarControles() {
      var extra = ctrl.querySelector('.enlace');
      controles(capaz, visor, ctrl); botonFoto(visor, ctrl, alFoto); if (extra) ctrl.appendChild(extra);
      if (!navigator.mediaDevices.enumerateDevices) return;
      navigator.mediaDevices.enumerateDevices().then(function (l) {
        if (!vivo) return;
        var cams = l.filter(function (d) { return d.kind === 'videoinput' && d.deviceId && d.label && !/front|frontal|delant|selfie|user/i.test(d.label); });
        if (cams.length < 2 || ctrl.querySelector('[data-cam]')) return;
        var b = document.createElement('span'), fila = ctrl.querySelector('.de');
        if (!fila) { fila = document.createElement('div'); fila.className = 'de'; ctrl.insertBefore(fila, ctrl.firstChild); }
        b.setAttribute('data-cam', '1'); b.textContent = 'Otra cámara'; fila.appendChild(b);
        b.onclick = function () {
          var t = pista_(), act = (t && t.getSettings && t.getSettings().deviceId) || LS.getItem('bod_cam') || '', i = cams.map(function (c) { return c.deviceId; }).indexOf(act);
          LS.setItem('bod_cam', cams[(i + 1) % cams.length].deviceId);
          soltar(); encender().catch(function (e) { aviso(errorCamara(e), 'mal'); });
        };
      }).catch(function () {});
    }
    // Solo lo que está dentro del recuadro, pero con todos los puntos que da la cámara. giro: para códigos inclinados
    function recorte(giro) {
      var vw = video.videoWidth, vh = video.videoHeight, an = video.clientWidth || 346;
      if (!vw || !vh) return null;
      var k = vw / an, w = Math.min(vw, Math.round(an * 0.92 * k)), h = Math.min(vh, Math.round(Math.max(60, Math.min(an * 0.9 * 0.4, 150)) * k));
      var e = Math.min(1, 1600 / w);
      var lw = Math.round(w * e), lh = Math.round(h * e), a = (giro || 0) * Math.PI / 180;
      lienzo.width = lw; lienzo.height = giro ? Math.round(Math.min(lw * 0.7, lw * Math.abs(Math.sin(a)) + lh * Math.cos(a))) : lh;
      if (giro) { g.fillStyle = '#888'; g.fillRect(0, 0, lw, lienzo.height); g.translate(lw / 2, lienzo.height / 2); g.rotate(a); g.translate(-lw / 2, -lh / 2); }
      g.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, lw, lh);
      g.setTransform(1, 0, 0, 1, 0, 0);
      return g.getImageData(0, 0, lienzo.width, lienzo.height);
    }
    // Si se ven varios códigos, el más cercano a la línea roja
    function delCentro(l) {
      var y = lienzo.height / 2, d = function (r) { var p = r.position; return Math.abs((p.topLeft.y + p.topRight.y + p.bottomLeft.y + p.bottomRight.y) / 4 - y); };
      return l.slice().sort(function (a, b) { return d(a) - d(b); })[0];
    }
    // Intentos distintos (medidos el 16/12 con 28 códigos difíciles, out/lector-banco). Cada uno tarda parecido; cuando uno
    // lee algo, se repite el mismo para confirmar la segunda lectura.
    var RAPIDOS = ['normal', 'zonas'], TODOS = ['normal', 'zonas', 'g-20', 'normal', 'brillo', 'g20', 'zonas', 'lado', 'g-45', 'normal', 'negro', 'g45'];
    function intento(tipo) {
      var m = /^g(-?\d+)$/.exec(tipo), d = recorte(m ? +m[1] : 0);
      if (!d) return null;
      if (tipo === 'zonas') d = porZonas(promediar(d, 14), 80, false);
      if (tipo === 'negro') d = porZonas(promediar(d, 14), 80, true);
      if (tipo === 'brillo') d = porZonas(d, 60, false);
      return leerBarras(d, tipo === 'lado').then(function (l) {
        return sinPedazos(l, tipo, recorte);
      });
    }
    var vuelta = 0, repetir = '';
    function mirar() {
      if (!vivo) return;
      var otra = function (ms) { if (vivo) reloj = setTimeout(mirar, ms); };
      if (document.visibilityState === 'hidden' || !flujo || video.readyState < 2) return otra(150);
      // Los intentos inclinados, de lado y en negativo entran solo si lleva rato sin leer
      var plan = Date.now() - tEspera > 700 ? TODOS : RAPIDOS, tipo = repetir || plan[vuelta++ % plan.length], p = null;
      try { p = intento(tipo); } catch (e) {}
      if (!p) return otra(100);
      p.then(function (l) {
        if (!vivo) return;
        fallosMotor = 0;
        var c = l.length ? delCentro(l) : null;
        repetir = c ? tipo : '';
        if (c && segura(textoBarra(c), esDebil(c))) { tEspera = Date.now(); pista.style.display = 'none'; }
        else if (Date.now() - tEspera > 3500) { pista.textContent = '¿No lee? Acércate o aléjate un poco, evita el brillo, o prueba el zoom y la luz.'; pista.style.display = 'block'; }
        otra(35);
      }, function () {
        if (++fallosMotor === 15 && vivo) aviso('El lector nuevo falla en este celular. Toca "Usar el anterior".', 'mal');
        otra(200);
      });
    }
    function alVolver() {
      if (!vivo || document.visibilityState === 'hidden') return;
      var t = pista_();
      if (!t || t.readyState === 'ended') { soltar(); encender().catch(function () {}); }
      else { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
      tEspera = Date.now();
    }
    function parar() {
      vivo = false; clearTimeout(reloj); document.removeEventListener('visibilitychange', alVolver);
      soltar(); video.srcObject = null; visor.classList.remove('nuevo', 'vista'); pista.style.display = 'none';
      return Promise.resolve();
    }
    document.addEventListener('visibilitychange', alVolver);
    return encender().then(function () { mirar(); return { stop: parar, clear: function () { if (!vivo && video.parentNode === div) div.removeChild(video); } }; },
      function (e) { parar(); visor.style.display = 'none'; ctrl.innerHTML = ''; div.innerHTML = ''; throw e; });
  }
  // Todos los códigos de barras de una foto, con el motor nuevo
  function barrasNuevo(file) {
    var m = usarNuevo() ? motorNuevo() : null;
    if (!m) return Promise.resolve([]);
    return m.then(function () {
      return new Promise(function (ok, mal) {
        var u = URL.createObjectURL(file), im = new Image();
        im.onload = function () {
          try {
            var k = Math.min(1, 2600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
            c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
            var x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height);
            ok(x.getImageData(0, 0, c.width, c.height));
          } catch (e) { mal(e); }
          URL.revokeObjectURL(u);
        };
        im.onerror = function () { URL.revokeObjectURL(u); mal(new Error('foto')); };
        im.src = u;
      });
    }).then(function (d) { return leerBarras(d, true, 6); }).then(function (l) {
      var ya = {}; return l.filter(function (r) { return !esDebil(r); }).map(textoBarra).filter(function (t) { if (ya[t]) return false; ya[t] = 1; return true; });
    }).catch(function () { return []; });
  }
  // Lector anterior (html5-qrcode): respaldo
  function abrirAnterior(divId, alLeer, alFoto) {
    var div = $(divId), visor = visorDe(div), ctrl = visor.nextSibling;
    visor.style.display = 'block'; visor.classList.remove('vista'); ctrl.innerHTML = '';
    var l = new Html5Qrcode(divId, { formatsToSupport: formatos(), experimentalFeatures: { useBarCodeDetectorIfSupported: true }, useBarCodeDetectorIfSupported: true, verbose: false });
    var st = { cand: '', n: 0, tCand: 0, acc: '', tAcc: 0 }, verdeT = null;
    var alLeerSeguro = function (txt) {
      txt = String(txt || '').trim();
      if (!txt) return;
      var ahora = Date.now();
      if (txt === st.acc && ahora - st.tAcc < 1000) { st.tAcc = ahora; marcar(); return; }   // la misma etiqueta sigue ahí
      if (txt === st.cand && ahora - st.tCand < 800) st.n++; else { st.cand = txt; st.n = 1; }
      st.tCand = ahora;
      if (st.n < 2) return;
      st.acc = txt; st.tAcc = ahora; st.cand = ''; st.n = 0;
      marcar();
      alLeer(txt);
    };
    function marcar() {
      visor.classList.add('vista');
      clearTimeout(verdeT); verdeT = setTimeout(function () { visor.classList.remove('vista'); }, 1000);
    }
    var caja = function (w, h) { var bw = Math.floor(w * 0.9); return { width: bw, height: Math.max(60, Math.min(Math.floor(bw * 0.4), 150)) }; };
    return l.start({ facingMode: 'environment' }, {
      fps: 20, qrbox: caja, disableFlip: true,
      videoConstraints: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 }, advanced: [{ focusMode: 'continuous' }] }
    }, alLeerSeguro, function () {}).then(function () {
      controles(l, visor, ctrl);
      if (alFoto && S.cap >= 4) {
        var bf = document.createElement('button');
        bf.className = 'btn naranja'; bf.textContent = 'No tiene barras o no lee: leer el código escrito';
        bf.onclick = function () { var d = cuadro(visor); if (d) alFoto(d); else aviso('La cámara todavía no está lista.', 'mal'); };
        ctrl.appendChild(bf);
      }
      return l;
    });
  }
  // Lo que se ve en la cámara en este momento, como foto
  function cuadro(visor) {
    var v = visor.querySelector('video');
    if (!v || !v.videoWidth) return '';
    var k = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }
  // Zoom y linterna (si el celular los tiene). Tocar el visor vuelve a enfocar.
  function controles(l, visor, ctrl) {
    var cap = null;
    try { cap = l.getRunningTrackCameraCapabilities(); } catch (e) {}
    var h = '';
    var z = cap && cap.zoomFeature && cap.zoomFeature();
    if (z && z.isSupported() && z.max() >= 1.5) {
      var pasos = [1, 1.5, 2, 3].filter(function (x) { return x >= z.min() && x <= z.max(); });
      var elegido = parseFloat(LS.getItem('bod_zoom') || '1.5');
      if (pasos.indexOf(elegido) === -1) elegido = pasos[0];
      h += '<span class="t">Zoom</span>' + pasos.map(function (x) { return '<span data-z="' + x + '"' + (x === elegido ? ' class="on"' : '') + '>' + x + 'x</span>'; }).join('');
      try { z.apply(elegido); } catch (e) {}
    }
    var t = cap && cap.torchFeature && cap.torchFeature();
    var hayLuz = !!(t && t.isSupported()), luzOn = hayLuz && LS.getItem('bod_luz') === '1';
    if (luzOn) try { t.apply(true); } catch (e) { luzOn = false; }   // si la dejó prendida la última vez, se prende sola
    ctrl.innerHTML = (h ? '<div class="de">' + h + '</div>' : '') + (hayLuz ? '<button type="button" class="btn luz' + (luzOn ? ' on' : '') + '" data-t="1">' + (luzOn ? 'Apagar linterna' : 'Prender linterna') + '</button>' :
      '<div class="sinluz">Este celular no deja prender la linterna desde la página. Si está oscuro, acerca el producto a una luz.</div>');
    Array.prototype.forEach.call(ctrl.querySelectorAll('[data-z]'), function (b) {
      b.onclick = function () {
        var v = parseFloat(b.getAttribute('data-z'));
        try { z.apply(v); LS.setItem('bod_zoom', String(v)); } catch (e) {}
        Array.prototype.forEach.call(ctrl.querySelectorAll('[data-z]'), function (o) { o.classList.toggle('on', o === b); });
      };
    });
    var bt = ctrl.querySelector('[data-t]');
    if (bt) bt.onclick = function (ev) {
      if (ev) ev.stopPropagation();
      var on = !bt.classList.contains('on');
      try { t.apply(on); bt.classList.toggle('on', on); bt.textContent = on ? 'Apagar linterna' : 'Prender linterna'; LS.setItem('bod_luz', on ? '1' : '0'); } catch (e) {}
    };
    visor.onclick = function () { try { l.applyVideoConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () {}); } catch (e) {} };
  }
  function cerrarLector(l) {
    Array.prototype.forEach.call(document.querySelectorAll('.visor'), function (v) { v.style.display = 'none'; if (v.nextSibling && v.nextSibling.classList) v.nextSibling.innerHTML = ''; });
    if (!l) return Promise.resolve();
    return l.stop().then(function () { l.clear(); }).catch(function () {});
  }
  function errorCamara(e) {
    var m = String((e && (e.name || e.message)) || e);
    if (/NotAllowed|Permission/i.test(m)) return 'El celular no dio permiso para la cámara. Toca el candado de la barra de direcciones y permite la cámara.';
    return 'No pude abrir la cámara: ' + esc(m);
  }

  // ---------- entrar ----------
  // Sin credencial (pedido del cliente 12/12): el enlace de la bodega trae una llave (?k=); con ella se entra solo con el
  // nombre, y el celular lo recuerda. Sin llave, se entra con la credencial como antes.
  function vistaEntrar(msg) {
    mostrar('vEntrar');
    $('entrarMsg').innerHTML = msg ? '<span class="mal">' + esc(msg) + '</span>' : '';
    $('cred').value = '';
    $('entrarNombre').style.display = S.llave ? 'block' : 'none';
    $('entrarCred').style.display = S.llave ? 'none' : 'block';
    $('sinEnlace').style.display = S.llave ? 'none' : 'block';
    if (S.llave && !$('miNombre').value) $('miNombre').value = LS.getItem('bod_minombre') || '';
  }
  function entrarConNombre(auto) {
    var n = String($('miNombre').value || '').trim();
    if (n.length < 2) { if (!auto) $('entrarMsg').innerHTML = '<span class="mal">Escribe tu nombre.</span>'; return; }
    $('entrarMsg').innerHTML = 'Entrando…';
    api({ accion: 'entrar', llave: S.llave, nombre: n }).then(function (r) {
      S.token = r.token; S.nombre = r.nombre;
      LS.setItem('bod_token', r.token); LS.setItem('bod_nombre', r.nombre); LS.setItem('bod_minombre', n);
      inicio();
    }).catch(function (e) {
      if (/enlace no sirve/.test(e.message)) { S.llave = ''; LS.removeItem('bod_llave'); vistaEntrar(e.message); return; }
      $('entrarMsg').innerHTML = '<span class="mal">' + esc(e.message) + '</span>';
    });
  }
  function entrar(cod) {
    cod = String(cod || '').trim();
    if (!cod) return;
    $('entrarMsg').innerHTML = 'Verificando…';
    api({ accion: 'entrar', credencial: cod }).then(function (r) {
      cerrarLector(S.lectorCred); S.lectorCred = null; $('bCredCam').style.display = 'block';
      S.token = r.token; S.nombre = r.nombre;
      LS.setItem('bod_token', r.token); LS.setItem('bod_nombre', r.nombre);
      inicio();
    }).catch(function (e) { $('entrarMsg').innerHTML = '<span class="mal">' + esc(e.message) + '</span>'; S.leyendoCred = false; });
  }
  function credCamara() {
    $('bCredCam').style.display = 'none';
    abrirLector('lectorCred', function (t) { if (S.leyendoCred) return; S.leyendoCred = true; pito(true); entrar(t); })
      .then(function (l) { S.lectorCred = l; })
      .catch(function (e) { $('bCredCam').style.display = 'block'; $('entrarMsg').innerHTML = '<span class="mal">' + errorCamara(e) + '</span>'; });
  }
  function salir(msg) {
    cerrarLector(S.lector); S.lector = null;
    S.token = ''; S.nombre = ''; LS.removeItem('bod_token'); LS.removeItem('bod_nombre');
    // Con el enlace y el nombre guardado, se vuelve a entrar solo (la sesión dura 24 h)
    if (S.llave && LS.getItem('bod_minombre')) { S.autoIntento = false; return inicio(); }
    vistaEntrar(msg || '');
  }

  // ---------- lista de facturas ----------
  function vistaLista() {
    cerrarLector(S.lector); S.lector = null;
    soltarFactura();
    S.fac = null;
    if (history.replaceState) history.replaceState(null, '', location.pathname);
    mostrar('vLista');
    $('listaFacturas').innerHTML = '<div class="gris">Cargando facturas…</div>';
    api({ accion: 'facturas' }).then(function (r) { S.cap = r.cap || 0; S.facturas = r.facturas; if (r.codEtq) S.codEtq = r.codEtq; S.peTodos = r.porEncontrar || []; codEtqSubir(); $('cajaLibre').style.display = S.cap >= 2 ? 'block' : 'none'; $('cajaAud').style.display = $('cartones').style.display = S.cap >= 4 ? 'block' : 'none'; $('cajaProv').style.display = S.cap >= 6 ? 'block' : 'none'; $('cajaOrd').style.display = S.cap >= 7 ? 'block' : 'none'; pintarBodCamino(r.bodegaCamino); pintarLocalLibre(); pintarLista(); })
      .catch(function (e) { $('listaFacturas').innerHTML = '<div class="mal">' + esc(e.message) + '</div>'; });
  }
  function pintarLista() {
    var q = norm($('buscarFac').value);
    var l = S.facturas.filter(function (f) { return !q || norm(f.proveedor + ' ' + f.numero).indexOf(q) !== -1; });
    $('listaFacturas').innerHTML = (q ? '' : (S.cap >= 19 ? '<button class="btn" id="bSinFac" style="background:#7c3aed; color:#fff; margin-bottom:10px">' + (S.cap >= 20 ? 'Ingreso sin factura (VCH, remate…)' : 'Ingreso sin factura (VCH)') + '</button>' : '') + peListaHtml()) + (l.length ? l.map(function (f) {
      return '<div class="fac" data-id="' + esc(f.id) + '"><div class="fprov">' + esc(f.proveedor) + '</div>' +
        '<div class="fdet">' + (f.sinFactura ? '<b>Sin factura</b> ' : 'N° ') + esc(f.numero) + ' · ' + esc(f.fecha) + ' · ' + f.productos + ' productos (' + f.unidades + ' u.)</div>' +
        (f.total > 0 ? '<div class="ftot">Total ' + dinero(f.total) + '</div>' : '') +
        '<div class="fdet">' + (f.contados ? '<span class="chip azul">Contados ' + f.contados + ' de ' + f.productos + '</span> ' : '') +
        (f.revisados ? '<span class="chip verde">Confirmados ' + f.revisados + '</span> ' : '') +
        (f.estado === 'POR REVISAR' ? '<span class="chip gris">Por revisar</span>' : '') + (f.porEncontrar && S.cap >= 18 ? ' <span class="chip" style="background:#7c3aed; color:#fff">Por encontrar ' + f.porEncontrar + '</span>' : '') + '</div></div>';
    }).join('') : '<div class="gris">No hay facturas por revisar' + (q ? ' con esa búsqueda' : '') + '.' + (q && S.cap >= 4 ? ' Si es un producto, toca <b>Buscar producto</b>.' : '') + '</div>');
    Array.prototype.forEach.call(document.querySelectorAll('.fac'), function (d) { d.onclick = function () { abrirFactura(d.getAttribute('data-id')).catch(function () {}); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pet]'), function (d) { d.onclick = function () { peAbrirDeLista(S.peTodos[+d.getAttribute('data-pet')]); }; });
    if ($('bSinFac')) $('bSinFac').onclick = sfPanel;
  }

  // ---------- 29/12 (3): ingreso sin factura ----------
  function sfBanner() { var f = S.fac.factura; return f.sinFactura ? '<div class="res faltan"><b>Ingreso sin factura ' + esc(f.numero) + '</b>: solo suma al stock. No va al Gestor, no hay crédito por faltante ni devolución.</div>' : ''; }
  function sfBorrador() { try { return JSON.parse(LS.getItem('bod_sf') || 'null') || { prov: '', items: [] }; } catch (e) { return { prov: '', items: [] }; } }
  function sfPanel() {
    var b = sfBorrador();
    S.sf = { prov: b.prov || '', items: Array.isArray(b.items) ? b.items : [], res: null, origen: b.origen || '', nota: b.nota || '', provOtro: b.provOtro || '', provVch: 'IMPORTADORA VCH' };
    if (S.cap >= 20) {
      if (!S.sf.items.length) { S.sf.origen = ''; S.sf.prov = ''; S.sf.provOtro = ''; S.sf.nota = ''; }   // ingreso nuevo: empieza sin nada elegido
      if (!S.sf.origen) {
        var pu = String(S.sf.prov || '').toUpperCase().trim();
        if (pu && S.sf.items.length) { S.sf.origen = /\bVCH\b/.test(pu) ? 'VCH' : pu === 'REMATE' ? 'REMATE' : 'OTRO'; if (S.sf.origen === 'OTRO') S.sf.provOtro = S.sf.prov; }
        else S.sf.prov = '';
      }
      api({ accion: 'sinFacturaDatos' }).then(function (r) {
        if (!S.sf || !r.proveedor) return;
        S.sf.provVch = r.proveedor;
        if (S.sf.origen === 'VCH' && S.sf.prov !== r.proveedor) { S.sf.prov = r.proveedor; if ($('sfProv')) $('sfProv').value = r.proveedor; sfGuardar(); }
      }).catch(function () {});
    } else if (!S.sf.prov) api({ accion: 'sinFacturaDatos' }).then(function (r) { if (S.sf && !S.sf.prov) { S.sf.prov = r.proveedor; if ($('sfProv')) $('sfProv').value = r.proveedor; } }).catch(function () {});
    sfPintar();
  }
  function sfGuardar() { LS.setItem('bod_sf', JSON.stringify({ prov: S.sf.prov, items: S.sf.items, origen: S.sf.origen, nota: S.sf.nota, provOtro: S.sf.provOtro || '' })); }
  // 30/12 (remate2-3012): de dónde viene + proveedor + nota; tocar un botón solo redibuja esta parte
  function sfProvDe(o) { var s = S.sf; return o === 'VCH' ? (s.provVch || 'IMPORTADORA VCH') : o === 'REMATE' ? 'REMATE' : (s.provOtro || ''); }
  function sfOriHtml() {
    var s = S.sf;
    if (S.cap < 20) return '<div class="fdet" style="margin-top:8px"><b>Proveedor</b></div><input id="sfProv" type="text" class="nov" value="' + esc(s.prov) + '">';
    var fijo = s.origen && s.origen !== 'OTRO';
    return '<div class="fdet" style="margin-top:8px"><b>¿De dónde viene?</b></div><div style="display:flex; gap:6px">' +
      [['VCH', 'VCH'], ['REMATE', 'Remate'], ['OTRO', 'Otro']].map(function (o) { return '<button class="btn ' + (s.origen === o[0] ? 'azul' : 'gris') + '" style="flex:1; margin:0" data-sfo="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      (s.origen ? '<div class="fdet" style="margin-top:8px"><b>Proveedor</b>' + (fijo ? '' : ' (escríbelo)') + '</div><input id="sfProv" type="text" class="nov" value="' + esc(s.prov) + '"' + (fijo ? ' readonly style="background:#eee; color:#555"' : ' placeholder="Nombre del proveedor"') + '>'
        : '<div class="fdet" style="color:#b45309">Elige de dónde viene la mercadería.</div>') +
      '<div class="fdet" style="margin-top:8px"><b>Nota (opcional)</b></div><input id="sfNota" type="text" class="nov" maxlength="200" placeholder="Ej. remate del 30/12" value="' + esc(s.nota) + '">';
  }
  function sfBindOri() {
    var s = S.sf;
    if ($('sfProv')) $('sfProv').oninput = function () { s.prov = this.value; if (s.origen === 'OTRO') s.provOtro = this.value; sfGuardar(); };
    if ($('sfNota')) $('sfNota').oninput = function () { s.nota = this.value; sfGuardar(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-sfo]'), function (z) { z.onclick = function () {
      if (s.origen === 'OTRO') s.provOtro = s.prov;
      s.origen = z.getAttribute('data-sfo'); s.prov = sfProvDe(s.origen); sfGuardar();
      $('sfOri').innerHTML = sfOriHtml(); sfBindOri();
      if (s.origen === 'OTRO' && !s.prov && $('sfProv')) $('sfProv').focus();
    }; });
  }
  // 30/12 (remate-3012): precio de venta; costo + 40 % sugerido (decisión del cliente)
  function sfNumCel(v) { var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
  function sfSugCel(x) { var c = sfNumCel(x.costo); return c > 0 ? Math.round(c * 1.4 * 100) / 100 : 0; }
  function sfNotaPrecio(x) {
    var s = sfSugCel(x), p = sfNumCel(x.precio), out = [];
    if (x.codigoInv && x.precioActual > 0) out.push('Ahora $' + Number(x.precioActual).toFixed(2));
    if (x.codigoInv && p > 0 && Math.abs(p - (Number(x.precioActual) || 0)) > 0.004) out.push('<b>cambia para todos los locales</b>');
    if (s > 0 && Math.abs(s - p) > 0.004) out.push('costo + 40 % = $' + s.toFixed(2));
    return out.join(' · ');
  }
  function sfPintar() {
    var s = S.sf, und = s.items.reduce(function (a, x) { return a + (parseInt(x.cantidad, 10) || 0); }, 0);
    $('editor').innerHTML = '<div class="ecaja"><h2>Ingreso sin factura</h2><div class="fdet">' + (S.cap >= 20 ? 'Para mercadería sin factura: la que trae IMPORTADORA VCH, remates, subastas u otras. No va al Gestor; lo que tenga costo cuenta en el cupo de compras.' : 'Para mercadería que llega sin factura (la que trae IMPORTADORA VCH). Solo suma al stock: no va al Gestor, no hay crédito ni devolución.') + '</div>' +
      '<div id="sfOri">' + sfOriHtml() + '</div>' +
      '<h2 class="sep">Agregar productos</h2><input id="sfQ" type="text" class="nov" placeholder="Código o descripción">' +
      '<div class="fila2"><button class="btn azul" id="sfBus">Buscar</button><button class="btn gris" id="bSfCam">Cámara</button></div><div id="lectorSf"></div><div id="sfRes"></div>' +
      '<h2 class="sep">Lo que llegó (' + s.items.length + ' productos, ' + und + ' u.)</h2>' +
      (s.items.length ? s.items.map(function (x, i) {
        return '<div class="caja" style="margin:6px 0"><div class="icod">' + esc(x.codigo) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' + (x.codigoInv ? '' : '<div class="isininv">Nuevo: se crea al revisar el ingreso.</div>') +
          '<div class="rep"><label>Llegaron<input type="number" inputmode="numeric" min="1" data-sfn="' + i + '" value="' + esc(x.cantidad) + '"></label><label>Costo c/u (opcional)<input type="number" inputmode="decimal" min="0" step="0.01" data-sfc="' + i + '" value="' + esc(x.costo) + '"></label>' +
          (S.cap >= 20 ? '<label>Precio de venta' + (x.codigoInv ? '' : ' (obligatorio)') + '<input type="number" inputmode="decimal" min="0" step="0.01" data-sfpr="' + i + '" value="' + esc(x.precio || '') + '"></label>' : '') + '</div>' +
          (S.cap >= 20 ? '<div class="fdet" data-sfnp="' + i + '">' + sfNotaPrecio(x) + '</div>' : '') +
          (x.costoDe ? '<div class="fdet">Costo de ' + esc(x.costoDe) + '</div>' : '') + '<button class="btn gris" data-sfq="' + i + '">Quitar</button></div>';
      }).join('') : '<div class="gris">Todavía no hay productos.</div>') +
      '<div id="sfMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="sfNo">Cerrar</button><button class="btn verde" id="sfSi"' + (s.items.length ? '' : ' disabled') + '>Crear y revisar</button></div></div>';
    $('editor').style.display = 'block';
    sfBindOri();
    $('sfQ').onkeydown = function (e) { if (e.key === 'Enter') sfBuscar(this.value); };
    $('sfBus').onclick = function () { sfBuscar($('sfQ').value); };
    $('bSfCam').onclick = function () { alternarCamara('bSfCam', 'lectorSf', function (cod) { $('sfQ').value = cod; sfBuscar(cod); }); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-sfn]'), function (z) { z.oninput = function () { s.items[+z.getAttribute('data-sfn')].cantidad = z.value; sfGuardar(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sfc]'), function (z) { z.oninput = function () {
      var i = +z.getAttribute('data-sfc'), x = s.items[i]; x.costo = z.value;
      if (S.cap >= 20 && !x.codigoInv && !x.precioTocado) { var sg = sfSugCel(x); x.precio = sg ? sg.toFixed(2) : ''; var e = document.querySelector('[data-sfpr="' + i + '"]'); if (e) e.value = x.precio; }
      var n = document.querySelector('[data-sfnp="' + i + '"]'); if (n) n.innerHTML = sfNotaPrecio(x);
      sfGuardar(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sfpr]'), function (z) { z.oninput = function () {
      var i = +z.getAttribute('data-sfpr'), x = s.items[i]; x.precio = z.value; x.precioTocado = String(z.value).trim() !== '';
      var n = document.querySelector('[data-sfnp="' + i + '"]'); if (n) n.innerHTML = sfNotaPrecio(x); sfGuardar(); }; });

    Array.prototype.forEach.call(document.querySelectorAll('[data-sfq]'), function (z) { z.onclick = function () { s.items.splice(+z.getAttribute('data-sfq'), 1); sfGuardar(); sfPintar(); }; });
    $('sfNo').onclick = function () { if (S.otro) cerrarOtro(); cerrarEditor(); };
    $('sfSi').onclick = sfCrear;
  }
  function sfAgregar(p) {
    var s = S.sf, ya = s.items.filter(function (x) { return x.codigoInv === p.codigo; })[0];
    if (ya) ya.cantidad = (parseInt(ya.cantidad, 10) || 0) + 1;
    else s.items.push({ codigoInv: p.codigo, codigo: p.codigo, descripcion: p.descripcion, cantidad: 1, costo: p.costo > 0 ? Number(p.costo).toFixed(2) : '', costoDe: p.costo > 0 ? p.costoDe || '' : '',
      precioActual: Number(p.precio) || 0, precio: Number(p.precio) > 0 ? Number(p.precio).toFixed(2) : '' });
    sfGuardar(); pito(true); aviso(esc(p.codigo) + (ya ? ': ' + ya.cantidad : ' agregado'));
    sfPintar();
  }
  function sfBuscar(q) {
    q = String(q || '').trim();
    if (q.length < 2) return aviso('Escribe el código o la descripción.', 'mal');
    var div = $('sfRes'); div.innerHTML = '<div class="gris">Buscando…</div>';
    api({ accion: 'buscarLibre', q: q }).then(function (r) {
      var l = r.items || [], n = norm(q);
      var igual = l.filter(function (p) { return norm(p.codigo) === n || norm(p.alterno) === n; });
      if (igual.length === 1) return sfAgregar(igual[0]);
      var cod = /\d/.test(q) && !/\s/.test(q) ? q.toUpperCase() : '', desc = cod ? '' : q.toUpperCase();
      div.innerHTML = (l.length ? '<div class="fdet"><b>Toca el producto:</b></div>' + l.slice(0, 8).map(function (p, j) { return '<div class="cand" data-sfp="' + j + '"><b>' + esc(p.codigo) + '</b> · ' + esc(p.descripcion) + '</div>'; }).join('') : '<div class="res malo">"' + esc(q) + '" no está en el inventario.</div>') +
        '<div class="fdet" style="margin-top:6px">¿Es nuevo? Se agrega así y se crea al revisar:</div><input id="sfNCod" type="text" class="nov" placeholder="Código" value="' + esc(cod) + '"><input id="sfNDesc" type="text" class="nov" placeholder="Descripción" value="' + esc(desc) + '"><button class="btn naranja" id="sfNuevo">Agregar como nuevo</button>';
      Array.prototype.forEach.call(div.querySelectorAll('[data-sfp]'), function (z) { z.onclick = function () { sfAgregar(l[+z.getAttribute('data-sfp')]); }; });
      $('sfNuevo').onclick = function () {
        var c = $('sfNCod').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), d = $('sfNDesc').value.trim().toUpperCase();
        if (!c || !d) return aviso('Escribe el código y la descripción.', 'mal');
        var ya = S.sf.items.filter(function (x) { return !x.codigoInv && norm(x.codigo) === norm(c); })[0];
        if (ya) ya.cantidad = (parseInt(ya.cantidad, 10) || 0) + 1; else S.sf.items.push({ codigo: c, descripcion: d, cantidad: 1, costo: '' });
        sfGuardar(); sfPintar();
      };
    }).catch(function (e) { div.innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
  }
  function sfCrear() {
    var s = S.sf, b = $('sfSi');
    var mal = s.items.filter(function (x) { return !(parseInt(x.cantidad, 10) >= 1); })[0];
    if (mal) { $('sfMsg').innerHTML = '<div class="res malo">Revisa cuántas llegaron de ' + esc(mal.codigo) + '.</div>'; return; }
    if (S.cap >= 20 && !s.origen) { $('sfMsg').innerHTML = '<div class="res malo">Elige de dónde viene: VCH, Remate u Otro.</div>'; return; }
    if (S.cap >= 20 && !String(s.prov || '').trim()) { $('sfMsg').innerHTML = '<div class="res malo">Escribe el proveedor.</div>'; return; }
    var sinP = S.cap >= 20 && s.items.filter(function (x) { return !x.codigoInv && !(sfNumCel(x.precio) > 0); })[0];
    if (sinP) { $('sfMsg').innerHTML = '<div class="res malo">Escribe el precio de venta de ' + esc(sinP.codigo) + ' (es nuevo).</div>'; return; }
    var camb = S.cap >= 20 ? s.items.filter(function (x) { return x.codigoInv && sfNumCel(x.precio) > 0 && Math.abs(sfNumCel(x.precio) - (Number(x.precioActual) || 0)) > 0.004; }).length : 0;
    if (camb && !b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = 'Cambia el precio de ' + camb + ' para todos: toca otra vez'; return; }
    b.disabled = true; b.textContent = 'Creando…';
    api({ accion: 'ingresoSinFactura', proveedor: s.prov, nota: s.nota || '', precios: S.cap >= 20, local: nombreLocal(localEtq()).replace(/^Matriz /, ''), items: s.items.map(function (x) { return { codigoInv: x.codigoInv || '', codigo: x.codigo, descripcion: x.descripcion, cantidad: parseInt(x.cantidad, 10), costo: x.costo, precio: S.cap >= 20 ? x.precio || '' : '' }; }) })
      .then(function (r) {
        LS.removeItem('bod_sf'); S.sf = null;
        if (S.otro) cerrarOtro();
        $('editor').style.display = 'none'; $('editor').innerHTML = '';
        aviso(esc(r.mensaje));
        abrirFactura(r.id).then(function () { $('resultado').innerHTML = '<div class="res ok">' + esc(r.mensaje) + ' Toca "Confirmar lo contado" para subirlo al stock.</div>'; }).catch(function () {});
      }).catch(function (e) { b.disabled = false; delete b.dataset.seguro; b.textContent = 'Crear y revisar'; $('sfMsg').innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
  }

  // 29/12: lo que está por encontrar en todas las facturas (también las ya terminadas)
  function peListaHtml() {
    var l = S.cap >= 18 ? S.peTodos || [] : [];
    if (!l.length) return '';
    return '<div class="caja" style="border:2px solid #7c3aed; margin-bottom:10px"><b>Por encontrar (' + l.length + ')</b><div class="fdet">Llegaron menos, pero lo que falta debe estar en otra caja. Toca uno para marcar La encontré o No apareció.</div>' +
      l.map(function (x, i) { return '<div class="cand" data-pet="' + i + '"><div class="icod">' + esc(x.codigo) + ' · ' + x.cantidad + ' por encontrar</div><div class="idesc">' + esc(x.descripcion) + '</div><div class="fdet">' + esc(x.proveedor) + ' · N° ' + esc(x.numero) + ' · ' + esc(x.fecha) + (x.terminada ? ' · ya terminada' : '') + '</div></div>'; }).join('') + '</div>';
  }
  function peAbrirDeLista(x) {
    if (!x) return;
    abrirFactura(x.id).then(function () {
      S.filtro = 'todos'; S.q = x.codigo; $('buscarItem').value = S.q; pintarItems();
      editar(x.linea);
    }).catch(function () {});
  }

  // ---------- factura ----------
  function colaKey(id) { return 'bod_cola_' + id; }
  function leerCola(id) { try { return JSON.parse(LS.getItem(colaKey(id)) || '{}'); } catch (e) { return {}; } }
  function guardarCola(id, c) { if (Object.keys(c).length) LS.setItem(colaKey(id), JSON.stringify(c)); else LS.removeItem(colaKey(id)); }
  function abrirFactura(id) {
    mostrar('vFactura');
    S.elegir = null; ponerDe(1); S.ultima = ''; S.leidos = []; S.codLin = {};
    if (history.replaceState) history.replaceState(null, '', location.pathname + '?f=' + encodeURIComponent(id));
    $('facCab').innerHTML = '<div class="gris">Abriendo la factura…</div>';
    $('items').innerHTML = ''; $('resultado').innerHTML = '';
    return api({ accion: 'abrir', id: id }).then(function (r) {
      S.fac = r;
      S.cap = r.cap || 0; S.presencia = []; if (r.codEtq) S.codEtq = r.codEtq;
      pintarFactura(); S.ordFac = null; traerOrdFac(true);
      if (Object.keys(leerCola(id)).length) enviar();
      pulso();
      return r;
    }).catch(function (e) { $('facCab').innerHTML = '<div class="mal">' + esc(e.message) + '</div><button class="btn gris" id="bVolverErr">← Facturas</button>'; $('bVolverErr').onclick = vistaLista; throw e; });
  }
  function contado(linea) {
    var k = String(linea), c = S.fac.conteo[k] ? S.fac.conteo[k].contado : 0, p = leerCola(S.fac.factura.id)[k];
    if (p) c = p.poner !== undefined ? p.poner + (p.suma || 0) : c + (p.suma || 0);
    return Math.max(0, c);
  }
  // Reparto y novedad de una línea: lo que falta mandar vale más que lo guardado
  function detalle(linea) {
    var k = String(linea), g = S.fac.conteo[k], p = leerCola(S.fac.factura.id)[k];
    return { tiene: !!(g || p), reparto: (p && p.reparto !== undefined ? p.reparto : g && g.reparto) || {}, novedad: (p && p.novedad !== undefined ? p.novedad : g && g.novedad) || '' };
  }
  function sumaRep(r) { return Object.keys(r || {}).reduce(function (a, l) { return a + (Number(r[l]) || 0); }, 0); }
  function textoRep(r) { return DESTINOS.filter(function (l) { return r[l] > 0; }).map(function (l) { return l + ' ' + Number(r[l]); }).join(' · '); }
  function dinero(n) { return '$' + (Number(n) || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  // 18/12: al repartir, la orden (cartón) de cada sucursal en grande. Se pide aparte y se pone en su sitio.
  function ordTag(l) {
    var k = String(l).toUpperCase();
    if (S.cap < 7 || (k !== 'CUSUBAMBA' && k !== 'MALDONADO' && (k !== 'BODEGA' || S.cap < 8))) return '';
    traerOrdAb();
    return '<span class="ordrep" data-ol="' + k + '">' + ordTagTxt(k) + '</span>';
  }
  function ordTagTxt(k) {
    var o = S.ordAb && S.ordAb[k];
    return !o ? '' : o.nueva ? 'ORDEN NUEVA' : 'ORDEN ' + o.numero;
  }
  function traerOrdAb(forzar) {
    if (S.trayendoOrdAb || (!forzar && S.ordAb && Date.now() - S.tOrdAb < 60000)) return;
    S.trayendoOrdAb = true;
    api({ accion: 'ordAbiertas' }).then(function (r) {
      S.trayendoOrdAb = false; S.ordAb = r.ordenes || {}; S.tOrdAb = Date.now();
      Array.prototype.forEach.call(document.querySelectorAll('[data-ol]'), function (e) { e.textContent = ordTagTxt(e.getAttribute('data-ol')); });
    }).catch(function () { S.trayendoOrdAb = false; });
  }
  // 24/12: con el código, un local en negativo trae su botón "Poner en 0" (Bodega no)
  // ---------- 28/12: pedir más al proveedor ----------
  function pmLinea(linea) { var d = S.fac && S.fac.pedirMas; return d && d.lista ? d.lista.filter(function (y) { return y.linea === String(linea) && y.estado === 'PENDIENTE'; })[0] : null; }
  function pmHtml(x, abierto) {
    if (S.cap < 15 || !S.fac || !S.fac.pedirMas || x.noProducto) return '';
    var y = pmLinea(x.linea), st = 'margin:8px 0;background:#f5f3ff;border:1px solid #c4b5fd;border-radius:8px;padding:8px 10px;font-size:14px';
    var cont;
    if (abierto) cont = '<b>Pedir más al proveedor</b><div class="fdet">Vino como ' + esc(x.codigo) + '</div>' +
      '<div class="rep"><label>¿Cuántas más?<input id="pmN" type="number" inputmode="numeric" min="1" value="' + (y ? y.cantidad : '') + '"></label></div>' +
      '<input id="pmNota" type="text" class="nov" maxlength="200" placeholder="Nota (opcional): se acaba rápido…" value="' + esc(y ? y.nota : '') + '">' +
      '<div class="fila2" style="margin-top:8px"><button type="button" class="btn gris" data-pm-no="' + esc(x.linea) + '">Cancelar</button><button type="button" class="btn azul" data-pm-si="' + esc(x.linea) + '">Guardar</button></div>';
    else if (y) cont = '<b>Pedir ' + y.cantidad + ' más al proveedor</b>' + (y.nota ? ' · ' + esc(y.nota) : '') + ' <span class="gris">(' + esc(y.por) + ')</span>' +
      '<div class="fila2" style="margin-top:6px"><button type="button" class="btn gris" data-pm-quitar="' + esc(x.linea) + '">Quitar</button><button type="button" class="btn azul" data-pm-abrir="' + esc(x.linea) + '">Cambiar</button></div>';
    else cont = '<button type="button" class="btn azul" data-pm-abrir="' + esc(x.linea) + '" style="margin:0">Pedir más al proveedor</button><div class="fdet">Si se pidió menos de lo que se necesitaba.</div>';
    return '<div data-pmbox="' + esc(x.linea) + '" style="' + st + '">' + cont + '</div>';
  }
  function pmBanner() {
    var d = S.fac && S.fac.pedirMas;
    if (S.cap < 15 || !d || !d.lista) return '';
    var pend = d.lista.filter(function (y) { return y.estado === 'PENDIENTE'; });
    if (!pend.length) return '';
    var falta = d.sinAvisar > 0;
    return '<div style="margin:8px 0;background:' + (falta && S.fac.factura.terminada ? '#fff7ed;border:2px solid #f59e0b' : '#f5f3ff;border:1px solid #c4b5fd') + ';border-radius:8px;padding:8px 10px;font-size:14px;color:#111">' +
      '<b>Pedir más al proveedor: ' + pend.length + ' producto(s)</b>' + (falta ? (S.fac.factura.terminada ? ' · falta avisar a ' + esc(d.quien) : '') : ' · ya avisado') +
      '<div class="fdet">' + pend.map(function (y) { return esc(y.codigoProv || y.codigo) + ' ' + y.cantidad + ' más'; }).join(' · ') + '</div>' +
      '<a data-pmwa="1" target="_blank" rel="noopener" href="https://wa.me/' + esc(d.telefono || '') + '?text=' + encodeURIComponent(d.texto || '') + '" style="display:block;text-align:center;background:#25d366;color:#fff;border-radius:8px;padding:10px;margin-top:6px;text-decoration:none;font-weight:bold">' + (falta ? 'Avisar' : 'Avisar otra vez') + ' a ' + esc(d.quien) + ' por WhatsApp</a></div>';
  }
  function pmPoner(linea, abierto) {
    var b = document.querySelector('[data-pmbox="' + linea + '"]'), x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0];
    if (b && x) b.outerHTML = pmHtml(x, abierto);
    if (abierto) { var n = $('pmN'); if (n) n.focus(); }
  }
  function pmEnviar(linea, n, nota, boton) {
    var x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0], id = S.fac.factura.id;
    if (boton) { boton.disabled = true; boton.textContent = 'Guardando…'; }
    api({ accion: 'pedirMas', id: id, linea: linea, cantidad: n, nota: nota, codigo: x && x.inv ? x.inv.codigo : '', local: nombreLocal(localEtq()).replace(/^Matriz /, '') }).then(function (r) {
      if (S.fac && S.fac.factura.id === id) { S.fac.pedirMas = r.pedirMas; pmPoner(linea, false); pintarFactura(); }
      aviso(esc(r.mensaje));
    }).catch(function (e) { if (boton) { boton.disabled = false; boton.textContent = 'Guardar'; } aviso(esc(e.message), 'mal'); });
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-pm-abrir], [data-pm-no], [data-pm-si], [data-pm-quitar], [data-pmwa]') : null;
    if (!b) return;
    ev.stopPropagation();
    if (b.hasAttribute('data-pmwa')) {
      var d = S.fac && S.fac.pedirMas, id = S.fac && S.fac.factura.id;
      if (d) { d.sinAvisar = 0; setTimeout(pintarFactura, 300); }
      api({ accion: 'pedirMasAvisado', id: id }).then(function (r) { if (S.fac && S.fac.factura.id === id) { S.fac.pedirMas = r.pedirMas; pintarFactura(); } }).catch(function () {});
      return;   // el enlace abre WhatsApp
    }
    ev.preventDefault();
    if (b.hasAttribute('data-pm-abrir')) return pmPoner(b.getAttribute('data-pm-abrir'), true);
    if (b.hasAttribute('data-pm-no')) return pmPoner(b.getAttribute('data-pm-no'), false);
    if (b.hasAttribute('data-pm-quitar')) return pmEnviar(b.getAttribute('data-pm-quitar'), 0, '', b);
    var n = parseInt(($('pmN') || {}).value, 10);
    if (!(n > 0)) { aviso('Escribe cuántas más hay que pedir.', 'mal'); return; }
    pmEnviar(b.getAttribute('data-pm-si'), n, String(($('pmNota') || {}).value || '').trim(), b);
  }, true);
  function stockTxt(stk, cod) {
    if (!stk) return '';
    var cero = S.cap >= 14 && cod;
    return '<div class="istk">Stock: ' + DESTINOS.map(function (l) {
      var n = Number(stk[l]) || 0;
      return l + ' <b' + (n < 0 ? ' style="color:#c0392b"' : '') + '>' + n + '</b>' + (cero && n < 0 && l !== 'Bodega' ? ' <button type="button" data-cero="' + esc(cod) + '" data-cl="' + l + '" style="background:#dc2626;color:#fff;border:0;border-radius:6px;padding:3px 8px;font-size:13px;margin:2px 0">Poner en 0</button>' : '');
    }).join(' · ') + '</div>';
  }
  // Se atiende antes que el toque de la tarjeta (para no abrirla al tocar el botón)
  document.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-cero], [data-cerowa]') : null;
    if (!b) return;
    ev.stopPropagation();
    if (b.hasAttribute('data-cero')) { ev.preventDefault(); ponerCero(b); }
  }, true);
  function ponerCero(b) {
    if (b.disabled) return;
    var cod = b.getAttribute('data-cero'), loc = b.getAttribute('data-cl'), num = b.previousElementSibling;
    var caja = b.closest('.cand, .ecaja, .item, .caja'), d = caja && caja.querySelector('.idesc'), desc = d ? d.textContent.trim() : '';
    if (!confirm('¿Poner ' + cod + ' en 0 en ' + loc + '?\n\nEl sistema dice que tiene ' + (num ? num.textContent : 'menos de 0') + '. Queda en 0 y a ' + loc + ' le sale para contar cuántas tiene de verdad.')) return;
    b.disabled = true; b.textContent = 'Poniendo en 0…';
    api({ accion: 'ponerCero', codigo: cod, local: loc, descripcion: desc }).then(function (r) {
      aviso(esc(r.mensaje || ''), r.hecho ? 'ok' : 'mal');
      if (num && num.tagName === 'B') { num.textContent = r.hecho ? '0' : String(r.antes === undefined ? num.textContent : r.antes); num.style.color = ''; }
      if (!r.hecho) { b.parentNode.removeChild(b); return; }
      var texto = '*Districauchos* · ' + r.local + '\nFavor confirmar cuántas unidades tienen de este producto: *' + r.codigo + '* ' + desc +
        '\nEstaba en ' + r.antes + ' y se puso en 0.' + (r.url ? '\n\nConfirmen aquí (el stock se actualiza al instante): ' + r.url : '');
      var a = document.createElement('a');
      a.setAttribute('data-cerowa', '1'); a.target = '_blank'; a.rel = 'noopener';
      a.href = 'https://wa.me/' + (r.telefono || '') + '?text=' + encodeURIComponent(texto);
      a.textContent = 'Avisar a ' + r.local + ' por WhatsApp';
      a.setAttribute('style', 'display:inline-block;background:#25d366;color:#fff;border-radius:6px;padding:3px 8px;font-size:13px;margin:2px 0;text-decoration:none');
      b.parentNode.replaceChild(a, b);
    }).catch(function (e) { b.disabled = false; b.textContent = 'Poner en 0'; aviso(esc(e.message), 'mal'); });
  }
  function otrosEn(linea) { return S.presencia.filter(function (p) { return p.linea === String(linea); }); }
  function quienes(l) { return l.map(function (p) { return esc(p.quien) + (p.local && p.local !== 'Celular' ? ' (PC ' + esc(p.local) + ')' : ''); }).join(', '); }
  function porConfirmar() { return S.fac.items.filter(function (x) { return !S.fac.revisadas[x.linea] && contado(x.linea) > 0; }); }
  function codigoMostrar(x) { return x.inv ? x.inv.codigo : x.codigo; }
  function pintarFactura() {
    var f = S.fac.factura, items = S.fac.items, rev = S.fac.revisadas || {};
    var enPC = 0, enCelular = 0;
    items.forEach(function (x) {
      if (rev[x.linea]) enPC++;
      else if (contado(x.linea) === x.cantidad) enCelular++;
    });
    var listos = enPC + enCelular;
    $('facCab').innerHTML = '<div class="fprov">' + esc(f.proveedor) + '</div><div class="fdet">Factura N° <b>' + esc(f.numero) + '</b> · ' + esc(f.fecha) + '</div>' + (f.total > 0 ? '<div class="ftot">Total ' + dinero(f.total) + '</div>' : '') +
      '<div class="barra"><div style="width:' + (items.length ? Math.round(100 * listos / items.length) : 0) + '%"></div></div>' +
      '<div class="fdet">Listos <b>' + listos + '</b> de <b>' + items.length + '</b> · ' + enPC + ' confirmados + ' + enCelular + ' contados sin confirmar</div>' +
      (S.presencia.length ? '<div class="pres">También están en esta factura: ' + quienes(S.presencia) + '</div>' : '') +
      (f.terminada ? '<div class="mal">Esta factura ya se terminó de revisar.' + (S.cap >= 17 ? ' Si algo quedó mal, toca el producto para corregirlo.' : ' Aquí solo se puede ver.') + '</div>' : '') + (S.finMsg && S.finMsg.id === f.id ? S.finMsg.html : '') + pmBanner() + sfBanner() + peBanner();
    $('zonaCamara').style.display = f.terminada ? 'none' : 'block';
    var bTerm = $('bTerminarFac'); if (bTerm) bTerm.style.display = f.terminada || S.cap < 2 ? 'none' : 'block';
    var nc = porConfirmar().length;
    $('bConfirmar').style.display = nc && !f.terminada && S.cap >= 2 ? 'block' : 'none';
    $('bConfirmar').textContent = 'Confirmar lo contado (' + nc + ')';
    $('bFotoFac').style.display = S.cap >= 2 ? 'block' : 'none';
    $('notaFin').textContent = S.cap >= 2 ? 'Confirmar sube al stock lo que contaste y la factura sigue abierta. Terminar la cierra: úsalo solo cuando ya se revisó todo.'
      : 'Cuando termines de contar, en la computadora se abre la misma factura: cada producto ya trae lo que contaste y ahí se confirma.';
    var sinInv = items.filter(function (x) { return !x.inv && !x.noProducto; }).length;
    $('bNuevos').style.display = sinInv && !f.terminada ? 'block' : 'none';
    $('bNuevos').textContent = 'Productos nuevos: no están en el inventario (' + sinInv + ')';
    $('bEtiquetas').style.display = items.some(function (x) { return x.inv; }) ? 'block' : 'none';
    pintarItems();
    pintarExtras();
    Array.prototype.forEach.call(document.querySelectorAll('[data-pea]'), function (d) { d.onclick = function () { editar(d.getAttribute('data-pea')); }; });
  }
  function pePend() { var rv = S.fac.revisadas || {}; return S.cap < 18 ? [] : S.fac.items.filter(function (x) { return rv[x.linea] && rv[x.linea].pe > 0; }); }
  function peBanner() {
    var l = pePend(), nov = S.cap >= 18 ? S.fac.novedades || [] : [];
    return (l.length ? '<div class="res faltan"><b>Por encontrar (' + l.length + ')</b>: no se piden al proveedor mientras se buscan. Toca uno para marcar La encontré o No apareció.' +
      l.map(function (x) { return '<div class="cand" data-pea="' + x.linea + '"><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + ' · <b>' + S.fac.revisadas[x.linea].pe + '</b> por encontrar</div>'; }).join('') + '</div>' : '') +
      (nov.length ? '<div class="res faltan"><b>Novedades anotadas</b> (llegaron y no están en la factura):' + nov.map(function (v) { return '<div>' + esc(v.codigo) + ' · ' + esc(v.descripcion) + ' · ' + v.cantidad + ' u.' + (v.nota ? ' · ' + esc(sinEmojis(v.nota)) : '') + '</div>'; }).join('') + '</div>' : '');
  }
  function peTxt(rv) {
    if (S.cap < 18 || !rv) return '';
    return (rv.pe > 0 ? '<div class="inov"><b>Por encontrar: ' + rv.pe + '</b> (en otra caja)</div>' : '') + (rv.nota ? '<div class="fdet">Comentario: ' + esc(sinEmojis(rv.nota)) + '</div>' : '');
  }
  function estadoClase(x) {
    var c = contado(x.linea);
    if (S.fac.revisadas[x.linea]) return 'pc';
    if (!c) return 'nada';
    if (c === x.cantidad) return 'ok';
    return c < x.cantidad ? 'faltan' : 'demas';
  }
  function pintarItems() {
    var q = norm(S.q);
    var lista = S.fac.items.filter(function (x) {
      var e = estadoClase(x);
      if (!q && S.filtro === 'faltan' && (e === 'ok' || e === 'pc' || x.noProducto)) return false;
      if (!q && S.filtro === 'listos' && e !== 'ok' && e !== 'pc') return false;
      if (q && norm(x.descripcion + ' ' + x.codigo + ' ' + x.auxiliar + ' ' + (x.inv ? x.inv.codigo + ' ' + x.inv.alterno + ' ' + (x.inv.oem || '') : '')).indexOf(q) === -1) return false;
      return true;
    });
    if (S.fac.factura.orden && S.fac.factura.orden.length) { /* respeta el orden de la factura que ya trae el servidor */ }
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) { t.classList.toggle('on', t.getAttribute('data-f') === S.filtro); });
    $('items').innerHTML = lista.length ? lista.map(function (x) {
      var rv = S.fac.revisadas[x.linea], c = rv ? rv.llego : contado(x.linea), e = estadoClase(x), det = detalle(x.linea), ot = otrosEn(x.linea), sr = sumaRep(det.reparto);
      var mas = rv ? '' : (sr ? '<div class="irep' + (!repCuadra(x, sr, c) ? ' mal' : '') + '">→ ' + textoRep(det.reparto) + (repCuadra(x, sr, c) && sr !== c ? ' (unidades sueltas)' : '') + (!repCuadra(x, sr, c) ? ' · el reparto suma ' + sr : '') + '</div>' : '') + (det.novedad ? '<div class="inov">Novedad: ' + esc(det.novedad) + '</div>' : '');
      return '<div class="item ' + e + '" data-l="' + x.linea + '">' +
        '<div class="itxt"><div class="icod">' + esc(codigoMostrar(x)) + (x.inv && x.inv.codigo !== x.codigo ? ' <span class="gris">· prov. ' + esc(x.codigo) + '</span>' : '') + '</div>' +
        '<div class="idesc">' + esc(x.descripcion) + '</div>' +
        (ot.length ? '<div class="pres">' + quienes(ot) + ' está con este producto</div>' : '') +
        stockTxt(x.inv && x.inv.stock) + mas +
        (rv ? '<div class="ipc">Confirmado: llegó ' + rv.llego + ' (' + esc(rv.estado) + ')</div>' + peTxt(rv) + (rv.devuelta ? '<div class="inov">Se devuelven ' + rv.devuelta + '</div>' : '') + (rv.reparto ? '<div class="irep">→ ' + textoRep(rv.reparto) + '</div>' : '') : '') +
        (rv && rv.espera && !x.inv ? '<div class="isininv">No está en el inventario: falta crearlo. Su stock no ha subido.</div>' : '') +
        (faltaCrear(x) && !S.elegir && (!rv || rv.espera) ? '<button class="btn naranja bcrear" data-crearya="' + x.linea + '">Crear este producto</button>' : '') +
        (x.noProducto ? '<div class="gris">Parece que no es producto (servicio, flete…)</div>' : '') + '</div>' +
        '<div class="icant"><div class="inum">' + c + '</div><div class="ide">de ' + x.cantidad + '</div></div></div>';
    }).join('') : '<div class="gris" style="padding:14px;">' + (S.filtro === 'faltan' && !q ? 'No falta nada por contar. Revisa la pestaña "Todos".' : 'Nada con esa búsqueda.') + '</div>';
    Array.prototype.forEach.call(document.querySelectorAll('.item'), function (d) { d.onclick = function () { if (S.elegir) elegido(d.getAttribute('data-l')); else editar(d.getAttribute('data-l')); }; });
    enlazarCrear($('items'));
    $('items').classList.toggle('eligiendo', !!S.elegir);
  }
  function pintarExtras() {
    var ex = (S.fac.extras || []).filter(function (x) { return x.contado > 0; });
    $('extras').innerHTML = ex.length ? '<div class="caja aviso-amarillo"><b>Escaneados que NO están en la factura:</b> ' +
      ex.map(function (x) { return esc(x.codigo) + ' ×' + x.contado; }).join(', ') + '<div class="gris">Anótalos como novedad en la computadora antes de terminar la factura.</div></div>' : '';
  }

  // ---------- contar ----------
  function sumar(linea, cuanto, poner, reparto, novedad) {
    var id = S.fac.factura.id, c = leerCola(id), k = String(linea);
    var p = c[k] || {};
    if (poner !== undefined) { p = { poner: Math.max(0, poner) }; }
    else p.suma = (p.suma || 0) + cuanto;
    if (reparto !== undefined) p.reparto = reparto;
    if (novedad !== undefined) p.novedad = novedad;
    if (p.poner === undefined && !p.suma) delete c[k]; else c[k] = p;   // +1 y −1 antes de mandar: no pasó nada
    guardarCola(id, c);
    programarEnvio();
  }
  function sumarExtra(codigo) {
    var id = S.fac.factura.id, c = leerCola(id), k = 'X:' + codigo;
    c[k] = { codigo: codigo, suma: ((c[k] || {}).suma || 0) + 1 };
    guardarCola(id, c);
    S.fac.extras = S.fac.extras || [];
    var e = S.fac.extras.filter(function (x) { return x.codigo === codigo; })[0];
    if (e) e.contado++; else S.fac.extras.push({ codigo: codigo, contado: 1 });
    pintarExtras();
    programarEnvio();
  }
  function programarEnvio() { estadoEnvio(); clearTimeout(S.timer); S.timer = setTimeout(enviar, 1200); }
  function estadoEnvio(txt) {
    var n = S.fac ? Object.keys(leerCola(S.fac.factura.id)).length : 0;
    $('guardado').innerHTML = txt || (n ? 'Guardando…' : 'Todo guardado');
    $('guardado').className = 'guardado ' + (txt ? 'mal' : n ? 'esperando' : 'ok');
  }
  function enviar() {
    if (!S.fac) return Promise.resolve();
    if (S.enviando) return S.envioProm || Promise.resolve();
    var id = S.fac.factura.id, c = leerCola(id), ks = Object.keys(c);
    if (!ks.length) { estadoEnvio(); return Promise.resolve(); }
    clearTimeout(S.timer);
    S.enviando = true; S.envios++;
    var cambios = ks.map(function (k) {
      var p = c[k];
      if (k.indexOf('X:') === 0) return { codigo: p.codigo, suma: p.suma };
      var out = p.poner !== undefined ? { linea: k, poner: p.poner + (p.suma || 0) } : { linea: k, suma: p.suma };
      if (p.reparto !== undefined) out.reparto = p.reparto;
      if (p.novedad !== undefined) out.novedad = p.novedad;
      return out;
    });
    S.envioProm = api({ accion: 'contar', id: id, cambios: cambios }).then(function (r) {
      // Se quita de la cola SOLO lo que se mandó (lo que se contó mientras tanto queda para el próximo envío)
      var ahora = leerCola(id);
      ks.forEach(function (k) {
        var a = ahora[k], m = c[k];
        if (!a) return;
        if (JSON.stringify(a) === JSON.stringify(m)) delete ahora[k];
        else if (m.poner === undefined && a.poner === undefined) { a.suma = (a.suma || 0) - (m.suma || 0); if (!a.suma) delete ahora[k]; }
        else if (m.poner !== undefined && a.poner !== undefined && a.poner === m.poner && JSON.stringify([a.reparto, a.novedad]) === JSON.stringify([m.reparto, m.novedad])) { a.suma = (a.suma || 0) - (m.suma || 0); if (!a.suma) { delete a.suma; delete ahora[k]; } }
      });
      guardarCola(id, ahora);
      if (S.fac && S.fac.factura.id === id) {
        S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas;
        if (S.vista === 'vFactura' && !$('editor').style.display.match(/block/)) pintarFactura();
      }
      S.enviando = false;
      S.envioProm = null;
      estadoEnvio();
      if (Object.keys(ahora).length) programarEnvio();
      return r;
    }).catch(function (e) {
      S.enviando = false;
      S.envioProm = null;
      estadoEnvio('Sin conexión: lo contado queda guardado en este celular y se manda solo. (' + esc(e.message) + ')');
      clearTimeout(S.timer); S.timer = setTimeout(enviar, 6000);
      return null;
    });
    return S.envioProm;
  }

  // Manda todo lo pendiente y solo sigue si quedó guardado de verdad (antes de confirmar o terminar)
  function vaciar(n) {
    n = n || 0;
    if (!S.enviando && !Object.keys(leerCola(S.fac.factura.id)).length) return Promise.resolve();
    if (n >= 4) return Promise.reject(new Error('Todavía no se pudo guardar lo contado. Revisa la conexión e intenta de nuevo.'));
    return enviar().then(function () { return vaciar(n + 1); });
  }

  // ---------- en vivo: quién está en cada producto y lo que hacen los demás ----------
  function enProducto(linea) {
    linea = String(linea || '');
    var cambio = linea !== S.linea;
    S.linea = linea; S.tLinea = Date.now();
    if (linea) S.ultima = linea;
    if (cambio) setTimeout(pulso, 200);
  }
  function pulso() {
    if (!S.fac || S.cap < 2 || S.pulsando || S.fac.factura.terminada || document.hidden || ['vFactura', 'vNuevos', 'vEtiquetas'].indexOf(S.vista) === -1) return Promise.resolve();
    var id = S.fac.factura.id, n = S.envios, abierto = $('editor').style.display === 'block';
    if (S.linea && !abierto && Date.now() - S.tLinea > 90000) S.linea = '';   // dejó de contar ese producto
    var mia = S.linea;
    S.pulsando = true;
    return api({ accion: 'pulso', id: id, sesion: S.sesion, linea: mia }).then(function (r) {
      S.pulsando = false;
      if (!S.fac || S.fac.factura.id !== id) return;
      S.presencia = r.presencia || [];
      // Si mientras tanto se mandó algo contado, esta respuesta puede ser vieja: se espera la siguiente
      if (!S.enviando && n === S.envios) { S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas; }
      if (r.terminada) S.fac.factura.terminada = true;
      if (S.vista === 'vFactura') { if ($('editor').style.display === 'block') avisoEditor(); else pintarFactura(); }
      if (S.linea !== mia) setTimeout(pulso, 200);
    }).catch(function () { S.pulsando = false; });
  }
  function avisoEditor() {
    var d = $('ePres'); if (!d) return;
    var o = otrosEn(d.getAttribute('data-l'));
    d.innerHTML = o.length ? '<div class="presgrande">' + quienes(o) + ' está con este producto en este momento. Mejor sigue con otro.</div>' : '';
  }
  function soltarFactura() {
    if (S.fac && S.cap >= 2 && S.token) api({ accion: 'pulso', id: S.fac.factura.id, sesion: S.sesion, salir: true }).catch(function () {});
    S.linea = ''; S.presencia = [];
  }

  // ---------- leer un código ----------
  function buscar(cod) {
    var n = norm(cod);
    if (!n) return [];
    var ex = S.fac.items.filter(function (x) {
      return [x.codigo, x.auxiliar, x.inv && x.inv.codigo, x.inv && x.inv.alterno].concat((x.inv && x.inv.barras) || []).some(function (c) { return c && norm(c) === n; });
    });
    if (ex.length) return ex;
    var ap = aprendido(cod);
    if (ap) {
      var na = norm(ap.codigoFactura), ni = norm(ap.codigoInventario);
      var porAp = S.fac.items.filter(function (x) { return (na && norm(x.codigo) === na) || (ni && x.inv && norm(x.inv.codigo) === ni); });
      if (porAp.length) return porAp;
    }
    if (n.length < 4) return [];
    var tx = n.length < 5 ? [] : S.fac.items.filter(function (x) { return clavesTexto((x.inv && x.inv.oem) || '').concat(clavesTexto(x.descripcion)).indexOf(n) !== -1; });
    if (tx.length) return tx;
    return S.fac.items.filter(function (x) {
      return [x.codigo, x.auxiliar, x.inv && x.inv.codigo].some(function (c) { var m = norm(c); return m.length >= 4 && (m.indexOf(n) !== -1 || n.indexOf(m) !== -1); });
    });
  }
  function clavesTexto(t) {
    var s = String(t || '').toUpperCase().replace(/([A-Z]{3,})\d\.\d(?!\d)/g, '$1 ');
    return s.split(/[\s,;()\[\]\/]+/).concat(s.split(/[^A-Z0-9]+/), s.match(/\b\d{1,2}\s*PK\s*\d{3,4}\b/g) || []).map(norm).filter(function (k) { return k.length >= 5 && /\d/.test(k); });
  }
  // Códigos de la factura que se diferencian en un solo carácter de lo escrito
  function cercanos(cod) {
    var n = norm(cod);
    if (n.length < 4) return [];
    var uno = function (p, q) {
      if (p.length < q.length) { var t = p; p = q; q = t; }
      if (p.length - q.length > 1) return false;
      var i = 0; while (i < q.length && p.charAt(i) === q.charAt(i)) i++;
      return p.length === q.length ? p.slice(i + 1) === q.slice(i + 1) : p.slice(i + 1) === q.slice(i);
    };
    return S.fac.items.filter(function (x) { return [x.codigo, x.auxiliar, x.inv && x.inv.codigo].some(function (c) { var m = norm(c); return m.length >= 4 && uno(m, n); }); }).slice(0, 6);
  }
  // ---------- códigos leídos en la etiqueta, OEM y costo (16/12) ----------
  // Los demás códigos de la misma foto se recuerdan con el producto que se contó, para poder guardar el OEM
  function anotarLeidos(x, cod) {
    if (!cod) return;
    var n = norm(cod), l = S.leidos.some(function (c) { return norm(c) === n; }) ? S.leidos : [cod], g = S.codLin[x.linea] = S.codLin[x.linea] || [];
    l.forEach(function (c) { if (!g.some(function (y) { return norm(y) === norm(c); })) g.push(c); });
    S.leidos = [];
  }
  function codigosLeidos(x) {
    var propios = [x.codigo, x.auxiliar, x.inv && x.inv.codigo, x.inv && x.inv.alterno, x.inv && x.inv.oem].map(norm).concat(clavesTexto((x.inv && x.inv.oem) || '')), vistos = {};
    return (S.codLin[x.linea] || []).concat((S.fac.aprendidos || []).filter(function (p) { return norm(p.codigoFactura) === norm(x.codigo); }).map(function (p) { return p.escaneado; }))
      .filter(function (c) { var n = norm(c); if (n.length < 4 || propios.indexOf(n) !== -1 || vistos[n]) return false; vistos[n] = 1; return true; });
  }
  function ganancia(costo, precio) { return costo > 0 && precio > 0 ? (precio >= costo ? 'ganancia ' : 'PÉRDIDA ') + dinero(Math.abs(precio - costo)) + ' (' + Math.round(100 * Math.abs(precio - costo) / costo) + '% sobre el costo)' : ''; }
  // Cuadros de precio: [título, valor, color]
  function cuadros(l) { return '<div class="cuadros">' + l.map(function (c) { return '<div class="cuadro ' + c[2] + '"><span>' + c[0] + '</span><b>' + c[1] + '</b>' + (c[3] ? '<i>' + c[3] + '</i>' : '') + '</div>'; }).join('') + '</div>'; }
  function costoHtml(x) {
    var l = [], p = x.inv ? Number(x.inv.precio) || 0 : 0, d = p - x.costo;
    if (x.costo > 0) l.push(['Costo con IVA', dinero(x.costo), 'c']);
    if (p > 0) l.push(['Precio de venta', dinero(p), 'v']);
    if (x.costo > 0 && p > 0) l.push([d < 0 ? 'PÉRDIDA' : 'Ganancia', dinero(Math.abs(d)), d < 0 ? 'p' : 'g', Math.round(100 * Math.abs(d) / x.costo) + '%']);
    return l.length ? cuadros(l) : '';
  }
  function oemHtml(x) {
    if (S.cap < 5 || !x.inv) return '';
    var l = codigosLeidos(x);
    return '<div class="fdet">OEM: <b>' + esc(x.inv.oem || 'sin OEM guardado') + '</b>' + (l.length ? ' · Leídos en la etiqueta: <b>' + l.map(esc).join(', ') + '</b>' : '') + '</div>' +
      '<button class="btn ' + (l.length && !x.inv.oem ? 'azul' : 'gris') + '" data-oem="' + x.linea + '">' + (x.inv.oem ? 'Cambiar el OEM' : 'Guardar el OEM') + '</button>';
  }
  function enlazarOem(div) { Array.prototype.forEach.call(div.querySelectorAll('[data-oem]'), function (b) { b.onclick = function (ev) { ev.stopPropagation(); panelOem(b.getAttribute('data-oem')); }; }); }
  // Casilla del OEM: se toca uno de los códigos leídos, se toma otra foto o se escribe
  function campoOem(valor) {
    return '<input id="oeIn" type="text" autocomplete="off" maxlength="60" placeholder="OEM (si tiene)" value="' + esc(valor) + '"><div id="oeChips"></div>' +
      '<button class="btn gris" id="oeB">Tomar foto de la etiqueta</button><input id="oeFoto" type="file" accept="image/*" capture="environment" style="display:none">';
  }
  function activarOem(cods) {
    var pintar = function () {
      $('oeChips').innerHTML = cods.length ? '<div class="fdet">Códigos leídos: toca cuál es el OEM.</div><div class="de">' + cods.map(function (c, i) { return '<span data-oe="' + i + '"' + (norm(c) === norm($('oeIn').value) ? ' class="on"' : '') + '>' + esc(c) + '</span>'; }).join('') + '</div>' : '';
      Array.prototype.forEach.call(document.querySelectorAll('[data-oe]'), function (b) { b.onclick = function () { $('oeIn').value = cods[+b.getAttribute('data-oe')]; pintar(); }; });
    };
    $('oeIn').oninput = pintar;
    $('oeB').onclick = function () { $('oeFoto').click(); };
    $('oeFoto').onchange = function () {
      var f = this.files && this.files[0], b = $('oeB'); if (!f) return;
      b.disabled = true; b.textContent = 'Leyendo la foto…';
      leerCodigos(f).then(function (l) {
        if (!$('oeChips')) return;
        l.forEach(function (c) { if (!cods.some(function (y) { return norm(y) === norm(c); })) cods.push(c); });
        if (!l.length) aviso('No se ve ningún código en la foto. Acércate más, con luz.', 'mal');
        pintar();
      }).catch(function (e) { aviso(esc(e.message), 'mal'); }).then(function () { if ($('oeB')) { $('oeB').disabled = false; $('oeB').textContent = 'Tomar otra foto'; $('oeFoto').value = ''; } });
    };
    pintar();
  }
  // Todos los códigos de una foto: los de barras (aquí mismo) y los impresos (el servidor)
  function leerCodigos(file) {
    var barras = [];
    return barrasDeFoto(file).then(function (b) { barras = b; return achicar(file); }).then(function (d) { return api({ accion: 'leerFoto', foto: { mime: 'image/jpeg', data: d } }); })
      .then(function (r) { return r.codigos || []; }, function (e) { if (barras.length) return []; throw e; })
      .then(function (l) { var v = {}; return barras.concat(l).filter(function (c) { var n = norm(c); if (!n || v[n]) return false; v[n] = 1; return true; }); });
  }
  function panelOem(linea) {
    var x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0], antes = x.inv.oem || '';
    enProducto(x.linea);
    $('editor').innerHTML = '<div class="ecaja"><h2>OEM del producto</h2><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      '<div class="fdet" style="margin-top:8px">' + (antes ? 'Guardado ahora: <b>' + esc(antes) + '</b>' : 'Este producto todavía no tiene OEM.') + '</div>' + campoOem(antes) +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="oeNo">Cancelar</button><button class="btn verde" id="oeSi">Guardar OEM</button></div></div>';
    $('editor').style.display = 'block';
    activarOem(codigosLeidos(x));
    $('oeNo').onclick = cerrarEditor;
    $('oeSi').onclick = function () {
      var b = this, v = $('oeIn').value.trim();
      if (!v && !antes) return aviso('Toca o escribe el código OEM.', 'mal');
      if (!v && !confirm('¿Quitar el OEM ' + antes + ' de este producto?')) return;
      if (v && antes && norm(v) !== norm(antes) && !confirm('Este producto ya tiene el OEM ' + antes + '. ¿Cambiarlo por ' + v + '?')) return;
      b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'oem', codigo: x.inv.codigo, oem: v, antes: antes, quitar: !v }).then(function (r) {
        S.fac.items.forEach(function (i) { if (i.inv && i.inv.codigo === x.inv.codigo) i.inv.oem = r.oem; });
        cerrarEditor(); pito(true); aviso(esc(r.mensaje));
      }).catch(function (e) { b.disabled = false; b.textContent = 'Guardar OEM'; aviso(esc(e.message), 'mal'); });
    };
  }
  function aprendido(cod) {
    var n = norm(cod);
    return (S.fac.aprendidos || []).filter(function (a) { return norm(a.escaneado) === n; })[0] || null;
  }
  // "Contando de a": cada lectura suma esta cantidad (cajas o bolsas con una sola etiqueta)
  function ponerDe(n) {
    S.de = Math.max(1, parseInt(n, 10) || 1);
    Array.prototype.forEach.call(document.querySelectorAll('#deSel [data-d]'), function (b) {
      var v = b.getAttribute('data-d');
      b.classList.toggle('on', v === String(S.de) || (v === 'otro' && ['1', '6', '12'].indexOf(String(S.de)) === -1));
      if (v === 'otro') b.textContent = ['1', '6', '12'].indexOf(String(S.de)) === -1 ? 'De a ' + S.de : 'Otro';
    });
    var z = $('zonaCamara'); if (z) z.classList.toggle('multi', S.de > 1);
    var t = $('deTxt'); if (t) t.innerHTML = S.de > 1 ? '<b>Cada lectura suma ' + S.de + '.</b> Vuelve a 1 cuando termines con las cajas.' : '';
  }
  // "Otro": panel grande para elegir de a cuánto se cuenta
  function pedirDe() {
    var rapidos = [2, 3, 4, 5, 8, 10, 20, 24, 50, 100];
    $('editor').innerHTML = '<div class="ecaja"><h2>¿Cuántas unidades suma cada lectura?</h2>' +
      '<div class="fdet">Para cajas o bolsas con una sola etiqueta: pon cuántas unidades trae cada una. Desde ahora, cada vez que escanees se suma esa cantidad (el cuadro se pone naranja). Cuando termines con las cajas, vuelve a <b>1</b>.</div>' +
      '<div class="rapidos">' + rapidos.map(function (n) { return '<span data-n="' + n + '"' + (n === S.de ? ' class="on"' : '') + '>' + n + '</span>'; }).join('') + '</div>' +
      '<div class="pasos"><button class="btn gris grande" id="dMenos">−</button><input id="dNum" type="number" inputmode="numeric" min="1" value="' + (S.de > 1 ? S.de : '') + '" placeholder="?"><button class="btn azul grande" id="dMas">+</button></div>' +
      '<div class="fila2"><button class="btn gris" id="dCancel">Cancelar</button><button class="btn verde" id="dOk">Contar de a este número</button></div></div>';
    $('editor').style.display = 'block';
    var num = $('dNum');
    var marcar = function () { Array.prototype.forEach.call(document.querySelectorAll('.rapidos span'), function (b) { b.classList.toggle('on', b.getAttribute('data-n') === String(num.value)); }); };
    Array.prototype.forEach.call(document.querySelectorAll('.rapidos span'), function (b) { b.onclick = function () { num.value = b.getAttribute('data-n'); marcar(); }; });
    num.oninput = marcar;
    $('dMenos').onclick = function () { num.value = Math.max(1, (parseInt(num.value, 10) || 1) - 1); marcar(); };
    $('dMas').onclick = function () { num.value = (parseInt(num.value, 10) || 0) + 1; marcar(); };
    $('dCancel').onclick = function () { $('editor').style.display = 'none'; $('editor').innerHTML = ''; };
    $('dOk').onclick = function () {
      var n = parseInt(num.value, 10);
      if (!(n >= 1)) return aviso('Escribe cuántas unidades.', 'mal');
      $('editor').style.display = 'none'; $('editor').innerHTML = '';
      ponerDe(Math.min(n, 1000));
      aviso('Cada lectura suma ' + Math.min(n, 1000) + '.');
    };
  }
  // "Es este": el código no está en la factura; se elige el producto en la lista y se recuerda para este proveedor
  function empezarElegir(txt) {
    S.elegir = txt;
    S.filtro = 'todos'; S.q = ''; $('buscarItem').value = '';
    pintarItems();
    $('elegirBar').innerHTML = '<div class="caja elegir-bar">Toca en la lista el producto que es <b>' + esc(txt) + '</b>. Se va a contar y la próxima vez se reconoce solo.' +
      '<button class="btn gris" id="bElegirNo">Cancelar</button></div>';
    $('elegirBar').style.display = 'block';
    $('bElegirNo').onclick = terminarElegir;
    $('elegirBar').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  function terminarElegir() { S.elegir = null; $('elegirBar').style.display = 'none'; $('elegirBar').innerHTML = ''; }
  function elegido(linea) {
    var txt = S.elegir, x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0];
    terminarElegir();
    if (!x || !txt) return;
    pedirUnidades(x, txt, 1, true, function (n) {
      recordar(x, txt, n);
      contarUno(x, txt);
      window.scrollTo(0, 0);
    });
  }
  // Guarda (en el celular y en el POS) que el código escaneado es este producto y cuántas unidades suma cada lectura
  function recordar(x, txt, n) {
    S.fac.aprendidos = (S.fac.aprendidos || []).filter(function (a) { return norm(a.escaneado) !== norm(txt); })
      .concat([{ escaneado: txt, codigoFactura: x.codigo, codigoInventario: x.inv ? x.inv.codigo : '', unidades: n }]);
    api({ accion: 'aprender', id: S.fac.factura.id, escaneado: txt, linea: x.linea, unidades: n })
      .then(function (r) { if (S.fac) S.fac.aprendidos = r.aprendidos; aviso('Aprendido: ' + esc(txt) + ' = ' + esc(codigoMostrar(x)) + (n > 1 ? ' (paquete de ' + n + ')' : '')); })
      .catch(function (e) { aviso('Se contó, pero no se pudo recordar el código: ' + esc(e.message), 'mal'); });
  }
  // ¿Cuántas unidades suma cada lectura de este código? (1 = una unidad; paquete de 12 = 12)
  function pedirUnidades(x, txt, actual, nuevo, listo) {
    var rapidos = [1, 6, 10, 12, 20, 24, 50];
    $('editor').innerHTML = '<div class="ecaja"><div class="fdet">Código escaneado</div><div class="rgrande" style="font-size:24px">' + esc(txt) + '</div>' +
      '<div class="fdet" style="margin-top:6px">es el producto</div><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      '<h2 style="margin-top:14px">¿Este código es de una unidad o de un paquete?</h2>' +
      '<div class="fdet">Si es el código del paquete o la bolsa, pon cuántas unidades trae. Cada vez que lo escaneen sumará esa cantidad.</div>' +
      '<div class="rapidos">' + rapidos.map(function (n) { return '<span data-n="' + n + '"' + (n === actual ? ' class="on"' : '') + '>' + (n === 1 ? '1 (unidad)' : n) + '</span>'; }).join('') + '</div>' +
      '<div class="pasos"><button class="btn gris grande" id="uMenos">−</button><input id="uNum" type="number" inputmode="numeric" min="1" value="' + actual + '"><button class="btn azul grande" id="uMas">+</button></div>' +
      '<div class="fila2"><button class="btn gris" id="uCancel">Cancelar</button><button class="btn verde" id="uOk">' + (nuevo ? 'Guardar y contar' : 'Guardar') + '</button></div></div>';
    $('editor').style.display = 'block';
    var num = $('uNum');
    var marcar = function () { Array.prototype.forEach.call(document.querySelectorAll('.rapidos span'), function (b) { b.classList.toggle('on', b.getAttribute('data-n') === String(num.value)); }); };
    Array.prototype.forEach.call(document.querySelectorAll('.rapidos span'), function (b) { b.onclick = function () { num.value = b.getAttribute('data-n'); marcar(); }; });
    num.oninput = marcar;
    $('uMenos').onclick = function () { num.value = Math.max(1, (parseInt(num.value, 10) || 1) - 1); marcar(); };
    $('uMas').onclick = function () { num.value = (parseInt(num.value, 10) || 0) + 1; marcar(); };
    $('uCancel').onclick = function () { cerrarEditor(); };
    $('uOk').onclick = function () {
      var n = Math.max(1, Math.min(parseInt(num.value, 10) || 1, 1000));
      $('editor').style.display = 'none'; $('editor').innerHTML = '';
      listo(n);
    };
  }
  function leido(txt) {
    if (!S.fac || S.fac.factura.terminada) return;
    txt = String(txt || '').trim();
    var ahora = Date.now();
    if (txt === S.ultimo.txt && ahora - S.ultimo.t < 300) return; // doble disparo (la misma etiqueta quieta la frena el lector)
    S.ultimo = { txt: txt, t: ahora };
    if (S.elegir) terminarElegir();
    var c = buscar(txt);
    if (c.length === 1) return contarUno(c[0], txt);
    pito(false);
    if (c.length > 1) {
      $('resultado').innerHTML = '<div class="res dudoso"><b>' + esc(txt) + '</b>: hay ' + c.length + ' productos parecidos. Toca el que es:' +
        c.map(function (x) { return '<div class="elegir" data-l="' + x.linea + '"><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + '</div>'; }).join('') + '</div>';
      Array.prototype.forEach.call(document.querySelectorAll('.elegir'), function (d) { d.onclick = function () { contarUno(S.fac.items.filter(function (x) { return x.linea === d.getAttribute('data-l'); })[0], txt); }; });
      return;
    }
    var cer = cercanos(txt);
    $('resultado').innerHTML = '<div class="res malo"><div class="rgrande">' + esc(txt) + '</div>No está en esta factura.' +
      (cer.length ? '<div style="margin-top:8px"><b>¿No será uno de estos?</b></div>' + cer.map(function (x) { return '<div class="elegir" data-cer="' + x.linea + '"><b>' + esc(x.codigo) + '</b> · ' + esc(x.descripcion) + '</div>'; }).join('') : '') +
      '<button class="btn azul" id="bEsEste">Es un producto de esta factura: elegirlo</button>' +
      '<button class="btn naranja" id="bExtra">No está en la factura: anotarlo (+1)</button>' + (S.cap >= 4 ? '<button class="btn gris" id="bVerInv">Buscarlo en el inventario o crearlo</button><div id="resInv"></div>' : '') + '</div>';
    if ($('bVerInv')) $('bVerInv').onclick = function () { buscarLibre(txt, $('resInv')); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-cer]'), function (d) { d.onclick = function () { contarUno(S.fac.items.filter(function (x) { return x.linea === d.getAttribute('data-cer'); })[0]); }; });
    $('bEsEste').onclick = function () { empezarElegir(txt); };
    $('bExtra').onclick = function () { sumarExtra(txt); $('resultado').innerHTML = '<div class="res dudoso">Anotado: <b>' + esc(txt) + '</b> (no está en la factura).</div>'; };
  }
  function contarUno(x, cod, soloPintar, igual) {
    var rv0 = S.fac.revisadas[x.linea];
    if (rv0 && !soloPintar && !igual) {
      pito(false);
      $('resultado').innerHTML = '<div class="res dudoso"><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + '<div class="rgrande">Ya confirmado</div><div>Llegó ' + rv0.llego + ' de ' + x.cantidad + (rv0.por ? ' · ' + esc(rv0.por) : '') + '. No se volvió a contar.</div>' + (S.cap >= 5 ? costoHtml(x) : '') +
        (sePuedeCorregir(rv0) ? '<button class="btn azul" id="bCorr">Corregir o devolver</button></div>' : '<button class="btn gris" id="bIgual">Contarlo de todos modos (se corrige en la computadora)</button></div>');
      if (rv0.espera && faltaCrear(x)) { $('resultado').firstChild.insertAdjacentHTML('beforeend', '<div class="isininv">No está en el inventario: su stock no ha subido.</div>' + botonCrear(x)); enlazarCrear($('resultado')); }
      if ($('bCorr')) { $('bCorr').onclick = function () { panelCorregir(x.linea); }; return; }
      $('bIgual').onclick = function () { contarUno(x, cod, false, true); };
      return;
    }
    enProducto(x.linea);
    var ot = otrosEn(x.linea);
    var ap = cod ? aprendido(cod) : null, cuanto = ap && ap.unidades > 1 ? ap.unidades : S.de;
    if (soloPintar) { pintarFactura(); aviso('Paquete actualizado.'); var r0 = $('resultado').querySelector('.rgrande'); if (r0) r0.textContent = contado(x.linea) + ' de ' + x.cantidad; return; }
    anotarLeidos(x, cod);
    sumar(x.linea, cuanto);
    pito(true);
    var c = contado(x.linea), e = c === x.cantidad ? 'ok' : c < x.cantidad ? 'faltan' : 'demas';
    $('resultado').innerHTML = '<div class="res ' + e + '">' + (ot.length ? '<div class="presgrande">' + quienes(ot) + ' también está con este producto</div>' : '') + (cuanto > 1 ? '<div class="rmas">+' + cuanto + '</div>' : '') + '<div class="rgrande">' + c + ' de ' + x.cantidad + '</div>' +
      '<div><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + '</div>' +
      '<div>' + (e === 'ok' ? 'Completo' : e === 'faltan' ? 'Faltan ' + (x.cantidad - c) : 'Llegaron de más (' + (c - x.cantidad) + ')') + '</div>' +
      (ap ? '<div class="paq">' + (ap.unidades > 1 ? 'Paquete de <b>' + ap.unidades + '</b> unidades' : 'Este código cuenta 1 unidad') + ' <a href="#" id="bPaq">cambiar</a></div>' : '') +
      '<div class="fila2"><button class="btn gris" id="bMenos">−' + cuanto + ' (me equivoqué)</button><button class="btn azul" id="bCant">Escribir cantidad</button></div>' + (faltaCrear(x) ? '<div class="isininv">Este producto no está en el inventario.</div>' + botonCrear(x) : '') + (S.cap >= 5 ? costoHtml(x) + oemHtml(x) + (x.inv ? '<button class="btn gris" id="bEtqUno">Imprimir su etiqueta</button>' : '') : '') + '</div>';
    enlazarCrear($('resultado')); enlazarOem($('resultado')); paqEnResultado(x);
    if ($('bEtqUno')) $('bEtqUno').onclick = function () { vistaEtiquetas('este', [x.linea]); };
    $('bMenos').onclick = function () { sumar(x.linea, -cuanto); contarUnoRefrescar(x); this.disabled = true; };
    if (ap) $('bPaq').onclick = function (ev) {
      ev.preventDefault();
      pedirUnidades(x, cod, ap.unidades, false, function (n) {
        // La lectura que se acaba de hacer se corrige con el nuevo tamaño del paquete
        if (n !== cuanto) sumar(x.linea, n - cuanto);
        recordar(x, cod, n);
        contarUno(x, null, true);
      });
    };
    $('bCant').onclick = function () { editar(x.linea); };
    pintarFactura();
  }
  function contarUnoRefrescar(x) { pintarFactura(); var c = contado(x.linea); var r = $('resultado').querySelector('.rgrande'); if (r) r.textContent = c + ' de ' + x.cantidad; }

  // ---------- editar a mano ----------
  function editar(linea) {
    var x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0];
    if (!x) return;
    if (S.fac.factura.terminada) { if (S.cap >= 17 && sePuedeCorregir(S.fac.revisadas[x.linea])) panelCorregir(x.linea, { terminada: true }); return; }
    var rv = S.fac.revisadas[x.linea], det = detalle(x.linea), todo = S.cap >= 2 && !rv;
    if (rv && rv.estado === 'NO ES PRODUCTO' && S.cap >= 18) return panelNoProducto(x.linea, true);
    if (sePuedeCorregir(rv)) return panelCorregir(x.linea);
    enProducto(x.linea);
    $('editor').innerHTML = '<div class="ecaja"><div id="ePres" data-l="' + x.linea + '"></div><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      stockTxt(x.inv && x.inv.stock, x.inv && x.inv.codigo) +
      '<div class="fdet">En la factura: <b>' + x.cantidad + '</b></div>' + pmHtml(x) + (S.cap >= 5 ? costoHtml(x) + oemHtml(x) : '') + (faltaCrear(x) ? '<div class="isininv">Este producto no está en el inventario.</div>' + botonCrear(x) : '') +
      (rv ? '<div class="ipc">Ya está confirmado (llegó ' + rv.llego + '). Si cambias el conteo aquí, en la computadora sale la diferencia para corregirla allá.</div>' : '') +
      '<div class="pasos"><button class="btn gris grande" id="eMenos">−</button><input id="eNum" type="number" inputmode="numeric" min="0" value="' + contado(x.linea) + '"><button class="btn azul grande" id="eMas">+</button></div>' +
      '<div class="fila2"><button class="btn verde" id="eTodo">Llegó completo (' + x.cantidad + ')</button><button class="btn rojo" id="eCero">No llegó (0)</button></div>' +
      (todo ? '<h2 class="sep">Reparto entre locales</h2><div class="fdet">Vacío = todo va a un solo local, que eliges al confirmar.</div>' + paqRepTxt(x) + '<div class="rep">' +
        DESTINOS.map(function (l) { return '<label>' + l + ordTag(l) + '<input type="number" inputmode="numeric" min="0" data-rep="' + l + '" value="' + (Number(det.reparto[l]) || '') + '"></label>'; }).join('') + '</div><div id="eRep" class="fdet"></div>' +
        '<h2 class="sep">Novedad</h2><input id="eNov" type="text" class="nov" maxlength="200" placeholder="Ej.: 2 dañados, caja abierta" value="' + esc(det.novedad) + '">' : '') +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="eCancel">Cancelar</button><button class="btn ' + (todo ? 'azul' : 'verde') + '" id="eOk">Guardar</button></div>' +
      (todo ? '<button class="btn verde" id="eConf">Guardar y confirmar (sube al stock)</button>' : '') + (todo && S.cap >= 3 ? '<button class="btn naranja" id="eDev">Devolver al proveedor</button>' : '') + (todo && S.cap >= 18 ? '<button class="btn gris" id="eNoProd">No es un producto (flete, servicio…)</button>' : '') + '</div>';
    if ($('eNoProd')) $('eNoProd').onclick = function () { panelNoProducto(x.linea); };
    if ($('eDev')) $('eDev').onclick = function () { panelCorregir(x.linea, { llego: valor(), reparto: leerRep(), novedad: $('eNov').value.trim() }); };
    $('editor').style.display = 'block';
    avisoEditor(); enlazarCrear($('editor')); enlazarOem($('editor'));
    var num = $('eNum'), reps = Array.prototype.slice.call(document.querySelectorAll('[data-rep]'));
    var valor = function () { return Math.max(0, parseInt(num.value, 10) || 0); };
    var leerRep = function () { var r = {}; reps.forEach(function (i) { var n = parseInt(i.value, 10) || 0; if (n > 0) r[i.getAttribute('data-rep')] = n; }); return r; };
    var cuadra = function () {
      if (!todo) return true;
      var s = sumaRep(leerRep()), v = valor(), bien = !s || repCuadra(x, s, v);
      $('eRep').innerHTML = !s ? '' : bien ? 'Repartido completo (' + repTxt(x, s, v) + ')' : '<span class="mal">Repartiste ' + s + ' de ' + v + (s < v ? ': faltan ' + (v - s) : ': sobran ' + (s - v)) + '</span>';
      return bien;
    };
    $('eMenos').onclick = function () { num.value = Math.max(0, valor() - 1); cuadra(); };
    $('eMas').onclick = function () { num.value = valor() + 1; cuadra(); };
    $('eTodo').onclick = function () { num.value = x.cantidad; cuadra(); };
    $('eCero').onclick = function () { num.value = 0; reps.forEach(function (i) { i.value = ''; }); cuadra(); };
    num.oninput = cuadra; reps.forEach(function (i) { i.oninput = cuadra; });
    cuadra();
    $('eCancel').onclick = function () { S.linea = ''; cerrarEditor(); pulso(); };
    var guardar = function () {
      if (!cuadra()) { aviso('El reparto no suma lo que llegó: corrígelo o déjalo vacío.', 'mal'); return false; }
      if (todo) sumar(x.linea, 0, valor(), leerRep(), $('eNov').value.trim()); else sumar(x.linea, 0, valor());
      return true;
    };
    $('eOk').onclick = function () { var v = valor(); if (!guardar()) return; cerrarEditor(); aviso('Guardado: ' + esc(codigoMostrar(x)) + ' = ' + v); };
    if (todo) $('eConf').onclick = function () { if (guardar()) panelConfirmar(x.linea); };
  }
  function cerrarEditor() { $('editor').style.display = 'none'; $('editor').innerHTML = ''; if (S.vista === 'vFactura' && S.fac) pintarFactura(); }

  // ---------- devolver o corregir (también lo ya confirmado): lo mismo que la computadora ----------
  var MOTIVOS = ['Mercadería en mal estado', 'Producto equivocado / no se pidió', 'Precio muy alto', 'Otro'];
  // 29/12: cómo estaba el producto al abrirlo (el servidor lo compara igual)
  function firmaCorr(l) {
    var r = (l && l.reparto) || {};
    return l ? [parseInt(l.llego, 10) || 0, parseInt(l.devuelta, 10) || 0, String(l.estado), Object.keys(r).filter(function (k) { return Number(r[k]) > 0; }).sort().map(function (k) { return k + ':' + Number(r[k]); }).join(',')].join('|') : '';
  }
  function sePuedeCorregir(rv) { return S.cap >= 3 && !!rv && rv.estado !== 'NO ES PRODUCTO' && rv.estado !== 'YA INGRESADO'; }
  // Lo que se devuelve sale primero de Bodega y Matriz; la división de las sucursales se conserva
  function repAjustado(base, n) {
    var r = {}, s = 0;
    DESTINOS.forEach(function (l) { r[l] = Number((base || {})[l]) || 0; s += r[l]; });
    ['Bodega', 'Tabiazo', 'Cusubamba', 'Maldonado'].forEach(function (l) { var q = Math.max(0, Math.min(r[l], s - n)); r[l] -= q; s -= q; });
    if (s < n) r.Tabiazo += n - s;
    return r;
  }
  function panelCorregir(linea, ini) {
    var x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0], rv = S.fac.revisadas[x.linea] || null;
    ini = ini || {};
    var tenia = !!(rv && rv.dev), llego = rv ? rv.llego : ini.llego > 0 ? ini.llego : x.cantidad;
    var fU = rv && rv.repU && x.paquete > 1 ? x.paquete : 1;   // 28/12: lo confirmado estaba en unidades sueltas
    var base = rv && rv.reparto ? rv.reparto : ini.reparto && sumaRep(ini.reparto) ? ini.reparto : {};
    var p = { llego: llego, dev: rv ? rv.devuelta || 0 : 0, motivo: tenia ? '=' : '', local: 'Tabiazo', etiqueta: (rv && rv.etiqueta) || 'DISTRICAUCHOS', firma: rv ? rv.firma : '' };
    enProducto(x.linea);
    var op = function (v, t, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    $('editor').innerHTML = '<div class="ecaja"><h2>' + (ini.terminada ? 'Corregir (factura terminada)' : rv ? 'Corregir o devolver' : 'Devolución') + '</h2><div id="ePres" data-l="' + x.linea + '"></div><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      '<div class="fdet">En la factura: <b>' + x.cantidad + '</b></div>' + pmHtml(x) + (ini.terminada ? '<div class="ipc">La factura ya se terminó. Antes: llegó ' + rv.llego + (rv.reparto ? ' (' + esc(textoRep(rv.reparto)) + ')' : '') + '. Lo que cambies se corrige solo en el stock de cada local y queda registrado con tu nombre y el motivo.' + (rv.devuelta ? ' La devolución (' + rv.devuelta + ') no se cambia aquí: eso va en la computadora, en Devoluciones.' : '') + '</div>' + stockTxt(x.inv && x.inv.stock) : rv ? '<div class="ipc">Ya está confirmado. Lo que cambies se corrige solo en el stock de cada local.</div>' : '') + (S.cap >= 5 ? costoHtml(x) : '') + '<div id="peBox"></div>' +
      '<div class="rep"><label>¿Cuántas llegaron?<input id="kLlego" type="number" inputmode="numeric" min="0" value="' + p.llego + '"></label><label>¿Cuántas se devuelven?<input id="kDev" type="number" inputmode="numeric" min="0" value="' + (p.dev || '') + '"></label></div>' +
      '<button class="btn gris" id="kTodas">Devolver todas</button>' +
      '<div id="kMot"><h2 class="sep">Motivo de la devolución</h2><select id="kMotivo">' + (tenia ? op('=', 'El mismo de antes', true) : op('', 'Elige el motivo', true)) + MOTIVOS.map(function (m) { return op(m, m); }).join('') + '</select>' +
        (tenia ? '' : '<div class="fdet" style="margin-top:8px"><b>¿Dónde está la mercadería que se devuelve?</b></div><div class="de" id="kLocal">' + DESTINOS.slice(0, 3).map(function (l) { return '<span data-kl="' + l + '"' + (l === p.local ? ' class="on"' : '') + '>' + l + '</span>'; }).join('') + '</div>') +
        '<div class="fdet" style="margin-top:8px">Queda por confirmar en Devoluciones, igual que las de la computadora.</div></div>' +
      '<div id="kRep"><h2 class="sep">Lo que se queda: reparto entre locales</h2><div class="rep">' + DESTINOS.map(function (l) { return '<label>' + l + ordTag(l) + '<input type="number" inputmode="numeric" min="0" data-kr="' + l + '"></label>'; }).join('') + '</div><div id="kSuma" class="fdet"></div></div>' +
      '<input id="kNota" type="text" class="nov" maxlength="200" placeholder="Comentario (opcional)" value="' + esc(ini.novedad ? 'Novedad: ' + ini.novedad : '') + '">' +
      (ini.terminada ? '<h2 class="sep">Motivo de la corrección</h2><input id="kPorQue" type="text" class="nov" maxlength="200" placeholder="Obligatorio. Ej.: se contó mal">' : '') +
      '<div id="kMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="kNo">Cancelar</button><button class="btn verde" id="kSi">Guardar</button></div></div>';
    if (ini.terminada) { $('kDev').disabled = true; $('kDev').parentNode.style.display = 'none'; $('kTodas').style.display = 'none'; $('kNota').style.display = 'none'; }
    $('editor').style.display = 'block';
    peBox(x, rv);
    if (faltaCrear(x) && (!rv || rv.espera)) { $('editor').querySelector('.idesc').insertAdjacentHTML('afterend', '<div class="isininv">Este producto no está en el inventario.</div>' + botonCrear(x)); enlazarCrear($('editor')); }
    avisoEditor();
    var reps = Array.prototype.slice.call(document.querySelectorAll('[data-kr]'));
    var num = function (i) { return Math.max(0, parseInt(i.value, 10) || 0); };
    var queda = function () { return Math.max(0, num($('kLlego')) - num($('kDev'))); };
    var leerRep = function () { var r = {}; reps.forEach(function (i) { var n = num(i); if (n > 0) r[i.getAttribute('data-kr')] = n; }); return r; };
    var ponerRep = function () { var r = repAjustado(base, queda() * fU); reps.forEach(function (i) { i.value = r[i.getAttribute('data-kr')] || ''; }); };
    var error = function () {
      var l = num($('kLlego')), d = num($('kDev')), s = sumaRep(leerRep());
      if (ini.terminada && l < d) return 'Ya se devolvieron ' + d + ': no pueden haber llegado menos.';
      if (ini.terminada && $('kPorQue').value.trim().length < 3) return 'Escribe el motivo de la corrección.';
      if (d > l) return 'No se puede devolver más de lo que llegó.';
      if (!rv && !d) return 'Escribe cuántas se devuelven.';
      if (d && !$('kMotivo').value) return 'Elige el motivo de la devolución.';
      if (queda() && !repCuadra(x, s, queda())) return 'El reparto suma ' + s + ' y se quedan ' + queda() + (x.paquete > 1 && S.cap >= 16 ? ' paquete(s) (' + queda() * x.paquete + ' unidades)' : '') + '.';
      return '';
    };
    var ver = function () {
      var d = num($('kDev')), q = queda(), s = sumaRep(leerRep());
      $('kMot').style.display = (d || tenia) && !ini.terminada ? 'block' : 'none';
      $('kRep').style.display = q ? 'block' : 'none';
      $('kSuma').innerHTML = repCuadra(x, s, q) ? 'Repartido completo (' + repTxt(x, s, q) + ')' : '<span class="mal">Repartiste ' + s + ' de ' + q + (x.paquete > 1 && S.cap >= 16 ? ' paquete(s) o ' + q * x.paquete + ' unidades' : '') + '</span>';
      $('kSi').textContent = ini.terminada ? 'Guardar corrección' : d ? 'Guardar: devolver ' + d + (q ? ', se quedan ' + q : '') : 'Guardar';
    };
    $('kLlego').oninput = $('kDev').oninput = function () { ponerRep(); ver(); };
    $('kTodas').onclick = function () { $('kDev').value = num($('kLlego')); ponerRep(); ver(); };
    reps.forEach(function (i) { i.oninput = ver; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-kl]'), function (b) { b.onclick = function () { p.local = b.getAttribute('data-kl'); Array.prototype.forEach.call(document.querySelectorAll('[data-kl]'), function (z) { z.classList.toggle('on', z === b); }); }; });
    ponerRep(); ver();
    $('kNo').onclick = function () { S.linea = ''; cerrarEditor(); pulso(); };
    $('kSi').onclick = function () {
      var e = error(), id = S.fac.factura.id;
      if (e) { $('kMsg').innerHTML = '<div class="res malo">' + esc(e) + '</div>'; return; }
      var d = { accion: 'corregir', id: id, linea: x.linea, firma: p.firma, llego: num($('kLlego')), devolver: num($('kDev')), motivo: num($('kDev')) ? $('kMotivo').value : '',
        reparto: leerRep(), etiqueta: p.etiqueta, nota: $('kNota').value.trim(), local: p.local };
      if (ini.terminada) { d.accion = 'corregirTerminada'; d.firma = firmaCorr(rv); d.motivo = $('kPorQue').value.trim(); delete d.devolver; }
      // Sin revisar todavía: el conteo queda igual a lo que se guarda, para que la computadora no marque una diferencia
      if (!rv && contado(x.linea) !== d.llego) sumar(x.linea, 0, d.llego);
      var campos = document.querySelectorAll('#editor input, #editor button, #editor select');
      Array.prototype.forEach.call(campos, function (z) { z.disabled = true; });
      $('kSi').textContent = 'Guardando…'; $('kMsg').innerHTML = '';
      vaciar().then(function () { S.envios++; return api(d); }).then(function (r) {
        S.envios++;
        if (S.fac && S.fac.factura.id === id) { S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas; if (r.marcados) traerOrdFac(true); }
        S.linea = ''; cerrarEditor(); pito(true);
        $('resultado').innerHTML = '<div class="res ok">' + esc(r.mensaje) + '</div>';
        aviso('Guardado: ' + esc(codigoMostrar(x)));
      }).catch(function (er) {
        if (!$('kMsg')) return;
        Array.prototype.forEach.call(campos, function (z) { z.disabled = false; });
        ver(); $('kMsg').innerHTML = '<div class="res malo">' + esc(er.message) + '</div>';
        pulso();
      });
    };
  }

  // 29/12: lo que está por encontrar de un producto ya confirmado
  function peHecho(r, x) {
    var id = S.fac.factura.id;
    if (S.fac && S.fac.factura.id === id) { S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas; }
    S.peTodos = null;
    S.linea = ''; cerrarEditor(); pito(true);
    $('resultado').innerHTML = '<div class="res ok">' + esc(r.mensaje) + '</div>';
    aviso('Guardado: ' + esc(codigoMostrar(x)));
  }
  function peMandar(d, x, boton) {
    if (boton.disabled) return;
    var campos = document.querySelectorAll('#editor input, #editor button, #editor select');
    Array.prototype.forEach.call(campos, function (z) { z.disabled = true; });
    d.id = S.fac.factura.id; d.linea = x.linea;
    api(d).then(function (r) { peHecho(r, x); }).catch(function (e) {
      Array.prototype.forEach.call(campos, function (z) { z.disabled = false; });
      if ($('peMsg')) $('peMsg').innerHTML = '<div class="res malo">' + esc(e.message) + '</div>';
    });
  }
  function peBox(x, rv) {
    var div = $('peBox');
    if (!div || S.cap < 18 || !rv || rv.estado === 'NO ES PRODUCTO' || rv.estado === 'YA INGRESADO') return;
    var com = rv.nota ? '<div class="fdet">Comentario: ' + esc(sinEmojis(rv.nota)) + '</div>' : '';
    var pintar = function (enc) {
      var h = '';
      if (rv.pe > 0 && enc) {
        h = '<div class="ipc"><b>¿Cuántas se encontraron?</b> (de ' + rv.pe + ')</div><input id="peN" type="number" inputmode="numeric" min="1" max="' + rv.pe + '" value="' + rv.pe + '">' +
          '<div class="fdet" style="margin-top:6px"><b>¿A qué local van?</b></div><div class="de" id="peLoc">' + DESTINOS.map(function (l) { return '<span data-pl="' + l + '"' + (l === 'Tabiazo' ? ' class="on"' : '') + '>' + l + '</span>'; }).join('') + '</div>' +
          '<div class="fila2" style="margin-top:8px"><button class="btn gris" id="peNo">Cancelar</button><button class="btn verde" id="peSi">Guardar y subir al stock</button></div>';
      } else if (rv.pe > 0) {
        h = '<div class="inov"><b>Por encontrar: ' + rv.pe + '</b> (están en otra caja). No se piden al proveedor mientras se buscan.</div>' +
          '<div class="fila2"><button class="btn verde" id="peEnc">La encontré</button><button class="btn rojo" id="peNoAp">No apareció</button></div>';
      } else if (rv.falta > 0) {
        h = '<div class="fdet">Faltan <b>' + rv.falta + '</b>. ¿Están en otra caja?</div><button class="btn gris" id="peMarcar">Marcar ' + rv.falta + ' como por encontrar</button>';
      }
      div.innerHTML = '<div class="caja" style="border:2px solid #c4b5fd; margin:8px 0">' + com + h + '<div id="peMsg"></div></div>';
      if (!h && !com) div.innerHTML = '';
      var loc = 'Tabiazo';
      Array.prototype.forEach.call(div.querySelectorAll('[data-pl]'), function (b) { b.onclick = function () { loc = b.getAttribute('data-pl'); Array.prototype.forEach.call(div.querySelectorAll('[data-pl]'), function (z) { z.classList.toggle('on', z === b); }); }; });
      if ($('peEnc')) $('peEnc').onclick = function () { pintar(true); };
      if ($('peNo')) $('peNo').onclick = function () { pintar(false); };
      if ($('peSi')) $('peSi').onclick = function () {
        var n = parseInt($('peN').value, 10) || 0;
        if (n < 1 || n > rv.pe) { $('peMsg').innerHTML = '<div class="res malo">Pueden ser entre 1 y ' + rv.pe + '.</div>'; return; }
        this.textContent = 'Guardando…'; peMandar({ accion: 'encontrado', cantidad: n, local: loc }, x, this);
      };
      if ($('peNoAp')) $('peNoAp').onclick = function () { this.textContent = 'Guardando…'; peMandar({ accion: 'noAparecio' }, x, this); };
      if ($('peMarcar')) $('peMarcar').onclick = function () { this.textContent = 'Guardando…'; peMandar({ accion: 'porEncontrar', cantidad: rv.falta }, x, this); };
    };
    pintar(false);
  }

  // ---------- 29/12: no es producto (flete, servicio…) ----------
  function panelNoProducto(linea, quitar) {
    var x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0], rv = S.fac.revisadas[x.linea];
    enProducto(x.linea);
    $('editor').innerHTML = '<div class="ecaja"><h2>' + (quitar ? 'Marcado como no es producto' : 'No es un producto') + '</h2><div id="ePres" data-l="' + x.linea + '"></div><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      (quitar ? '<div class="fdet">Lo marcó ' + esc(rv.por || '') + ' (' + esc(rv.fecha || '') + '). Si sí es mercadería, quita la marca y se cuenta como cualquier producto.</div>'
        : '<div class="fdet">Es un cobro de la factura (servicio, seguro, flete…), no mercadería: no entra al inventario, no lleva etiqueta y no cuenta como faltante. En el Gestor se paga igual.</div>' +
          '<label class="cfila"><input type="checkbox" id="npRec"><span>Recordarlo para las próximas facturas de <b>' + esc(S.fac.factura.proveedor) + '</b></span></label>') +
      '<div id="npMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="npNo">' + (quitar ? 'Cerrar' : 'Cancelar') + '</button><button class="btn ' + (quitar ? 'azul' : 'verde') + '" id="npSi">' + (quitar ? 'Sí es producto: quitar la marca' : 'Confirmar: no es producto') + '</button></div></div>';
    $('editor').style.display = 'block';
    avisoEditor();
    $('npNo').onclick = function () { S.linea = ''; cerrarEditor(); pulso(); };
    $('npSi').onclick = function () {
      var b = this, id = S.fac.factura.id;
      b.disabled = true; b.textContent = 'Guardando…';
      vaciar().then(function () { return api({ accion: quitar ? 'siEsProducto' : 'noProducto', id: id, linea: x.linea, recordar: !quitar && $('npRec').checked }); }).then(function (r) {
        if (S.fac && S.fac.factura.id === id) { S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas; }
        S.linea = ''; cerrarEditor(); pito(true);
        $('resultado').innerHTML = '<div class="res ok">' + esc(r.mensaje) + '</div>';
      }).catch(function (e) { b.disabled = false; b.textContent = quitar ? 'Sí es producto: quitar la marca' : 'Confirmar: no es producto'; if ($('npMsg')) $('npMsg').innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; pulso(); });
    };
  }

  // ---------- confirmar lo contado (sube al stock; la factura sigue abierta) ----------
  // Salen marcados los que llegaron completos. Los que no cuadran con la factura se marcan a mano, para no confirmar como
  // incompleto algo que otra persona todavía está contando.
  function panelConfirmar(una) {
    var l = una ? S.fac.items.filter(function (x) { return x.linea === String(una); }) : porConfirmar();
    if (!l.length) return aviso('No hay nada contado sin confirmar.', 'mal');
    var p = { destino: 'Tabiazo', etiqueta: 'DISTRICAUCHOS', filas: l.map(function (x) {
      var c = contado(x.linea), det = detalle(x.linea), s = c > 0 ? sumaRep(det.reparto) : 0, ot = otrosEn(x.linea), mal = s > 0 && !repCuadra(x, s, c);
      return { x: x, c: c, rep: s ? det.reparto : null, mal: mal, ot: ot, nov: det.novedad, si: !mal && (!!una || (c === x.cantidad && !ot.length)) };
    }) };
    var mandar = function () {
      var b = $('cfSi'), id = S.fac.factura.id, lineas = {};
      var peL = {};
      p.filas.forEach(function (f) { if (f.si) lineas[f.x.linea] = f.c; if (f.si && f.pe && f.c < f.x.cantidad) peL[f.x.linea] = f.x.cantidad - f.c; });
      Array.prototype.forEach.call(document.querySelectorAll('#editor input, #editor button'), function (z) { z.disabled = true; });
      b.textContent = 'Subiendo al stock…';
      vaciar().then(function () { S.envios++; return api({ accion: 'confirmar', id: id, lineas: lineas, local: p.destino, etiqueta: p.etiqueta, porEncontrar: peL }); }).then(function (r) {
        S.envios++;
        if (S.fac && S.fac.factura.id === id) { S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas; if (r.marcados) traerOrdFac(true); }
        S.linea = '';
        cerrarEditor(); pito(!!r.marcados);
        var impr = S.cap < 5 ? [] : p.filas.filter(function (f) { return f.si && f.c > 0 && f.x.inv && S.fac.revisadas[f.x.linea]; }).map(function (f) { return f.x.linea; });
        var sinInv = p.filas.filter(function (f) { return f.si && f.c > 0 && faltaCrear(f.x) && S.fac.revisadas[f.x.linea]; });
        $('resultado').innerHTML = '<div class="res ' + (r.marcados && !r.saltados.length ? 'ok' : 'faltan') + '">' + esc(r.mensaje) +
          sinInv.slice(0, 5).map(function (f) { return '<div class="isininv">' + esc(f.x.codigo) + ' no está en el inventario: su stock no ha subido.</div>' + botonCrear(f.x); }).join('') + (impr.length ? '<button class="btn azul" id="bEtqConf">Imprimir ' + (impr.length === 1 ? 'su etiqueta' : 'las etiquetas de estos ' + impr.length) + '</button>' : '') + '</div>';
        enlazarCrear($('resultado'));
        if ($('bEtqConf')) $('bEtqConf').onclick = function () { vistaEtiquetas('este', impr); };
        aviso(r.marcados ? r.marcados + ' producto(s) confirmados.' : 'No se confirmó nada.', r.marcados ? 'ok' : 'mal');
        $('resultado').scrollIntoView({ block: 'center' });
      }).catch(function (e) {
        if (!$('cMsg')) return;
        pintar();
        $('cMsg').innerHTML = '<div class="res malo">' + esc(e.message) + '</div>';
      });
    };
    var pintar = function () {
      var n = p.filas.filter(function (f) { return f.si; }).length, libre = p.filas.some(function (f) { return f.si && !f.rep && f.c > 0; });
      $('editor').innerHTML = '<div class="ecaja"><h2>Confirmar lo contado</h2><div class="fdet">Lo marcado sube al stock. La factura sigue abierta.</div>' +
        p.filas.map(function (f, i) {
          var dif = f.c === f.x.cantidad ? '' : f.c === 0 ? 'No llegó' : f.c < f.x.cantidad ? 'Faltan ' + (f.x.cantidad - f.c) : 'Llegaron ' + (f.c - f.x.cantidad) + ' de más';
          return '<label class="cfila' + (f.mal ? ' no' : '') + '"><input type="checkbox" data-cf="' + i + '"' + (f.si ? ' checked' : '') + (f.mal ? ' disabled' : '') + '><span><b>' + esc(codigoMostrar(f.x)) + '</b> · ' + f.c + ' de ' + f.x.cantidad +
            (dif ? ' <b class="dif">' + dif + '</b>' : '') + (f.rep ? '<br>→ ' + textoRep(f.rep) : '') + (f.nov ? '<br>Novedad: ' + esc(f.nov) : '') +
            (f.mal ? '<br><b class="mal">El reparto no suma ' + f.c + ': ábrelo y corrígelo</b>' : '') + (f.ot.length ? '<br><b class="dif">' + quienes(f.ot) + ' está con este producto</b>' : '') +
            (!f.x.inv ? '<br>No está en el inventario: sube al stock cuando lo crees' : '') + '</span></label>' +
            (S.cap >= 18 && f.si && f.c < f.x.cantidad ? '<label class="cfila" style="margin-left:26px; border:1px solid #c4b5fd"><input type="checkbox" data-pe="' + i + '"' + (f.pe ? ' checked' : '') + '><span>Las ' + (f.x.cantidad - f.c) + ' que faltan están en otra caja: <b>por encontrar</b> (no se piden al proveedor todavía)</span></label>' : '');
        }).join('') +
        (libre ? '<h2 class="sep">¿A qué local va lo que no tiene reparto?</h2><div class="de" id="cDest">' + DESTINOS.map(function (d) { return '<span data-dst="' + d + '"' + (d === p.destino ? ' class="on"' : '') + '>' + d + '</span>'; }).join('') + '</div>' : '') +
        '<h2 class="sep">Etiqueta</h2><div class="de" id="cEtq"><span data-e="DISTRICAUCHOS"' + (p.etiqueta === 'DISTRICAUCHOS' ? ' class="on"' : '') + '>Districauchos</span><span data-e="PROVEEDOR"' + (p.etiqueta === 'PROVEEDOR' ? ' class="on"' : '') + '>La del proveedor</span></div>' +
        '<div id="cMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="cfNo">Cancelar</button><button class="btn verde" id="cfSi"' + (n ? '' : ' disabled') + '>Confirmar ' + n + '</button></div></div>';
      $('editor').style.display = 'block';
      Array.prototype.forEach.call(document.querySelectorAll('[data-cf]'), function (c) { c.onchange = function () { p.filas[+c.getAttribute('data-cf')].si = c.checked; pintar(); }; });
      Array.prototype.forEach.call(document.querySelectorAll('[data-pe]'), function (c) { c.onchange = function () { p.filas[+c.getAttribute('data-pe')].pe = c.checked; }; });
      Array.prototype.forEach.call(document.querySelectorAll('#cDest [data-dst]'), function (b) { b.onclick = function () { p.destino = b.getAttribute('data-dst'); pintar(); }; });
      Array.prototype.forEach.call(document.querySelectorAll('#cEtq [data-e]'), function (b) { b.onclick = function () { p.etiqueta = b.getAttribute('data-e'); pintar(); }; });
      $('cfNo').onclick = cerrarEditor;
      $('cfSi').onclick = mandar;
    };
    pintar();
  }

  // ---------- productos nuevos (no están en el inventario) ----------
  function money(n) { return '$' + (Number(n) || 0).toFixed(2); }
  function vistaNuevos() {
    S.nuevoUno = ''; $('bNuevosTodos').style.display = 'none';
    cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul';
    mostrar('vNuevos');
    $('nuevosCab').innerHTML = '<div class="fprov">' + esc(S.fac.factura.proveedor) + '</div><div class="fdet">Factura N° ' + esc(S.fac.factura.numero) + '</div>';
    $('nuevosLista').innerHTML = '<div class="caja gris">Buscando coincidencias en el inventario… (puede tardar unos segundos)</div>';
    api({ accion: 'nuevos', id: S.fac.factura.id }).then(function (r) { if (S.nuevoUno) return; S.nuevos = r.items; pintarNuevos(); })
      .catch(function (e) { $('nuevosLista').innerHTML = '<div class="caja mal">' + esc(e.message) + '</div>'; });
  }
  function pintarNuevos() {
    cerrarOtro();   // 22/12: la cámara del buscador se cierra antes de volver a pintar
    var l = S.nuevos || [];
    if (!l.length) { $('nuevosLista').innerHTML = '<div class="caja">Todos los productos de esta factura ya están en el inventario.</div>'; return; }
    $('nuevosLista').innerHTML = l.map(function (x, i) {
      if (x.hecho) return '<div class="caja nuevo hecho"><div class="icod">' + esc(x.hecho.codigo) + '</div><div class="idesc">' + esc(x.hecho.descripcion) + '</div><div class="fdet">' + esc(x.hechoTxt) + '</div></div>';
      var cands = x.candidatos.map(function (c, j) {
        return '<div class="cand' + (c.otroProv ? ' otro' : '') + '" data-i="' + i + '" data-j="' + j + '">' +
          '<div class="icod">' + esc(c.codigo) + (c.igual ? ' <span class="chip verde">mismo código</span>' : /letra de diferencia/.test(c.por) ? ' <span class="chip verde">casi el mismo código</span>' : '') + '</div><div class="idesc">' + esc(c.descripcion) + '</div>' +
          '<div class="cprecio">Precio de venta <b>' + money(c.precio) + '</b></div>' + provHtml(c) + (c.clave ? '<div class="fdet">Los dos dicen <b>' + esc(c.clave) + '</b></div>' : c.por ? '<div class="fdet">Parecido por ' + esc(c.por) + '</div>' : '') + (c.aviso ? '<div class="mal" style="font-size:13px">' + esc(c.aviso) + '</div>' : '') +
          (c.otroProv ? (S.cap >= 5 ? '<div class="otroprov">Ya lo tenemos, pero de otro proveedor: <b>' + esc(c.proveedor) + '</b>.<br>Si es otra marca, créalo aparte con el botón verde de abajo.<br>Si es la misma empresa con otro nombre, únelas aquí:</div><button class="btn misma" data-misma="' + i + ',' + j + '">Unir: es la misma empresa</button>' : '<div class="mal" style="font-size:13px">Es de otro proveedor (' + esc(c.proveedor) + '): no se puede enlazar aquí.</div>') : '<button class="btn azul">Es este</button>') + '</div>';
      }).join('');
      return '<div class="caja nuevo"><div class="fdet">Producto ' + x.linea + ' de la factura · llegan ' + x.cantidad + '</div>' +
        '<div class="icod">' + esc(x.codigo) + '</div><div class="idesc grande">' + esc(x.descripcion) + '</div>' +
        (x.costo > 0 ? cuadros([[x.paquete > 1 ? 'Costo por unidad' : 'Costo con IVA', dinero(x.costo), 'c']].concat(x.precioSugerido > 0 ? [[x.paquete > 1 ? 'Precio por unidad' : 'Precio sugerido', dinero(x.precioSugerido), 'v']] : [])) : '') +
        (x.paquete > 1 ? '<div class="paqv">Viene en paquete de <b>' + x.paquete + '</b> y se vende suelto: llegan ' + x.cantidad + ' = ' + x.cantidad * x.paquete + ' unidades</div>' : '') +
        (x.noProducto ? '<div class="gris">Parece que no es producto (servicio, flete…).</div>' : '') +
        (cands ? '<h2 style="margin-top:10px">¿Ya existe? Coincidencias:</h2>' + cands : '<div class="fdet" style="margin-top:8px">No encontré nada parecido en el inventario.</div>') +
        enlazarHtml(i) + '<button class="btn verde" data-crear="' + i + '">' + (cands ? 'No es ninguno: crear producto nuevo' : 'Crear producto nuevo') + '</button></div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.cand:not(.otro) .btn'), function (b) {
      var d = b.parentNode; b.onclick = function () { esEste(+d.getAttribute('data-i'), +d.getAttribute('data-j'), b); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-misma]'), function (b) { b.onclick = function () { var k = b.getAttribute('data-misma').split(','); mismaEmpresa(+k[0], +k[1], b); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-crear]'), function (b) { b.onclick = function () { formCrear(+b.getAttribute('data-crear')); }; });
    enlazarBind();
    stockCand($('nuevosLista'));
  }
  // ---------- 23/12: stock por sucursal en las coincidencias (se pide al verse, de 15 en 15) ----------
  var stkCola = [], stkT = null;
  function stockCand(root) {
    if (S.cap < 13 || !root) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-cstk]:not([data-stko])'), function (z) {
      z.setAttribute('data-stko', '1'); z.innerHTML = '<div class="istk gris">Stock: consultando…</div>';
      if (window.IntersectionObserver) {
        var o = new IntersectionObserver(function (es) { if (es.some(function (x) { return x.isIntersecting; })) { o.disconnect(); stkPedir(z); } });
        o.observe(z);
      } else stkPedir(z);
    });
  }
  function stkPedir(z) { stkCola.push(z); clearTimeout(stkT); stkT = setTimeout(stkMandar, 120); }
  function stkMandar() {
    var l = stkCola.splice(0, stkCola.length), cods = [];
    l.forEach(function (z) { var c = z.getAttribute('data-cstk'); if (cods.indexOf(c) === -1) cods.push(c); });
    for (var i = 0; i < cods.length; i += 15) (function (parte) {
      api({ accion: 'stock', codigos: parte }).then(function (x) { return x.stock || {}; }, function () { return {}; }).then(function (st) {
        l.forEach(function (z) { var c = z.getAttribute('data-cstk'); if (parte.indexOf(c) !== -1) z.innerHTML = st[c] ? stockTxt(st[c], c) : '<div class="istk gris">Stock: no se pudo leer</div>'; });
      });
    })(cods.slice(i, i + 15));
  }
  // ---------- 23/12: costo, precio y ganancia en "Buscar un producto" ----------
  function libreCosto(p) {
    var c = Number(p.costo) || 0, v = Number(p.precio) || 0, d = v - c;
    if (S.cap < 13 || !(c > 0)) return '<div class="cprecio">Precio de venta <b>' + money(v) + '</b></div>';
    var l = [['Costo con IVA', dinero(c), 'c'], ['Precio de venta', dinero(v), 'v']];
    if (v > 0) l.push([d < 0 ? 'PÉRDIDA' : 'Ganancia', dinero(Math.abs(d)), d < 0 ? 'p' : 'g', Math.round(100 * Math.abs(d) / c) + '%']);
    return cuadros(l) + (p.costoDe ? (p.costoDe === 'inventario' ? '<div class="fdet gris">Costo del inventario</div>' : '<div class="fdet gris">Costo de la ' + esc(p.costoDe) + '</div>') : '');
  }
  // ---------- 23/12: código que sale en la etiqueta (por defecto el alterno; el celular recuerda lo elegido por producto) ----------
  function codEtqMapa() { try { return JSON.parse(LS.getItem('bod_codetq') || '{}') || {}; } catch (e) { return {}; } }
  function codEtqGuardado(codigo) { var k = String(codigo).toUpperCase(); if (S.codEtq && S.cap >= 18) return S.codEtq[k] || undefined; return codEtqMapa()[k] || undefined; }
  // 29/12: lo que este celular tenía guardado se sube al sistema una vez (no pisa lo que ya eligieron en otro aparato)
  function codEtqSubir() {
    var m = codEtqMapa();
    if (S.cap < 18 || S.subiendoEtq || !Object.keys(m).length) return;
    S.subiendoEtq = true;
    api({ accion: 'codEtqSubir', mapa: m }).then(function (r) { S.subiendoEtq = false; LS.removeItem('bod_codetq'); if (r.mapa) S.codEtq = r.mapa; }).catch(function () { S.subiendoEtq = false; });
  }
  function codEtqDe(codigo, alterno) { return codEtqGuardado(codigo) || alterno || codigo; }
  function codEtqPoner(codigo, cod, defecto) {
    var g = codEtqMapa(), k = String(codigo).toUpperCase();
    if (S.cap >= 18 && S.codEtq) {
      if (!cod || cod === defecto) delete S.codEtq[k]; else S.codEtq[k] = cod;
      api({ accion: 'codEtqPoner', codigo: codigo, cod: !cod || cod === defecto ? '' : cod }).then(function (r) { if (r.mapa) S.codEtq = r.mapa; }).catch(function (e) { aviso(esc(e.message), 'mal'); });
      return;
    }
    if (!cod || cod === defecto) delete g[k]; else g[k] = cod;
    var ks = Object.keys(g); while (ks.length > 500) delete g[ks.shift()];
    LS.setItem('bod_codetq', JSON.stringify(g));
  }
  function codEtqHtml(key, codigo, alterno, corto) {
    if (S.cap < 13) return '';
    return '<div class="codetq" style="margin-top:8px">' + (corto ? '' : '<div class="fdet">Código en la etiqueta: <b data-cev="' + key + '">' + esc(codEtqDe(codigo, alterno)) + '</b></div>') +
      '<button class="btn gris" style="padding:7px 10px; font-size:14px; margin-top:4px" data-cec="' + key + '">Cambiar código de la etiqueta</button><div data-cel="' + key + '"></div></div>';
  }
  function codEtqBind(div, dato) {
    Array.prototype.forEach.call(div.querySelectorAll('[data-cec]'), function (b) {
      b.onclick = function (ev) {
        if (ev) ev.stopPropagation();
        var k = b.getAttribute('data-cec'), o = dato(k), cont = div.querySelector('[data-cel="' + k + '"]');
        if (cont.innerHTML) { cont.innerHTML = ''; return; }
        cont.innerHTML = '<div class="gris">Buscando los códigos del producto…</div>';
        api({ accion: 'codigosEtq', codigo: o.codigo }).then(function (r) {
          var act = codEtqGuardado(o.codigo) || r.defecto;
          var elegir = function (cod) {
            codEtqPoner(o.codigo, cod, r.defecto); cont.innerHTML = '';
            var v = div.querySelector('[data-cev="' + k + '"]'); if (v) v.textContent = cod;
            aviso('La etiqueta de ' + esc(o.codigo) + ' sale con ' + esc(cod) + '.');
            if (o.listo) o.listo();
          };
          var registrar = function (cod, btn) {
            if (btn.getAttribute('data-ocupado')) return;
            btn.setAttribute('data-ocupado', '1');
            api({ accion: 'codigoEtqNuevo', codigo: o.codigo, cod: cod }).then(function (x) { aviso(esc(x.mensaje)); elegir(x.cod); })
              .catch(function (e) { btn.removeAttribute('data-ocupado'); aviso(esc(e.message), 'mal'); });
          };
          cont.innerHTML = '<div class="fdet" style="margin-top:6px">Toca el código que quieres en la etiqueta:</div><div class="de" style="margin-top:4px">' + r.codigos.map(function (c, j) {
            return '<span data-cj="' + j + '"' + (c.cod === act ? ' class="on"' : '') + '>' + esc(c.cod) + '<br><small style="font-weight:normal">' + esc(c.tipo) + (c.cod === r.defecto ? ' (normal)' : '') + '</small></span>';
          }).join('') + '</div>' +
            '<div class="fdet" style="margin-top:8px">¿Otro código? Escríbelo:</div><input type="text" data-cotro placeholder="Ej. 27722" autocapitalize="characters">' +
            '<button class="btn azul" data-cok>Usar este código</button>';
          Array.prototype.forEach.call(cont.querySelectorAll('[data-cj]'), function (s) {
            s.onclick = function (ev) { if (ev) ev.stopPropagation(); var c = r.codigos[+s.getAttribute('data-cj')]; if (c.registrado) elegir(c.cod); else registrar(c.cod, s); };
          });
          cont.querySelector('[data-cotro]').onclick = function (ev) { if (ev) ev.stopPropagation(); };
          cont.querySelector('[data-cok]').onclick = function (ev) {
            if (ev) ev.stopPropagation();
            var v = cont.querySelector('[data-cotro]').value.trim();
            if (!v) return aviso('Escribe el código.', 'mal');
            registrar(v, this);
          };
        }).catch(function (e) { cont.innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
      };
    });
  }
  // ---------- 22/12: buscar en el inventario para enlazar cuando no sale en las coincidencias ----------
  // El proveedor de cada coincidencia (pedido del cliente 22/12)
  function provHtml(c, sinStock) {
    if (S.cap < 12) return '';   // un POS anterior solo manda el proveedor cuando es de otro
    return (c.proveedor ? '<div class="fdet">Proveedor: <b>' + esc(c.proveedor) + '</b>' + (c.marca ? ' · Marca: <b>' + esc(c.marca) + '</b>' : '') + '</div>' : '<div class="fdet gris">Sin proveedor en el inventario</div>') +
      (S.cap >= 13 && !sinStock && c.codigo ? '<div data-cstk="' + esc(c.codigo) + '"></div>' : '');   // 23/12: stock por sucursal
  }
  function enlazarHtml(i) {
    if (S.cap < 12) return '';
    return '<button class="btn gris" id="bEnlAbrir' + i + '">¿No sale? Buscarlo en el inventario</button>' +
      '<div id="enl' + i + '" style="display:none"><input type="search" id="inEnl' + i + '" placeholder="Código o descripción">' +
      '<div class="fila2"><button class="btn verde" id="bEnlBus' + i + '">Buscar</button><button class="btn azul" id="bEnlCam' + i + '">Escanear</button></div>' +
      '<div id="lectorEnl' + i + '"></div><div id="resEnl' + i + '"></div></div>';
  }
  function enlazarBind() {
    (S.nuevos || []).forEach(function (x, i) {
      var a = $('bEnlAbrir' + i); if (!a) return;
      a.onclick = function () { a.style.display = 'none'; $('enl' + i).style.display = 'block'; $('inEnl' + i).focus(); };
      $('bEnlBus' + i).onclick = function () { buscarEnlazar(i, $('inEnl' + i).value); };
      $('inEnl' + i).onkeydown = function (e) { if (e.key === 'Enter') buscarEnlazar(i, this.value); };
      $('bEnlCam' + i).onclick = function () { alternarCamara('bEnlCam' + i, 'lectorEnl' + i, function (cod) { $('inEnl' + i).value = cod; buscarEnlazar(i, cod); }); };
    });
  }
  function buscarEnlazar(i, q) {
    var x = S.nuevos[i], div = $('resEnl' + i);
    q = String(q || '').trim();
    if (q.length < 2) return aviso('Escribe el código o la descripción.', 'mal');
    var turno = x.turnoEnl = (x.turnoEnl || 0) + 1;
    div.innerHTML = '<div class="gris">Buscando "' + esc(q) + '"…</div>';
    api({ accion: 'buscarEnlazar', id: S.fac.factura.id, q: q }).then(function (r) {
      if (x.turnoEnl !== turno || S.nuevos[i] !== x || !$('resEnl' + i)) return;
      var l = r.items || [];
      if (!l.length) { div.innerHTML = '<div class="res malo">No encontré "' + esc(q) + '" en el inventario. Prueba con otra parte del código o con la descripción.</div>'; return; }
      div.innerHTML = l.map(function (c, k) {
        return '<div class="cand' + (c.otroProv ? ' otro' : '') + '"><div class="icod">' + esc(c.codigo) + '</div><div class="idesc">' + esc(c.descripcion) + '</div>' +
          '<div class="cprecio">Precio de venta <b>' + money(c.precio) + '</b></div>' + provHtml(c) +
          (c.otroProv ? '<div class="mal" style="font-size:13px">Es de otro proveedor (' + esc(c.proveedor) + '): no se puede enlazar aquí. Si es otra marca, créalo aparte con el botón verde de abajo.</div>'
            : '<button class="btn azul" data-enl="' + k + '">Es este</button>') + '</div>';
      }).join('');
      Array.prototype.forEach.call(div.querySelectorAll('[data-enl]'), function (b) { b.onclick = function () { esEste(i, -1, b, l[+b.getAttribute('data-enl')]); }; });
      stockCand(div);
    }).catch(function (e) { if (x.turnoEnl === turno && $('resEnl' + i)) div.innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
  }
  // 29/12: al crear o enlazar, el producto llega sin stock: se pide aquí y se pone donde se esté viendo
  function stkDeInv(x) {
    if (!x || !x.inv || x.inv.stock || S.cap < 17) return;
    var cod = x.inv.codigo, id = S.fac && S.fac.factura.id;
    api({ accion: 'stock', codigos: [cod] }).then(function (r) {
      var st = (r.stock || {})[cod];
      if (!st || !x.inv || x.inv.codigo !== cod || !S.fac || S.fac.factura.id !== id) return;
      x.inv.stock = st;
      var e = $('editor'), p = e && e.style.display === 'block' ? e.querySelector('#ePres') : null;
      if (p && p.getAttribute('data-l') === String(x.linea)) {
        if (!e.querySelector('.istk')) { var dsc = e.querySelector('.idesc'); if (dsc) dsc.insertAdjacentHTML('afterend', stockTxt(st, cod)); }
      } else if (S.vista === 'vFactura') pintarFactura();
    }).catch(function () {});
  }
  function marcarHecho(i, inv, txt) {
    var x = S.nuevos[i];
    x.hecho = inv; x.hechoTxt = txt;
    var it = S.fac.items.filter(function (y) { return y.linea === x.linea; })[0];
    if (S.nuevoUno === String(x.linea) && it && inv) return creadoUno(it, inv, txt);
    if (it && inv) { it.inv = { codigo: inv.codigo, descripcion: inv.descripcion, alterno: inv.alterno || '', precio: inv.precio || 0, oem: inv.oem || '' }; stkDeInv(it); }
    pintarNuevos();
    aviso(esc(txt));
  }
  // El proveedor de la factura y el del producto son la misma empresa: se unen en un grupo (el mismo del Gestor)
  function mismaEmpresa(i, j, btn, elegidos) {
    var x = S.nuevos[i], c = x.candidatos[j], id = S.fac.factura.id, una = S.nuevoUno, txt = btn.textContent;
    var viejo = btn.parentNode.querySelector('.elegirprov'); if (viejo) viejo.parentNode.removeChild(viejo);
    if (!elegidos && !confirm('¿' + c.proveedor + ' y ' + S.fac.factura.proveedor + ' son la MISMA empresa?\n\nVan a compartir códigos al revisar facturas y en el Gestor quedan en un solo grupo, para pagarlas juntas. Si te equivocas, se separan en el Gestor.')) return;
    btn.disabled = true; btn.textContent = 'Uniendo…';
    api({ accion: 'mismaEmpresa', id: id, codigo: c.codigo, elegidos: elegidos || {} }).then(function (r) {
      if (r.elegir || r.exito === false) { btn.disabled = false; btn.textContent = txt; return elegirEmpresa(i, j, btn, r, elegidos || {}); }
      aviso(esc(r.mensaje));
      if (!S.fac || S.fac.factura.id !== id || S.vista !== 'vNuevos') return;
      if (una) crearAhora(una); else vistaNuevos();
      // otros productos de la factura también pueden reconocerse ahora
      return api({ accion: 'abrir', id: id }).then(function (f) {
        if (!S.fac || S.fac.factura.id !== id) return;
        f.items.forEach(function (n) { var y = S.fac.items.filter(function (z) { return z.linea === n.linea; })[0]; if (y && !y.inv && n.inv) y.inv = n.inv; else if (y && y.inv && n.inv && !y.inv.stock && n.inv.stock && y.inv.codigo === n.inv.codigo) y.inv.stock = n.inv.stock; });
        if (S.vista === 'vFactura' && $('editor').style.display !== 'block') pintarFactura();
      }).catch(function () {});
    }).catch(function (e) { btn.disabled = false; btn.textContent = txt; aviso(esc(e.message), 'mal'); });
  }
  // 17/12: varios proveedores parecidos, o ya están en grupos distintos: se resuelve aquí mismo, sin ir al Gestor
  function elegirEmpresa(i, j, btn, r, elegidos) {
    var caja = document.createElement('div');
    caja.className = 'elegirprov';
    if (r.elegir) {
      caja.innerHTML = '<b>¿Cuál de estos es ' + esc(r.elegir.para) + '?</b>' + r.elegir.opciones.map(function (o, k) {
        return '<button class="btn gris" data-k="' + k + '">' + esc(o.nombre) + '<span>' + (o.grupo ? esc(o.grupo) : 'sin grupo') + '</span></button>';
      }).join('') + '<button class="btn gris" data-k="nuevo">Ninguno: agregarlo como proveedor nuevo</button>';
      Array.prototype.forEach.call(caja.querySelectorAll('[data-k]'), function (b) {
        b.onclick = function () {
          var k = b.getAttribute('data-k'), el = {};
          Object.keys(elegidos).forEach(function (n) { el[n] = elegidos[n]; });
          el[r.elegir.para] = k === 'nuevo' ? '__NUEVO__' : r.elegir.opciones[+k].nombre;
          mismaEmpresa(i, j, btn, el);
        };
      });
    } else {
      caja.innerHTML = '<div>' + esc(r.mensaje) + '</div><button class="btn azul">Abrir Proveedores y grupos</button>';
      caja.querySelector('button').onclick = function () { vistaProveedores(); $('inProv').value = r.buscar || ''; pintarProv(); };
    }
    btn.parentNode.insertBefore(caja, btn.nextSibling);
    caja.scrollIntoView({ block: 'nearest' });
  }
  function esEste(i, j, btn, c0) {
    var x = S.nuevos[i], c = c0 || x.candidatos[j];
    if (!confirm((/otra descripción/.test(c.por) || c.aviso ? 'OJO: ' + (c.aviso || 'el código es igual pero la descripción es distinta.') + '\n\nFactura: ' + x.descripcion + '\nInventario: ' + c.descripcion + '\n\n' : '') + '¿' + x.codigo + ' de la factura es el producto ' + c.codigo + ' (' + c.descripcion + ')?')) return;
    btn.disabled = true; btn.textContent = 'Guardando…';
    api({ accion: 'esEste', id: S.fac.factura.id, linea: x.linea, codigo: c.codigo })
      .then(function (r) { marcarHecho(i, r.inv || { codigo: c.codigo, descripcion: c.descripcion }, r.mensaje); })
      .catch(function (e) { btn.disabled = false; btn.textContent = 'Es este'; aviso(esc(e.message), 'mal'); });
  }
  function formCrear(i) {
    var x = S.nuevos[i], it = S.fac.items.filter(function (y) { return y.linea === x.linea; })[0] || x;
    $('editor').innerHTML = '<div class="ecaja"><h2>Crear producto nuevo</h2>' +
      '<div class="fdet">Descripción (como se va a ver en el sistema)</div><textarea id="cDesc" rows="3">' + esc(String(x.descripcion || '').toUpperCase()) + '</textarea>' +
      (S.cap >= 10 ? '<div id="cCuadros"></div>' + paqCrearHtml(x) : (x.costo > 0 ? cuadros([['Costo con IVA', dinero(x.costo), 'c']].concat(x.precioSugerido > 0 ? [['Precio sugerido', dinero(x.precioSugerido), 'v']] : [])) : '')) +
      '<div class="fdet" style="margin-top:10px">Precio de venta' + (x.precioSugerido > 0 ? ' (sugerido por el sistema: <b id="cSugTxt">' + money(x.precioSugerido) + '</b>)' : '') + '</div>' +
      '<input id="cPrecio" type="number" inputmode="decimal" step="0.01" min="0" value="' + (x.precioSugerido > 0 ? x.precioSugerido.toFixed(2) : '') + '" class="precio"><div id="cGan" class="cgan"></div>' +
      '<div class="fdet" style="margin-top:10px">Código</div><input id="cCod" type="text" value="' + esc(x.codigoSugerido) + '">' +
      (x.codigoMotivo === 'limpio' ? '<div class="gris">Sin puntos ni guiones, para que el lector lo lea bien.</div>' : x.codigoMotivo === 'otro' ? '<div class="gris">' + esc(x.codigo) + ' ya es de otro producto: se crea con este.</div>' : '') +
      (S.cap >= 5 ? '<div class="fdet" style="margin-top:10px">Código OEM</div>' + campoOem(x.oemSugerido || '') : '') +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="cNo">Cancelar</button><button class="btn verde" id="cSi">Crear</button></div></div>';
    $('editor').style.display = 'block';
    if (S.cap >= 5) activarOem(codigosLeidos(it));
    S.cCosto = x.costo;
    var gan = function () { var p = parseFloat($('cPrecio').value) || 0, co = S.cCosto; $('cGan').innerHTML = co > 0 && p > 0 ? (p < co ? '<b class="mal">' + ganancia(co, p) + '</b>' : ganancia(co, p)) : ''; };
    $('cPrecio').oninput = gan;
    if (S.cap >= 10) paqCrearActivar(x, gan); gan();
    $('cNo').onclick = function () { $('editor').style.display = 'none'; $('editor').innerHTML = ''; };
    $('cSi').onclick = function () {
      var desc = $('cDesc').value.trim(), precio = parseFloat($('cPrecio').value), cod = $('cCod').value.trim();
      if (!desc) return aviso('Escribe la descripción.', 'mal');
      if (!(precio > 0)) return aviso('Escribe el precio de venta.', 'mal');
      if (S.cCosto > 0 && precio < S.cCosto && !confirm('El precio ' + dinero(precio) + ' es MENOR que el costo ' + dinero(S.cCosto) + '. ¿Crearlo así?')) return;
      var paq = S.cap >= 10 ? paqElegido(x) : undefined;
      if (paq === null) return aviso('Escribe cuántas unidades trae cada paquete (2 o más).', 'mal');
      var b = this; b.disabled = true; b.textContent = 'Creando…';
      api({ accion: 'crear', id: S.fac.factura.id, linea: x.linea, descripcion: desc, precio: precio, codigo: cod, oem: S.cap >= 5 ? $('oeIn').value.trim() : undefined, paquete: paq })
        .then(function (r) { $('editor').style.display = 'none'; $('editor').innerHTML = ''; if (paq !== undefined) paqAnotar(x.linea, paq); marcarHecho(i, r.inv || { codigo: cod, descripcion: desc }, r.mensaje); })
        .catch(function (e) { b.disabled = false; b.textContent = 'Crear'; aviso(esc(e.message), 'mal'); });
    };
  }

  // ---------- 18/12 punto 7: viene en paquete (set) y se vende suelto ----------
  // Se cuenta, se reparte y se etiqueta por paquete (lo que tienen en la mano); al stock entran las unidades.
  function paqItem(linea) { return (S.fac && S.fac.items || []).filter(function (y) { return y.linea === String(linea); })[0]; }
  function paqAnotar(linea, u) { var it = paqItem(linea); if (it) it.paquete = u > 1 ? u : 0; }
  function paqPrecioU(co, f) { f = f || [3, 4, 2.1]; return co > 0 ? Math.ceil(Math.round(co * (co < f[0] ? f[1] : f[2]) * 10000) / 500 - 1e-9) / 20 : 0; }
  function paqCrearHtml(x) {
    var u = x.paquete > 1 ? x.paquete : x.paqSug > 1 ? x.paqSug : '';
    return '<div class="paqbox"><label class="paqchk"><input type="checkbox" id="cPaq"' + (x.paquete > 1 ? ' checked' : '') + '> Viene en paquete y se vende suelto</label>' +
      (x.paqSug > 1 && !(x.paquete > 1) ? '<div class="fdet">La descripción dice <b>' + x.paqSug + ' unidades</b>.</div>' : '') +
      '<div id="cPaqDet"><div class="libimp" style="margin-top:6px"><span>Cada paquete trae</span><input type="number" inputmode="numeric" id="cPaqN" min="2" max="1000" value="' + u + '"><span>unidades</span></div>' +
      '<div id="cPaqTxt" class="fdet"></div></div></div>';
  }
  function paqElegido(x) {
    if (!$('cPaq')) return undefined;
    if (!$('cPaq').checked) return x.paquete > 1 ? 1 : undefined;
    var u = parseInt($('cPaqN').value, 10);
    return u >= 2 && u <= 1000 ? u : null;
  }
  function paqCrearActivar(x, gan) {
    var cp = x.costoPaquete || x.costo, sugPaq = x.paquete > 1 ? 0 : x.precioSugerido;
    function cuenta() {
      var on = $('cPaq').checked, u = parseInt($('cPaqN').value, 10);
      $('cPaqDet').style.display = on ? 'block' : 'none';
      var porU = on && u >= 2, co = porU ? cp / u : cp, sug = porU ? paqPrecioU(co, x.factores) : sugPaq;
      S.cCosto = co;
      $('cCuadros').innerHTML = cp > 0 ? cuadros([[porU ? 'Costo por unidad' : 'Costo con IVA', dinero(Math.round(co * 1000) / 1000), 'c']].concat(sug > 0 ? [[porU ? 'Precio por unidad' : 'Precio sugerido', dinero(sug), 'v']] : [])) : '';
      $('cPaqTxt').innerHTML = porU ? 'Llegan <b>' + x.cantidad + '</b> paquetes = <b>' + x.cantidad * u + ' unidades</b> al stock. Se cuentan, se reparten y se etiquetan por paquete (una etiqueta por paquete).' : on ? 'Escribe cuántas unidades trae cada paquete.' : '';
      if (sug > 0) { $('cPrecio').value = sug.toFixed(2); if ($('cSugTxt')) $('cSugTxt').textContent = money(sug); }
      else if (porU) $('cPrecio').value = '';
      gan();
    }
    $('cPaq').onchange = cuenta; $('cPaqN').oninput = cuenta; cuenta();
  }
  function paqRepTxt(x) { return S.cap >= 10 && x.paquete > 1 ? '<div class="paqv">Se reparten <b>paquetes</b>: cada uno trae ' + x.paquete + ' unidades (al stock entran las unidades).' +
    (S.cap >= 16 ? ' Si abren un paquete, escriban el reparto en <b>unidades sueltas</b>: tiene que sumar paquetes × ' + x.paquete + '.' : '') + '</div>' : ''; }
  // 28/12: el reparto cuadra si suma lo que llegó (paquetes) o, con paquete, paquetes × unidades
  function repCuadra(x, s, v) { return s === v || (S.cap >= 16 && x.paquete > 1 && v > 0 && s === v * x.paquete); }
  function repTxt(x, s, v) { return S.cap >= 16 && x.paquete > 1 && s === v * x.paquete && s !== v ? s + ' unidades sueltas' : String(s); }
  function paqEnResultado(x) {
    if (S.cap < 10 || x.noProducto || !$('resultado').firstChild) return;
    var d = document.createElement('div'), c = contado(x.linea);
    if (x.paquete > 1) d.innerHTML = '<div class="paqv">Viene en paquete de <b>' + x.paquete + '</b> y se vende suelto: ' + c + ' contados = <b>' + c * x.paquete + ' unidades</b> al stock.' + (x.paqueteFijo ? '' : ' <a href="#" class="paqcambiar">cambiar</a>') + '</div>';
    else if (x.paqSug > 1 && !x.paqueteFijo) d.innerHTML = '<div class="paqv sug">¿Se vende suelto? La descripción dice <b>' + x.paqSug + ' unidades</b>. <a href="#" class="paqcambiar">Sí, viene en paquete</a></div>';
    else return;
    $('resultado').firstChild.appendChild(d);
    var l = d.querySelector('.paqcambiar'); if (l) l.onclick = function (e) { e.preventDefault(); paqEditor(x); };
  }
  function paqEditor(x) {
    $('editor').innerHTML = '<div class="ecaja"><h2>¿Viene en paquete y se vende suelto?</h2><div class="idesc">' + esc(x.descripcion) + '</div>' +
      '<div class="fdet" style="margin-top:8px">¿Cuántas unidades sueltas trae cada uno de la factura? (1 = se vende como viene)</div>' +
      '<div class="libimp"><input type="number" inputmode="numeric" id="pqN" min="1" max="1000" value="' + (x.paquete || x.paqSug || 1) + '"><span>unidades</span></div>' +
      '<div class="fdet">Se sigue contando y repartiendo por paquete; al stock entran las unidades. El sistema lo recuerda para la próxima factura de este proveedor.</div>' +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="pqNo">Cancelar</button><button class="btn verde" id="pqSi">Guardar</button></div></div>';
    $('editor').style.display = 'block';
    $('pqNo').onclick = function () { $('editor').style.display = 'none'; $('editor').innerHTML = ''; };
    $('pqSi').onclick = function () {
      var u = parseInt($('pqN').value, 10), b = this;
      if (!(u >= 1 && u <= 1000)) return aviso('Escribe de 1 a 1000 unidades.', 'mal');
      b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'paquete', id: S.fac.factura.id, linea: x.linea, unidades: u }).then(function (r) {
        $('editor').style.display = 'none'; $('editor').innerHTML = ''; x.paquete = u > 1 ? u : 0; aviso(esc(r.mensaje));
        var vieja = $('resultado').querySelector('.paqv'); if (vieja) vieja.parentNode.parentNode.removeChild(vieja.parentNode);
        paqEnResultado(x);
      }).catch(function (e) { b.disabled = false; b.textContent = 'Guardar'; aviso(esc(e.message), 'mal'); });
    };
  }
  // ---------- crear solo el producto que se está revisando (pedido 15/12) ----------
  function faltaCrear(x) { return S.cap >= 4 && !x.inv && !x.noProducto && !S.fac.factura.terminada; }
  function botonCrear(x) { return faltaCrear(x) ? '<button class="btn naranja" data-crearya="' + x.linea + '">Crear este producto en el inventario</button>' : ''; }
  function enlazarCrear(div) {
    Array.prototype.forEach.call(div.querySelectorAll('[data-crearya]'), function (b) { b.onclick = function (ev) { ev.stopPropagation(); crearAhora(b.getAttribute('data-crearya')); }; });
  }
  function crearAhora(linea) {
    var x = S.fac.items.filter(function (i) { return i.linea === String(linea); })[0], id = S.fac.factura.id;
    $('editor').style.display = 'none'; $('editor').innerHTML = '';
    cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul';
    enProducto(linea);
    mostrar('vNuevos');
    S.nuevoUno = String(linea); S.nuevos = [];
    $('bNuevosTodos').style.display = 'block';
    $('nuevosCab').innerHTML = '<div class="fprov">Crear el producto que estás revisando</div><div class="fdet">' + esc(S.fac.factura.proveedor) + ' · factura N° ' + esc(S.fac.factura.numero) + '</div>';
    $('nuevosLista').innerHTML = '<div class="caja"><div class="icod">' + esc(x.codigo) + '</div><div class="idesc">' + esc(x.descripcion) + '</div><div class="gris" style="margin-top:8px">Buscando si ya existe…</div></div>';
    vaciar().catch(function () {}).then(function () { return api({ accion: 'nuevoUno', id: id, linea: linea }); }).then(function (r) {
      if (S.vista !== 'vNuevos' || S.nuevoUno !== String(linea) || !S.fac || S.fac.factura.id !== id) return;
      if (r.existe) return creadoUno(x, r.existe, 'Ya está en el inventario como ' + r.existe.codigo + '.');
      S.nuevos = [r.item]; pintarNuevos();
    }).catch(function (e) { if (S.nuevoUno === String(linea)) $('nuevosLista').innerHTML = '<div class="caja mal">' + esc(e.message) + '</div>'; });
  }
  // Vuelve a la factura con el producto ya creado, listo para repartir o confirmar
  function creadoUno(x, inv, txt) {
    x.inv = { codigo: inv.codigo, descripcion: inv.descripcion, alterno: inv.alterno || '', precio: inv.precio || 0, oem: inv.oem || '' };
    stkDeInv(x);
    S.nuevoUno = '';
    mostrar('vFactura');
    var rv = S.fac.revisadas[x.linea];
    if (rv) rv.espera = false;
    pintarFactura(); pito(true);
    $('resultado').innerHTML = '<div class="res ok"><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + '<div>' + esc(txt) + '</div>' +
      '<button class="btn verde" id="bSeguirUno">' + (rv ? 'Ver el producto' : 'Repartir y confirmar') + '</button></div>';
    $('bSeguirUno').onclick = function () { editar(x.linea); };
    $('resultado').scrollIntoView({ block: 'center' });
    pulso();
  }

  // ---------- cámaras de la lista y de la auditoría (una sola abierta a la vez) ----------
  function cerrarOtro() {
    if (!S.otro) return;
    var o = S.otro; S.otro = null;
    cerrarLector(o.l); $(o.boton).textContent = o.texto; $(o.boton).className = o.clase;
  }
  // alLeer recibe un código de barras; alFoto (si se da) recibe lo que ve la cámara para leer el código escrito
  function alternarCamara(boton, divId, alLeer, alFoto) {
    if (S.otro && S.otro.boton === boton) return cerrarOtro();
    cerrarOtro(); if (S.lectorLibre) cerrarLibre();
    var b = $(boton), o = { boton: boton, texto: b.textContent, clase: b.className, l: null };
    S.otro = o; b.textContent = 'Abriendo…';
    abrirLector(divId, function (cod) { if (S.otro !== o) return; cerrarOtro(); pito(true); alLeer(cod); }, alFoto && function (datos) { cerrarOtro(); alFoto(datos); })
      .then(function (l) { if (S.otro !== o) return cerrarLector(l); o.l = l; b.textContent = 'Cerrar cámara'; b.className = 'btn gris'; })
      .catch(function (e) { if (S.otro === o) { S.otro = null; b.textContent = o.texto; b.className = o.clase; } aviso(errorCamara(e), 'mal'); });
  }
  // Si entre los códigos de la foto solo uno es de un producto nuestro, se usa ese
  function soloInventario(l, inv) {
    var ps = {};
    Object.keys(inv || {}).forEach(function (k) { ps[inv[k]] = 1; });
    ps = Object.keys(ps);
    return ps.length === 1 ? ps[0] : l.length === 1 ? l[0] : '';
  }

  // ---------- proveedores (los mismos del Gestor) ----------
  function provDe(n) { return S.prov.items.filter(function (p) { return p.nombre === n; })[0]; }
  function provGrupos() { var g = {}; S.prov.items.forEach(function (p) { if (p.grupo) g[p.grupo] = (g[p.grupo] || 0) + 1; }); return Object.keys(g).sort().map(function (k) { return { g: k, n: g[k] }; }); }
  function vistaProveedores() {
    S.prov = { items: [], modo: '', sel: {}, turno: ((S.prov && S.prov.turno) || 0) + 1 };
    $('inProv').value = ''; mostrar('vProveedores'); pintarProv(); traerProv();
  }
  function traerProv() {
    var t = ++S.prov.turno;
    if (!S.prov.items.length) $('provLista').innerHTML = '<div class="gris">Cargando proveedores…</div>';
    return api({ accion: 'provLista' }).then(function (r) { if (t !== S.prov.turno) return; S.prov.items = r.items; pintarProv(); })
      .catch(function (e) { if (t !== S.prov.turno) return; $('provLista').innerHTML = '<div class="mal">' + esc(e.message) + '</div>'; });
  }
  function pintarProv() {
    var m = S.prov.modo === 'grupo', q = norm($('inProv').value), sel = Object.keys(S.prov.sel);
    $('bProvNuevo').style.display = $('bProvGrupo').style.display = m ? 'none' : '';
    $('provAyuda').innerHTML = m ? '<b>Marca los proveedores que son de la misma empresa o grupo</b> y toca Continuar.' : 'Toca un proveedor para ver o cambiar sus datos. Es la misma lista del Gestor.';
    $('provBarra').style.display = m ? 'block' : 'none';
    $('bProvSigue').textContent = 'Continuar (' + sel.length + ' marcados)'; $('bProvSigue').disabled = !sel.length;
    var l = S.prov.items.filter(function (p) { return !q || norm(p.nombre + ' ' + p.grupo + ' ' + p.ruc).indexOf(q) !== -1; });
    if (!S.prov.items.length) return;
    $('provLista').innerHTML = l.length ? l.map(function (p) {
      return '<div class="fac prov' + (S.prov.sel[p.nombre] ? ' marcado' : '') + '" data-p="' + esc(p.nombre) + '">' + (m ? '<input type="checkbox"' + (S.prov.sel[p.nombre] ? ' checked' : '') + ' tabindex="-1">' : '') +
        '<div><div class="fprov">' + esc(p.nombre) + '</div><div class="fdet">' + (p.grupo ? '<span class="chip morado">' + esc(p.grupo) + '</span> ' : '') +
        (p.plazo !== '' ? 'Plazo ' + esc(p.plazo) + ' días' : '<span class="mal">Sin plazo</span>') + (p.tipo ? ' · Tipo ' + esc(p.tipo) : '') + '</div></div></div>';
    }).join('') : '<div class="gris">No hay proveedores con esa búsqueda.</div>';
    Array.prototype.forEach.call(document.querySelectorAll('#provLista .prov'), function (d) {
      d.onclick = function () {
        var n = d.getAttribute('data-p');
        if (!m) return editarProv(provDe(n));
        if (S.prov.sel[n]) delete S.prov.sel[n]; else S.prov.sel[n] = 1;
        pintarProv();
      };
    });
  }
  function modoGrupo(si) { S.prov.modo = si ? 'grupo' : ''; S.prov.sel = {}; $('inProv').value = ''; pintarProv(); }
  function selGrupo(actual) {
    return '<select id="pGrupo"><option value="">Sin grupo</option>' + provGrupos().map(function (x) { return '<option value="' + esc(x.g) + '"' + (x.g === actual ? ' selected' : '') + '>' + esc(x.g) + ' (' + x.n + ')</option>'; }).join('') +
      '<option value="*">Crear un grupo nuevo…</option></select><input id="pGrupoNuevo" type="text" class="nov" maxlength="80" placeholder="Nombre del grupo nuevo" style="display:none">';
  }
  function enlazarGrupo() { $('pGrupo').onchange = function () { $('pGrupoNuevo').style.display = this.value === '*' ? 'block' : 'none'; if (this.value === '*') $('pGrupoNuevo').focus(); }; }
  // null = eligió grupo nuevo y no escribió el nombre
  function grupoElegido() { return $('pGrupo').value === '*' ? $('pGrupoNuevo').value.trim().toUpperCase() || null : $('pGrupo').value; }
  function cerrarEd() { $('editor').style.display = 'none'; $('editor').innerHTML = ''; }
  function editarProv(p) {
    var nuevo = !p; p = p || { nombre: '', grupo: '', plazo: '', tipo: '', nota: '', correo: '', ruc: '' };
    var campo = function (t, id, v, mas) { return '<div class="fdet" style="margin-top:10px">' + t + '</div><input id="' + id + '" class="nov" value="' + esc(v) + '" ' + mas + '>'; };
    $('editor').innerHTML = '<div class="ecaja"><h2>' + (nuevo ? 'Crear proveedor' : esc(p.nombre)) + '</h2>' +
      (nuevo ? campo('Nombre (como sale en sus facturas)', 'pNombre', '', 'type="text" maxlength="120"') : '<div class="fdet">El nombre no se cambia aquí, porque une sus facturas.</div>') +
      campo('Plazo de crédito en días', 'pPlazo', p.plazo, 'type="text" inputmode="numeric" maxlength="3" placeholder="Ej.: 90"') +
      (nuevo ? '' : '<div class="fdet">El plazo nuevo no cambia el vencimiento de las facturas ya registradas.</div>') +
      '<div class="fdet" style="margin-top:10px">Grupo (empresas que se pagan juntas)</div>' + selGrupo(p.grupo) +
      campo('RUC (13 números)', 'pRuc', p.ruc, 'type="text" inputmode="numeric" maxlength="17"') +
      '<div class="fdet" style="margin-top:10px">Tipo</div><select id="pTipo">' + [['', 'Sin tipo'], ['A', 'A: muy bueno, irreemplazable'], ['B', 'B: regular'], ['C', 'C: no tan bueno']].map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === p.tipo ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
      campo('Correo', 'pCorreo', p.correo, 'type="text" inputmode="email" autocapitalize="off" maxlength="300"') + campo('Nota', 'pNota', p.nota, 'type="text" maxlength="500"') +
      '<div id="pMsg"></div><div class="fila2"><button class="btn gris" id="pNo">Cancelar</button><button class="btn verde" id="pSi">' + (nuevo ? 'Crear' : 'Guardar') + '</button></div></div>';
    $('editor').style.display = 'block'; $('editor').scrollTop = 0; enlazarGrupo();
    $('pNo').onclick = cerrarEd;
    $('pSi').onclick = function () { mandarProv(p, nuevo, false); };
  }
  function mandarProv(p, nuevo, seguro) {
    var g = grupoElegido(), b = $('pSi'), txt = b.textContent;
    if (nuevo && !$('pNombre').value.trim()) return aviso('Escribe el nombre del proveedor.', 'mal');
    if (g === null) return aviso('Escribe el nombre del grupo nuevo.', 'mal');
    b.disabled = true; b.textContent = 'Guardando…'; $('pMsg').innerHTML = '';
    api({ accion: 'provGuardar', nuevo: nuevo, seguro: seguro, antes: nuevo ? null : p,
      prov: { nombre: nuevo ? $('pNombre').value : p.nombre, grupo: g, plazo: $('pPlazo').value.trim(), tipo: $('pTipo').value, ruc: $('pRuc').value, correo: $('pCorreo').value, nota: $('pNota').value } }).then(function (r) {
      if (!$('pSi')) return;
      if (r.parecidos) {
        b.disabled = false; b.textContent = txt;
        $('pMsg').innerHTML = '<div class="otroprov">Ya hay parecidos: <b>' + r.parecidos.map(esc).join(', ') + '</b>. Si es uno de ellos, no lo crees otra vez.</div><button class="btn naranja" id="pIgual">Es otro: crearlo igual</button>';
        $('pIgual').onclick = function () { mandarProv(p, nuevo, true); };
        $('pIgual').scrollIntoView && $('pIgual').scrollIntoView({ block: 'center' });
        return;
      }
      cerrarEd(); aviso(esc(r.mensaje)); if (S.vista === 'vProveedores') traerProv();
    }).catch(function (e) { b.disabled = false; b.textContent = txt; aviso(esc(e.message), 'mal'); });
  }
  function panelGrupo() {
    var l = Object.keys(S.prov.sel).map(provDe).filter(Boolean), gs = {}; l.forEach(function (p) { if (p.grupo) gs[p.grupo] = 1; });
    var ya = Object.keys(gs);
    $('editor').innerHTML = '<div class="ecaja"><h2>Grupo de proveedores</h2>' + l.map(function (p) { return '<div class="fdet"><b>' + esc(p.nombre) + '</b>' + (p.grupo ? ' · ahora en ' + esc(p.grupo) : '') + '</div>'; }).join('') +
      '<div class="fdet" style="margin-top:12px">¿En qué grupo quedan?</div>' + selGrupo(ya.length === 1 ? ya[0] : '') +
      '<div class="otroprov" style="margin-top:10px">Los de un mismo grupo comparten códigos al revisar facturas y en el Gestor se pagan juntos.</div>' +
      '<div class="fila2"><button class="btn gris" id="pNo">Cancelar</button><button class="btn verde" id="pSi">Guardar</button></div></div>';
    $('editor').style.display = 'block'; enlazarGrupo();
    if (!ya.length) { $('pGrupo').value = '*'; $('pGrupoNuevo').style.display = 'block'; }
    $('pNo').onclick = cerrarEd;
    $('pSi').onclick = function () {
      var g = grupoElegido(), b = this;
      if (g === null) return aviso('Escribe el nombre del grupo nuevo.', 'mal');
      var mueve = l.filter(function (p) { return p.grupo && p.grupo !== g; });
      if (mueve.length && !confirm((g ? 'Van a pasar a ' + g : 'Van a quedar SIN grupo') + ':\n\n' + mueve.map(function (p) { return p.nombre + ' (estaba en ' + p.grupo + ')'; }).join('\n') + '\n\n¿Seguro?')) return;
      b.disabled = true; b.textContent = 'Guardando…';
      api({ accion: 'provGrupo', grupo: g, lista: l.map(function (p) { return { nombre: p.nombre, antes: p.grupo }; }) }).then(function (r) {
        cerrarEd(); aviso(esc(r.mensaje)); if (S.vista === 'vProveedores') { modoGrupo(false); traerProv(); }
      }).catch(function (e) { b.disabled = false; b.textContent = 'Guardar'; aviso(esc(e.message), 'mal'); });
    };
  }

  // ---------- 17/12: órdenes (cartones) a las sucursales ----------
  var ORD_COLOR = { 'EN PREPARACIÓN': 'naranja', 'EN CAMINO': 'azul', 'RECIBIDA': 'verde' };
  function vistaOrdenes() {
    mostrar('vOrdenes'); S.ordTurno = (S.ordTurno || 0) + 1; var t = S.ordTurno;
    $('ordLista').innerHTML = '<div class="gris">Buscando órdenes…</div>';
    api({ accion: 'ordenes' }).then(function (r) {
      if (t !== S.ordTurno || S.vista !== 'vOrdenes') return;
      $('ordLista').innerHTML = r.ordenes.length ? r.ordenes.map(function (o) {
        return '<div class="caja orden" data-ord="' + esc(o.codigo) + '"><div class="icod">' + esc(o.codigo) + ' <span class="chip ' + (ORD_COLOR[o.estadoTxt] || '') + '">' + esc(o.estadoTxt) + '</span></div>' +
          '<div class="idesc">Para <b>' + esc(o.destinoNombre) + '</b> · ' + o.productos + ' producto(s), ' + o.unidades + ' unidades · ' + o.cartones + ' cartón(es)</div>' +
          '<div class="fdet">' + esc(o.enviada ? 'Enviada ' + o.enviada + ' (' + o.enviadaPor + ')' + (o.pendientes ? ' · faltan revisar ' + o.pendientes : '') : 'Se está armando desde ' + o.creada) + '</div></div>';
      }).join('') : '<div class="caja gris">Todavía no hay órdenes. Se crean solas al repartir una factura a Cusubamba, Maldonado o Bodega.</div>';
      if (r.sinOrden && r.sinOrden.length) $('ordLista').innerHTML += '<div class="caja fdet">Sin orden en preparación todavía: <b>' + r.sinOrden.map(esc).join(', ') + '</b>. Se crea sola en cuanto se reparta algo de una factura para ese destino; ahí aparece aquí para imprimir su etiqueta.</div>';
      Array.prototype.forEach.call(document.querySelectorAll('[data-ord]'), function (d) { d.onclick = function () { verOrden(d.getAttribute('data-ord')); }; });
    }).catch(function (e) { $('ordLista').innerHTML = '<div class="caja mal">' + esc(e.message) + '</div>'; });
  }
  function verOrden(cod) {
    var t = ++S.ordTurno;
    $('ordLista').innerHTML = '<div class="gris">Abriendo ' + esc(cod) + '…</div>';
    api({ accion: 'orden', codigo: cod }).then(function (o) {
      if (t !== S.ordTurno || S.vista !== 'vOrdenes') return;
      var abierta = o.estado === 'ABIERTA';
      $('ordLista').innerHTML = '<div class="caja"><div class="icod">' + esc(o.codigo) + ' <span class="chip ' + (ORD_COLOR[o.estadoTxt] || '') + '">' + esc(o.estadoTxt) + '</span></div>' +
        '<div class="idesc grande">Para ' + esc(o.destinoNombre) + '</div>' +
        '<div class="fdet">' + o.productos + ' producto(s), ' + o.unidades + ' unidades · ' + o.cartones + ' cartón(es)' + (o.facturas.length ? '<br>Facturas: ' + o.facturas.map(esc).join(' · ') : '') + '</div>' +
        (abierta ? '<h2 class="sep">Etiqueta para cada cartón o saco</h2><div class="fdet">Todas llevan el mismo código. Sale en la impresora de <b>' + esc(nombreLocal(localEtq())) + '</b>. Cuando salga la orden, en Matriz escanean la etiqueta en el POS y la marcan enviada.</div>' +
          '<div class="libimp"><input type="number" inputmode="numeric" id="ordN" value="1" min="1" max="20"><button class="btn azul" id="bOrdEtq">Imprimir etiqueta(s)</button></div>' : '') +
        (S.ordDesdeFac && S.fac ? '<button class="btn gris" id="bOrdFac">← Volver a la factura</button>' : '') + '<button class="btn gris" id="bOrdLista">← Todas las órdenes</button></div>' + (revBod(o) ? revBodHtml(o) :
        '<div class="caja"><h2>Productos</h2>' + o.items.map(function (x) {
          return '<div class="item oit"><div class="icod">' + esc(x.codigo) + ' <b>× ' + x.enviado + '</b></div><div class="idesc">' + esc(x.descripcion) + '</div>' +
            '<div class="fdet">' + esc(x.detalle) + (x.estado === 'PENDIENTE' ? '' : ' · llegaron ' + x.llegaron) + '</div>' +
            (abierta && S.cap >= 11 && x.estado === 'PENDIENTE' && x.id ? '<button class="btn quitar" data-quitar="' + esc(x.id) + '">Quitar de la orden (ya se envió aparte)</button>' : '') + '</div>';
        }).join('') + '</div>');
      if (revBod(o)) revBodActivar(o);
      $('bOrdLista').onclick = function () { S.ordDesdeFac = null; vistaOrdenes(); };
      if ($('bOrdFac')) $('bOrdFac').onclick = function () { var v = S.ordDesdeFac; S.ordDesdeFac = null; mostrar(v); traerOrdFac(true); };
      Array.prototype.forEach.call(document.querySelectorAll('[data-quitar]'), function (q) {
        q.onclick = function () {
          if (!q.dataset.seguro) { q.dataset.seguro = '1'; q.textContent = 'Toca otra vez para quitarlo'; return; }
          q.disabled = true; q.textContent = 'Quitando…';
          api({ accion: 'ordQuitar', codigo: o.codigo, id: q.getAttribute('data-quitar') }).then(function (r) { aviso(esc(r.mensaje)); verOrden(o.codigo); })
            .catch(function (e) { q.disabled = false; delete q.dataset.seguro; q.textContent = 'Quitar de la orden (ya se envió aparte)'; aviso(esc(e.message), 'mal'); });
        };
      });
      var b = $('bOrdEtq');
      if (b) b.onclick = function () {
        var n = parseInt($('ordN').value, 10) || 1;
        b.disabled = true;
        api({ accion: 'ordenEtiqueta', codigo: o.codigo, local: localEtq(), n: n }).then(function (r) { aviso(esc(r.mensaje)); verOrden(o.codigo); })
          .catch(function (e) { b.disabled = false; aviso(esc(e.message), 'mal'); });
      };
    }).catch(function (e) { $('ordLista').innerHTML = '<div class="caja mal">' + esc(e.message) + '</div>'; });
  }
  // ---------- 18/12 punto 8: las órdenes (cartones) de esta factura ----------
  function traerOrdFac(forzar) {
    if (!S.fac || S.cap < 9) return pintarOrdFac();
    var id = S.fac.factura.id;
    if (!forzar && S.ordFac && S.ordFac.id === id && Date.now() - S.ordFac.t < 30000) return pintarOrdFac();
    pintarOrdFac();
    api({ accion: 'ordFactura', id: id }).then(function (r) {
      if (!S.fac || S.fac.factura.id !== id) return;
      S.ordFac = { id: id, t: Date.now(), l: r.ordenes || [] }; pintarOrdFac();
    }).catch(function () {});
  }
  function pintarOrdFac() {
    var l = S.fac && S.ordFac && S.ordFac.id === S.fac.factura.id ? S.ordFac.l : [];
    var html = l.length ? '<div class="fdet" style="margin-top:10px"><b>Cartones de esta factura</b> (toca la orden para ver sus productos e imprimir la etiqueta):</div>' + l.map(function (o) {
      return '<button class="btn azul ordbtn" data-of="' + esc(o.codigo) + '"><span class="ordgrande">ORDEN ' + o.numero + '</span>' + esc(o.destinoNombre) + ' · ' + esc(o.estadoTxt) + ' · ' + o.cartones + ' cartón(es)</button>';
    }).join('') : '';
    ['facOrd', 'etqOrd'].forEach(function (k) {
      var e = $(k); if (!e) return;
      e.innerHTML = html;
      Array.prototype.forEach.call(e.querySelectorAll('[data-of]'), function (b) {
        b.onclick = function () {
          cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul';
          S.ordDesdeFac = S.vista; mostrar('vOrdenes'); S.ordTurno = S.ordTurno || 0; verOrden(b.getAttribute('data-of'));
        };
      });
    });
  }
  // ---------- 18/12: Bodega revisa en el celular lo que llega de Matriz ----------
  function pintarBodCamino(l) {
    var caja = $('cajaBodCamino');
    l = S.cap >= 8 ? (l || []) : [];
    caja.style.display = l.length ? 'block' : 'none';
    caja.innerHTML = l.length ? '<h2>Cartones en camino a Bodega</h2><div class="fdet">Cuando lleguen, toca la orden para revisarla.</div>' + l.map(function (o) {
      return '<button class="btn azul bodcam" data-bc="' + esc(o.codigo) + '"><span class="ordgrande">ORDEN ' + o.numero + '</span>' + esc(o.codigo) + ' · ' + o.cartones + ' cartón(es) · salió ' + esc(o.enviada) + '</button>';
    }).join('') : '';
    Array.prototype.forEach.call(caja.querySelectorAll('[data-bc]'), function (b) { b.onclick = function () { mostrar('vOrdenes'); S.ordTurno = S.ordTurno || 0; verOrden(b.getAttribute('data-bc')); }; });
  }
  function revBod(o) { return S.cap >= 8 && o.destino === 'BODEGA' && o.estado !== 'ABIERTA' && o.pendientes > 0; }
  function revBodHtml(o) {
    var pend = o.items.filter(function (x) { return x.estado === 'PENDIENTE'; }), listos = o.items.filter(function (x) { return x.estado !== 'PENDIENTE'; });
    return '<div class="caja"><h2>¿Llegó todo a Bodega?</h2><div class="fdet">Si están apurados y solo dejaron la mercadería, den OK a toda la orden. Si quieren revisar, escaneen cada producto o corrijan cuántas llegaron y toquen Guardar.</div>' +
      '<button class="btn verde" id="bBodTodo">OK: llegó toda la orden (' + pend.length + ' productos)</button></div>' +
      '<div class="caja"><h2>Revisar producto por producto</h2><button class="btn azul" id="bBodCam" style="margin-top:0">Escanear</button><div id="lectorBod"></div>' +
      '<div class="fdet" id="bodCuenta"></div></div>' +
      pend.map(function (x, i) {
        return '<div class="item revb" id="rb' + i + '" data-cod="' + esc(String(x.codigo).toUpperCase()) + '"><div style="flex:1"><div class="icod">' + esc(x.codigo) + ' <b>× ' + x.enviado + '</b></div><div class="idesc">' + esc(x.descripcion) + '</div></div>' +
          '<div class="etqn"><button class="btn gris" data-rbm="' + i + '">−</button><input type="number" inputmode="numeric" class="rbn" id="rbn' + i + '" value="' + x.enviado + '" min="0"><button class="btn gris" data-rbp="' + i + '">+</button></div></div>';
      }).join('') +
      '<div class="caja"><button class="btn azul" id="bBodGuardar">Guardar revisión</button></div>' +
      (listos.length ? '<div class="caja"><h2>Ya revisados</h2>' + listos.map(function (x) { return '<div class="fdet">' + esc(x.codigo) + ': mandaron ' + x.enviado + ', llegaron ' + x.llegaron + (x.por ? ' (' + esc(x.por) + ')' : '') + '</div>'; }).join('') + '</div>' : '');
  }
  function revBodActivar(o) {
    var pend = o.items.filter(function (x) { return x.estado === 'PENDIENTE'; }), vistos = {};
    function cuenta() {
      var n = Object.keys(vistos).length, dif = 0;
      pend.forEach(function (x, i) {
        var v = parseInt($('rbn' + i).value, 10), el = $('rb' + i);
        el.className = 'item revb' + (vistos[i] ? ' ok' : '') + (v !== x.enviado ? ' faltan' : '');
        if (v !== x.enviado) dif++;
      });
      $('bodCuenta').textContent = 'Escaneados ' + n + ' de ' + pend.length + (dif ? ' · ' + dif + ' con cantidad distinta a la enviada' : '');
    }
    pend.forEach(function (x, i) {
      $('rbn' + i).oninput = cuenta;
      document.querySelector('[data-rbm="' + i + '"]').onclick = function () { var e = $('rbn' + i); e.value = Math.max(0, (parseInt(e.value, 10) || 0) - 1); cuenta(); };
      document.querySelector('[data-rbp="' + i + '"]').onclick = function () { var e = $('rbn' + i); e.value = (parseInt(e.value, 10) || 0) + 1; cuenta(); };
    });
    function leido(cod) {
      var k = String(cod || '').trim().toUpperCase(), i = -1;
      pend.forEach(function (x, j) { if (i < 0 && String(x.codigo).toUpperCase() === k && !vistos[j]) i = j; });
      if (i < 0) pend.forEach(function (x, j) { if (i < 0 && String(x.codigo).toUpperCase() === k) i = j; });
      if (i < 0) { pito(false); aviso(esc(cod) + ' no está en esta orden.', 'mal'); return; }
      vistos[i] = true; cuenta(); $('rb' + i).scrollIntoView({ block: 'center' });
      // sigue escaneando mientras falten productos (sin tener que tocar Escanear otra vez)
      if (Object.keys(vistos).length < pend.length) setTimeout(function () { if ($('bBodCam') && !S.otro && S.vista === 'vOrdenes') camBod(); }, 900);
    }
    function camBod() { alternarCamara('bBodCam', 'lectorBod', leido); }
    $('bBodCam').onclick = camBod;
    function enviar(datos, b) {
      b.disabled = true; cerrarOtro();
      datos.accion = 'bodegaConfirmar'; datos.codigo = o.codigo;
      api(datos).then(function (r) { aviso(esc(r.mensaje)); verOrden(o.codigo); })
        .catch(function (e) { b.disabled = false; aviso(esc(e.message), 'mal'); });
    }
    var bt = $('bBodTodo');
    bt.onclick = function () {
      if (!bt.dataset.seguro) { bt.dataset.seguro = '1'; bt.textContent = 'Toca otra vez para confirmar: llegó todo'; return; }
      enviar({ todo: true }, bt);
    };
    $('bBodGuardar').onclick = function () {
      var items = [], mal = '';
      pend.forEach(function (x, i) { var v = $('rbn' + i).value; if (v === '' || !(parseInt(v, 10) >= 0)) mal = x.codigo; items.push({ id: x.id, llegaron: parseInt(v, 10) }); });
      if (mal) return aviso(esc(mal) + ': escribe cuántas llegaron.', 'mal');
      enviar({ items: items }, $('bBodGuardar'));
    };
    cuenta();
  }
  // ---------- ¿en qué factura viene este producto? (cartones sin factura) ----------
  function buscarEnFacturas(q) {
    var div = $('resProdFac'), txt = Array.isArray(q) ? q.join(' · ') : String(q || '').trim();
    if (!txt) return aviso('Escribe el código o la descripción del producto.', 'mal');
    var turno = S.turnoFac = (S.turnoFac || 0) + 1;
    div.innerHTML = '<div class="gris">Buscando "' + esc(txt) + '" en las facturas…</div>';
    api({ accion: 'facturasCon', q: q }).then(function (r) {
      if (turno !== S.turnoFac || S.vista !== 'vLista') return;
      var l = r.facturas, pend = l.filter(function (f) { return !f.terminada; });
      if (r.exacto && l.length === 1 && pend.length === 1) { div.innerHTML = ''; pito(true); return abrirCon(l[0]); }
      pito(!!l.length);
      div.innerHTML = l.length ? '<div class="fdet" style="margin-top:10px"><b>' + (r.exacto ? (l.length > 1 ? 'Viene en ' + l.length + ' facturas. Toca la que es:' : 'Viene en esta factura:') : (/\d/.test(txt) ? 'Ese código exacto no está. Esto es lo más parecido:' : 'Estas facturas traen algo así. Toca la que es:')) + '</b></div>' +
        l.map(function (f, i) {
          return '<div class="cand" data-fp="' + i + '"><div class="icod">' + esc(f.proveedor) + '</div><div class="fdet">N° ' + esc(f.numero) + ' · ' + esc(f.fecha) + (f.total > 0 ? ' · ' + dinero(f.total) : '') + (f.terminada ? ' · <b>ya terminada</b>' : '') + '</div>' +
            f.hallados.map(function (h) { return '<div class="hall"><b>' + esc(h.codigo) + '</b> · ' + esc(h.descripcion) + ' · ' + h.cantidad + ' u.</div>'; }).join('') + '</div>';
        }).join('') : '<div class="res malo">"' + esc(txt) + '" no está en las facturas de los últimos 4 meses. Prueba con otro producto del cartón o con la descripción.</div>';
      Array.prototype.forEach.call(div.querySelectorAll('[data-fp]'), function (c) { c.onclick = function () { abrirCon(l[+c.getAttribute('data-fp')]); }; });
    }).catch(function (e) { if (turno === S.turnoFac) div.innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
  }
  function abrirCon(f) {
    $('resProdFac').innerHTML = '';
    return abrirFactura(f.id).then(function () {
      S.filtro = 'todos'; S.q = f.hallados.length === 1 ? f.hallados[0].codigo : ''; $('buscarItem').value = S.q; pintarItems();
      $('resultado').innerHTML = '<div class="res ok">En esta factura viene:' + f.hallados.map(function (h) { return '<div><b>' + esc(h.codigo) + '</b> · ' + esc(h.descripcion) + ' · ' + h.cantidad + ' u.</div>'; }).join('') + '<div class="fdet">Todavía no se contó nada.</div></div>';
      if (S.fac.factura.terminada) aviso('Esta factura ya se terminó de revisar.', 'mal');
    }).catch(function () {});
  }

  // ---------- auditoría de inventario (pedido 15/12) ----------
  var AUD_LOCALES = [['TABIAZO', 'Matriz Tabiazo'], ['CUSUBAMBA', 'Cusubamba'], ['MALDONADO', 'Maldonado'], ['BODEGA', 'Bodega']];
  function audNombre(k) { return AUD_LOCALES.filter(function (x) { return x[0] === k; }).map(function (x) { return x[1]; })[0] || ''; }
  function audLocal() { var l = LS.getItem('bod_aud_local') || ''; return audNombre(l) ? l : ''; }
  function nuevaOp() { return (Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8)); }
  function hace(m) { return m < 1 ? 'hace un momento' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.floor(m / 60) + ' h' : m < 2880 ? 'ayer' : 'hace ' + Math.floor(m / 1440) + ' días'; }
  function vistaAuditoria() {
    cerrarLector(S.lector); S.lector = null; soltarFactura(); S.fac = null;
    S.cap = Math.max(S.cap, 4);   // se puede llegar aquí directo por el enlace
    S.aud = { turno: (S.aud && S.aud.turno) || 0, cam: false, hechos: (S.aud && S.aud.hechos) || [] };
    mostrar('vAuditoria');
    if (history.replaceState) history.replaceState(null, '', location.pathname + '?v=auditoria');
    $('audRes').innerHTML = ''; $('inAud').value = ''; $('audHoy').innerHTML = '';
    pintarAudLocal(); pintarAudUltimos(); enviarAud(); traerCatalogo(); traerFotoAud(true);
  }
  // Lista de productos en el celular (se renueva cada 20 min): al escanear, el nombre sale al instante y la persona
  // empieza a contar mientras llega el stock. Si no se pudo traer, todo funciona igual, solo que más lento.
  function traerCatalogo() {
    if (S.trayendoCat || (S.cat && Date.now() - S.tCat < 1200000)) return;
    S.trayendoCat = true;
    api({ accion: 'catalogo' }).then(function (r) {
      var m = {};
      r.items.forEach(function (p) {
        p.forEach(function (c, i) { var n = i === 1 ? '' : norm(c); if (n) m[n] = m[n] && m[n] !== p ? 'varios' : p; });
      });
      S.cat = m; S.tCat = Date.now(); S.trayendoCat = false;
    }).catch(function () { S.trayendoCat = false; });
  }
  function pintarAudLocal() {
    var l = audLocal();
    $('audLocal').innerHTML = AUD_LOCALES.map(function (x) { return '<span data-al="' + x[0] + '"' + (x[0] === l ? ' class="on"' : '') + '>' + x[1] + '</span>'; }).join('');
    $('audCaja').style.display = l ? 'block' : 'none';
    Array.prototype.forEach.call(document.querySelectorAll('[data-al]'), function (b) {
      b.onclick = function () {
        if (b.getAttribute('data-al') !== audLocal()) { S.aud.turno++; $('audRes').innerHTML = ''; $('audHoy').innerHTML = ''; S.aud.hechos = []; pintarAudUltimos(); }   // el stock en pantalla era de otro local
        LS.setItem('bod_aud_local', b.getAttribute('data-al')); pintarAudLocal(); traerFotoAud();
      };
    });
  }
  function audPintarHoy(h) { if (h) $('audHoy').innerHTML = 'Hoy contaste aquí <b>' + h.productos + '</b> producto(s); <b>' + h.ajustados + '</b> no cuadraban.'; }
  // Guardar tarda (el sistema mueve el stock y lo comprueba): se anota en el celular, se sigue con el siguiente y se
  // manda por detrás, de uno en uno. Lo pendiente sobrevive a cerrar la página; cada guardado lleva su número único.
  function colaAud() { try { return JSON.parse(LS.getItem('bod_aud_cola') || '[]'); } catch (e) { return []; } }
  function ponerColaAud(l) { LS.setItem('bod_aud_cola', JSON.stringify(l)); }
  function enColaAud(loc, cod) { return colaAud().filter(function (x) { return x.local === loc && norm(x.codigo) === norm(cod) && !x.mal; }).length > 0; }
  function enviarAud() {
    var x = colaAud().filter(function (y) { return !y.mal; })[0];
    if (!x || S.enviandoAud || !S.token) return;
    S.enviandoAud = true;
    var quitar = function () { ponerColaAud(colaAud().filter(function (y) { return y.op !== x.op; })); };
    var marcar = function (txt) { ponerColaAud(colaAud().map(function (y) { if (y.op === x.op) y.mal = txt; return y; })); pito(false); aviso(esc(x.codigo) + ': ' + esc(txt), 'mal'); };
    api({ accion: 'audGuardar', op: x.op, local: x.local, codigo: x.codigo, modo: x.modo, cantidad: x.cantidad, visto: x.visto, ultimo: x.ultimo }).then(function (r) {
      S.enviandoAud = false; S.audSinRed = false;
      if (r.cambio) { fotoAnotar(x.local, x.codigo, r.sistema); marcar('No se guardó. ' + r.mensaje); }
      else {
        quitar();
        if (!r.repetido) fotoAnotar(x.local, x.codigo, r.stock, { id: x.op, ms: Date.now(), fecha: '', por: S.nombre || '', quedo: r.stock });
        if (S.aud && x.local === audLocal()) {
          audPintarHoy(r.hoy);
          S.aud.hechos = [{ codigo: x.codigo, descripcion: x.descripcion, stock: r.stock, dif: r.diferencia, ojo: r.ojo }].concat(S.aud.hechos.filter(function (h) { return h.codigo !== x.codigo; })).slice(0, 30);
        }
        if (r.ojo) { pito(false); aviso(esc(x.codigo) + ': ' + esc(r.ojo), 'mal'); }
      }
      if (S.vista === 'vAuditoria') { pintarAudUltimos(); if (S.aud.espera === x.codigo) { S.aud.espera = ''; buscarAud(x.codigo); } }
      enviarAud();
    }).catch(function (e) {
      S.enviandoAud = false;
      if (e.respondio) marcar('No se guardó. ' + e.message); else S.audSinRed = true;   // sin conexión: se reintenta solo
      if (S.vista === 'vAuditoria') pintarAudUltimos();
      if (e.respondio) enviarAud();
    });
  }
  function pintarAudUltimos() {
    var l = S.aud.hechos, c = colaAud(), esp = c.filter(function (x) { return !x.mal; }), mal = c.filter(function (x) { return x.mal; });
    $('audUlt').innerHTML = (mal.length ? '<div class="caja"><h2 class="mal">No se guardaron: cuéntalos otra vez</h2>' + mal.map(function (x) {
      return '<div class="res malo"><b>' + esc(x.codigo) + '</b> · ' + esc(x.descripcion) + '<div>' + esc(audNombre(x.local)) + ' · escribiste ' + x.cantidad + '. ' + esc(x.mal) + '</div><button class="btn azul" data-am="' + esc(x.op) + '">Contar otra vez</button></div>';
    }).join('') + '</div>' : '') +
    (esp.length ? '<div class="caja"><h2>Guardando (' + esp.length + ')</h2><div class="fdet">' + (S.audSinRed ? '<b class="mal">Sin conexión.</b> Se guardan solos cuando vuelva la señal.' : 'Puedes seguir escaneando. No cierres esta página hasta que termine.') + '</div>' + esp.map(function (x) {
      return '<div class="ultaud"><span><b>' + esc(x.codigo) + '</b> · ' + esc(x.descripcion) + '</span><b>' + (x.modo === 'SUMAR' ? '+' : '') + x.cantidad + '</b></div>';
    }).join('') + '</div>' : '') +
    (l.length ? '<div class="caja"><h2>Lo último que se guardó</h2>' + l.slice(0, 10).map(function (x, i) {
      return '<div class="ultaud" data-au="' + i + '"><span><b>' + esc(x.codigo) + '</b> · ' + esc(x.descripcion) + (x.ojo ? '<div class="mal">' + esc(x.ojo) + '</div>' : '') + '</span><b>' + x.stock + (x.dif ? ' (' + (x.dif > 0 ? '+' : '') + x.dif + ')' : '') + '</b></div>';
    }).join('') + '</div>' : '');
    Array.prototype.forEach.call(document.querySelectorAll('[data-au]'), function (d) { d.onclick = function () { buscarAud(l[+d.getAttribute('data-au')].codigo); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-am]'), function (b) {
      b.onclick = function () {
        var x = colaAud().filter(function (y) { return y.op === b.getAttribute('data-am'); })[0];
        if (!x) return;
        ponerColaAud(colaAud().filter(function (y) { return y.op !== x.op; }));
        if (x.local !== audLocal()) { LS.setItem('bod_aud_local', x.local); S.aud.hechos = []; $('audHoy').innerHTML = ''; pintarAudLocal(); }
        pintarAudUltimos(); buscarAud(x.codigo);
      };
    });
  }
  function camaraAud() {
    S.aud.cam = !(S.otro && S.otro.boton === 'bAudCam');
    alternarCamara('bAudCam', 'lectorAud', buscarAud, function (datos) { leerCuadro(datos, $('audRes'), buscarAud, soloInventario, true); });
  }
  // 17/12: el stock del local llega de una vez (se renueva cada 3 min y al cambiar de local); al escanear se muestra
  // al instante y el servidor lo confirma detrás. Si el servidor dice otra cosa, se corrige en pantalla.
  function claveAud(x) { return String(x == null ? '' : x).trim().toUpperCase(); }
  function traerFotoAud(forzar) {
    var loc = audLocal(), f = S.audFoto;
    if (!loc || loc === 'BODEGA' || S.trayendoFoto) return;
    if (!forzar && f && f.local === loc && Date.now() - f.t < 180000) return;
    S.trayendoFoto = true;
    api({ accion: 'audFoto', local: loc }).then(function (r) {
      S.trayendoFoto = false;
      if (!r.stock || r.local !== audLocal()) return;
      var ahora = Date.now(), ul = {};
      Object.keys(r.ultimos || {}).forEach(function (k) { var u = r.ultimos[k]; u.ms = ahora - u.hace * 60000; ul[k] = u; });
      S.audFoto = { local: r.local, t: ahora, stock: r.stock, ultimos: ul, camino: r.camino || {} };
      if (r.hoy && S.vista === 'vAuditoria') audPintarHoy(r.hoy);
    }).catch(function () { S.trayendoFoto = false; });
  }
  function fotoAud(loc, ya) {
    var f = S.audFoto, k = claveAud(ya[0]);
    if (!f || f.local !== loc || Date.now() - f.t > 600000 || typeof f.stock[k] !== 'number') return null;
    var u = f.ultimos[k];
    return { codigo: ya[0], descripcion: ya[1], alterno: ya[2] || '', sistema: f.stock[k], enCamino: f.camino[k] || 0,
      ultimo: u ? { id: u.id, hace: Math.max(0, Math.round((Date.now() - u.ms) / 60000)), fecha: u.fecha, por: u.por, quedo: u.quedo } : null };
  }
  function fotoAnotar(loc, codigo, stock, u) {
    var f = S.audFoto, k = claveAud(codigo);
    if (!f || f.local !== loc) return;
    if (typeof stock === 'number') f.stock[k] = stock;
    if (u) f.ultimos[k] = u;
  }
  function buscarAud(q) {
    q = String(q || '').trim();
    var loc = audLocal(), a = S.aud, div = $('audRes');
    if (!loc) return aviso('Elige primero qué local estás contando.', 'mal');
    if (!q) return;
    cerrarOtro();
    $('inAud').value = q;
    var turno = ++a.turno;
    a.espera = '';
    var ya = S.cat && S.cat[norm(q)];
    traerCatalogo();
    traerFotoAud();
    var pf = ya && ya !== 'varios' && !enColaAud(loc, ya[0]) ? fotoAud(loc, ya) : null;
    if (pf) tarjetaAud(pf, '');
    else if (ya && ya !== 'varios') pito(true);
    if (!pf) div.innerHTML = ya && ya !== 'varios' ? '<div class="caja"><div class="icod">' + esc(ya[0]) + '</div><div class="idesc grande">' + esc(ya[1]) + '</div><div class="yacont"><b>Ve contándolas.</b> Estoy buscando cuántas dice el sistema…</div></div>' :
      '<div class="caja gris">Buscando ' + esc(q) + '…</div>';
    api({ accion: 'audBuscar', local: loc, q: q }).then(function (r) {
      if (turno !== a.turno || S.vista !== 'vAuditoria') return;
      audPintarHoy(r.hoy);
      if (pf && r.items.length === 1 && claveAud(r.items[0].codigo) === claveAud(pf.codigo)) {
        var x = r.items[0], ux = x.ultimo, k = claveAud(x.codigo);
        if (typeof x.sistema === 'number') fotoAnotar(loc, x.codigo, x.sistema, ux ? { id: ux.id, ms: Date.now() - ux.hace * 60000, fecha: ux.fecha, por: ux.por, quedo: ux.quedo } : null);
        if (ux === null && S.audFoto && S.audFoto.local === loc) delete S.audFoto.ultimos[k];
        if (S.audFoto && S.audFoto.local === loc) S.audFoto.camino[k] = x.enCamino || 0;
        if (x.sistema === pf.sistema && (x.enCamino || 0) === pf.enCamino && (ux ? ux.id : '') === (pf.ultimo ? pf.ultimo.id : '')) return;   // estaba bien
        var escrito = $('aNum') ? $('aNum').value : '';
        tarjetaAud(x, '', true);
        $('audRes').firstChild.insertAdjacentHTML('afterbegin', '<div class="res faltan">Se actualizó: ' + (x.sistema !== pf.sistema ? 'el sistema ahora dice ' + (x.sistema === null ? '(no se pudo leer)' : x.sistema) + ' (antes ' + pf.sistema + ').' : 'hubo un conteo o un envío recién.') + '</div>');
        if (escrito && $('aNum')) { $('aNum').value = escrito; $('aNum').oninput(); }
        return;
      }
      if (r.items.length === 1) return tarjetaAud(r.items[0], '', !!(ya && ya !== 'varios'));
      pito(false);
      div.innerHTML = '<div class="caja">' + (r.items.length ? '<h2>Toca el que es</h2>' + r.items.map(function (p, i) {
        return '<div class="cand" data-ai="' + i + '"><div class="icod">' + esc(p.codigo) + (p.alterno ? ' <span class="gris">(' + esc(p.alterno) + ')</span>' : '') + '</div><div class="idesc">' + esc(p.descripcion) + '</div></div>';
      }).join('') : '<div class="res malo"><div class="rgrande">' + esc(q) + '</div>No está en el inventario. Búscalo por la descripción, o créalo.</div>') +
        '<button class="btn ' + (r.items.length ? 'gris' : 'naranja') + '" id="bAudCrear">' + (r.items.length ? 'No es ninguno: crear producto nuevo' : 'Crear producto nuevo') + '</button></div>';
      Array.prototype.forEach.call(div.querySelectorAll('[data-ai]'), function (c) { c.onclick = function () { tarjetaAud(r.items[+c.getAttribute('data-ai')]); }; });
      $('bAudCrear').onclick = function () { crearLibre(q, { local: loc === 'BODEGA' ? 'TABIAZO' : loc, listo: function (inv) { buscarAud(inv.codigo); }, nota: 'Después de crearlo anotas cuántas hay.' }); };
    }).catch(function (e) { if (turno === a.turno) div.innerHTML = '<div class="caja mal">' + esc(e.message) + '</div>'; });
  }
  function tarjetaAud(p, modo, sonado) {
    if (enColaAud(audLocal(), p.codigo)) {
      S.aud.espera = p.codigo;
      $('audRes').innerHTML = '<div class="caja yacont"><b>' + esc(p.codigo) + '</b>: todavía se está guardando lo que contaste. En un momento se abre solo.</div>';
      return enviarAud();
    }
    var loc = audLocal(), a = S.aud, div = $('audRes'), u = p.ultimo, sis = p.sistema, op = nuevaOp(), avisado = -1;
    if (modo) a.turno++;
    modo = modo || (u ? '' : 'TOTAL');
    if (!modo) pito(false); else if (!sonado) pito(true);
    div.innerHTML = '<div class="caja"><div class="icod">' + esc(p.codigo) + (p.alterno ? ' <span class="gris">(' + esc(p.alterno) + ')</span>' : '') + '</div><div class="idesc grande">' + esc(p.descripcion) + '</div>' +
      (sis === null ? '<div class="res malo">No se pudo leer cuántas dice el sistema. Intenta otra vez.</div>' : '<div class="asis">Según el sistema, en ' + esc(audNombre(loc)) + ' hay<b>' + sis + '</b></div>') +
      (p.enCamino ? '<div class="yacont">' + p.enCamino + ' de esas unidades vienen en un envío que todavía no se confirma en Llegadas. Si aún no están aquí, confirma primero esa llegada.</div>' : '') +
      (u ? '<div class="yacont"><b>Ya se contó ' + hace(u.hace) + '</b> (' + esc(u.por) + '): quedó en ' + u.quedo + '.' + (modo ? '' : '<br>¿Estas están en otro puesto?') + '</div>' : '') +
      (modo || sis === null ? '' : '<button class="btn azul" id="aSumar">Sí, están en otro puesto: sumarlas</button><button class="btn gris" id="aTodo">Volver a contar todo el producto</button><button class="btn gris" id="aNada">Ya está bien: seguir con otro</button>') +
      (modo && sis !== null ? (modo === 'SUMAR' ? '<h2 class="sep">¿Cuántas hay en este otro puesto?</h2><div class="fdet">Se suman a las ' + sis + ' que tiene el sistema.</div>' :
        (sis >= 0 ? '<button class="btn verde" id="aOk">Está bien, hay ' + sis + '</button>' : '') + '<h2 class="sep">' + (sis >= 0 ? 'Si no cuadra, escribe' : 'Escribe') + ' cuántas hay de verdad</h2>') +
        '<div class="pasos"><button class="btn gris grande" id="aMenos">−</button><input id="aNum" type="number" inputmode="numeric" min="0" placeholder="?"><button class="btn azul grande" id="aMas">+</button></div>' +
        '<div id="aMsg"></div><button class="btn azul" id="aGuardar" disabled>Guardar</button>' : '') +
      '<h2 class="sep">¿No tiene etiqueta?</h2><div class="fdet">Sale en la impresora de <b>' + esc(nombreLocal(audImprime(loc))) + '</b>.</div><div class="libimp"><input type="number" inputmode="numeric" id="aEtq" value="1" min="1" max="500"><button class="btn gris" id="aImp">Imprimir etiqueta</button></div></div>';
    var num = $('aNum'), val = function () { return /^\d+$/.test(num.value.trim()) ? Number(num.value.trim()) : -1; };
    var ver = function () {
      var n = val(), b = $('aGuardar');
      $('aMsg').innerHTML = n > 9999 ? '<div class="res malo">Eso parece un código, no una cantidad.</div>' : ''; avisado = -1; b.className = 'btn azul';
      b.disabled = n > 9999 || n < (modo === 'SUMAR' ? 1 : 0);
      b.textContent = n < 0 ? 'Guardar' : modo === 'SUMAR' ? 'Sumar ' + n + ' (quedan ' + (sis + n) + ')' : n === sis ? 'Guardar: está bien, hay ' + n : 'Guardar: hay ' + n + ' (' + (n > sis ? 'sobran ' + (n - sis) : 'faltan ' + (sis - n)) + ')';
    };
    var guardar = function (n) {
      // Una diferencia grande se pregunta otra vez: un número mal escrito cambia el inventario de verdad
      if (avisado !== n && (modo === 'SUMAR' ? n >= 50 : n !== sis && (Math.abs(n - sis) >= 10 || (n === 0 && sis > 2)))) {
        avisado = n;
        $('aMsg').innerHTML = '<div class="res faltan">' + (modo === 'SUMAR' ? 'Vas a sumar ' + n : 'El sistema dice ' + sis + ' y escribiste ' + n) + '. ¿Seguro? Cuenta otra vez si tienes duda.</div>';
        $('aGuardar').textContent = modo === 'SUMAR' ? 'Sí, sumar ' + n : 'Sí, hay ' + n + ': guardar'; $('aGuardar').className = 'btn naranja';
        return;
      }
      a.turno++;
      ponerColaAud(colaAud().concat([{ op: op, local: loc, codigo: p.codigo, descripcion: p.descripcion, modo: modo, cantidad: n, visto: sis, ultimo: u ? u.id : '' }]));
      pito(true); $('inAud').value = '';
      var queda = modo === 'SUMAR' ? sis + n : n;
      div.innerHTML = '<div class="caja res ' + (queda === sis ? 'ok' : 'faltan') + '"><b>' + esc(p.codigo) + ': ' + (queda === sis ? 'correcto, hay ' + n : modo === 'SUMAR' ? 'se suman ' + n : 'había ' + sis + ' en el sistema y pones ' + n) + '</b><div class="fdet">Escanea el siguiente.</div></div>';
      pintarAudUltimos(); enviarAud();
      if (a.cam) { a.cam = false; camaraAud(); }
      window.scrollTo(0, 0);
    };
    if (num) {
      $('aMenos').onclick = function () { num.value = Math.max(0, Math.max(val(), 0) - 1); ver(); };
      $('aMas').onclick = function () { num.value = Math.max(val(), 0) + 1; ver(); };
      num.oninput = ver;
      $('aGuardar').onclick = function () { if (val() >= 0) guardar(val()); };
      if ($('aOk')) $('aOk').onclick = function () { guardar(sis); };
    }
    if ($('aSumar')) {
      $('aSumar').onclick = function () { tarjetaAud(p, 'SUMAR'); };
      $('aTodo').onclick = function () { tarjetaAud(p, 'TOTAL'); };
      $('aNada').onclick = function () { a.turno++; div.innerHTML = ''; $('inAud').value = ''; if (a.cam) { a.cam = false; camaraAud(); } };
    }
    $('aImp').onclick = function () {
      var b = this, n = Math.max(1, Math.min(500, parseInt($('aEtq').value, 10) || 1)), l = audImprime(loc);
      b.disabled = true; b.textContent = 'Enviando…';
      api({ accion: 'imprimir', id: 'LIBRE', local: l, items: [{ codigo: p.codigo, n: n, cod: codEtqGuardado(p.codigo) }] })
        .then(function () { pito(true); aviso(n + ' etiqueta(s) de ' + esc(p.codigo) + ' enviadas a ' + nombreLocal(l) + '.'); })
        .catch(function (e) { aviso(esc(e.message), 'mal'); })
        .then(function () { b.disabled = false; b.textContent = 'Imprimir etiqueta'; });
    };
    div.scrollIntoView({ block: 'start' });
  }
  // Bodega no tiene impresora de etiquetas: salen donde se eligió la última vez (Matriz por defecto)
  function audImprime(loc) { return loc === 'BODEGA' ? localEtq() : loc; }

  // ---------- terminar factura (la cierra) ----------
  // Lo que nadie revisó quedaría como NO LLEGÓ y se pediría crédito al proveedor: se muestra la lista y hay que aceptarla.
  function terminarFactura() {
    if (!S.fac || S.fac.factura.terminada) return;
    var f = S.fac.factura, pc = porConfirmar();
    if (pc.length) { aviso('Primero confirma los ' + pc.length + ' producto(s) contados.', 'mal'); return panelConfirmar(); }
    var faltan = S.fac.items.filter(function (x) { return !S.fac.revisadas[x.linea]; }), ex = (S.fac.extras || []).filter(function (x) { return x.contado > 0; });
    $('editor').innerHTML = '<div class="ecaja"><h2>Terminar la factura ' + esc(f.numero) + '</h2><div class="fdet">' + esc(f.proveedor) + ' · se cierra y ya no se puede seguir contando.</div>' +
      (S.presencia.length ? '<div class="presgrande">' + quienes(S.presencia) + ' todavía está en esta factura.</div>' : '') +
      (ex.length ? '<div class="res faltan">Hay ' + ex.length + ' código(s) escaneados que no están en la factura. Anótalos como novedad en la computadora antes de terminar.</div>' : '') +
      (faltan.length ? '<div class="res malo"><b>' + faltan.length + ' de ' + S.fac.items.length + ' producto(s) NO se han revisado.</b> Si terminas ahora quedan como "No llegó" y se pide crédito al proveedor:</div><div class="lfaltan">' +
        faltan.map(function (x) { return '<div><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + ' · ' + x.cantidad + ' u.</div>'; }).join('') + '</div>' +
        '<label class="cfila"><input type="checkbox" id="tSi"><span><b>Sí, estos ' + faltan.length + ' productos no llegaron</b></span></label>' : '<div class="res ok">Todos los productos están revisados.</div>') +
      (pePend().length ? '<div class="res faltan"><b>' + pePend().length + ' producto(s) por encontrar:</b>' + pePend().map(function (x) { return '<div>' + esc(codigoMostrar(x)) + ' · ' + S.fac.revisadas[x.linea].pe + '</div>'; }).join('') + 'Se puede terminar igual: siguen abiertos (no se piden al proveedor) hasta que marques La encontré o No apareció.</div>' : '') +
      '<div id="tMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="tNo">Seguir revisando</button><button class="btn ' + (faltan.length ? 'rojo' : 'verde') + '" id="tOk"' + (faltan.length ? ' disabled' : '') + '>Terminar</button></div></div>';
    $('editor').style.display = 'block';
    if (faltan.length) $('tSi').onchange = function () { $('tOk').disabled = !$('tSi').checked; };
    $('tNo').onclick = cerrarEditor;
    $('tOk').onclick = function () {
      var b = this; b.disabled = true; $('tNo').disabled = true; b.textContent = 'Terminando…';
      vaciar().then(function () { return api({ accion: 'terminar', id: f.id, faltan: faltan.length }); }).then(function (r) {
        pito(true);
        f.terminada = true;
        if (r.pedirMas) S.fac.pedirMas = r.pedirMas;
        var loc = DESTINOS.filter(function (d) { return (r.porLocal || {})[d] > 0; }).map(function (d) { return d + ' ' + Number(r.porLocal[d]); }).join(' · ');
        S.finMsg = { id: f.id, html: '<div class="res ok">' + esc(r.mensaje) + (r.unidades ? '<br>' + Number(r.unidades) + ' unidades al stock' + (loc ? ': ' + loc : '') : '') +
          (r.enEspera ? '<br>' + Number(r.enEspera) + ' producto(s) en espera: no están en el inventario.' : '') + (r.conCredito ? '<br>Los faltantes quedaron como crédito en el Gestor.' : '') + '</div>' };
        cerrarEditor();
        window.scrollTo(0, 0);
      }).catch(function (e) {
        if ($('tMsg')) { $('tMsg').innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; $('tNo').disabled = false; b.textContent = 'Terminar'; pulso(); }
      });
    };
  }

  // ---------- imprimir etiquetas (12/12) ----------
  // El celular no imprime directo: manda el pedido a la computadora del local elegido, que lo imprime en su impresora.
  // Cantidad por defecto: lo contado (si ya se contó) o lo de la factura.
  var LOCALES = [['TABIAZO', 'Matriz Tabiazo'], ['CUSUBAMBA', 'Cusubamba'], ['MALDONADO', 'Maldonado']];
  function etqHechas() { try { return JSON.parse(LS.getItem('bod_etq_' + S.fac.factura.id)) || {}; } catch (e) { return {}; } }
  function vistaEtiquetas(filtro, lineas) {
    if (typeof filtro !== 'string') filtro = null;
    if (!filtro) S.etqLineas = S.ultima ? [S.ultima] : [];
    if (lineas) S.etqLineas = lineas;
    cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul';
    var cant = function (x) { var r = S.fac.revisadas[x.linea]; return r ? r.llego - (r.devuelta || 0) : contado(x.linea); };
    var hayEste = S.fac.items.some(function (x) { return x.inv && !x.noProducto && S.etqLineas.indexOf(x.linea) !== -1; });
    var hayRev = S.fac.items.some(function (x) { return x.inv && cant(x) > 0; });
    S.etqFiltro = filtro || (hayEste ? 'este' : hayRev ? 'revisados' : 'todos');
    var por = {}, orden = [], sin = 0, hechas = etqHechas();
    S.fac.items.forEach(function (x) {
      if (x.noProducto) return;
      if (S.etqFiltro === 'este' && S.etqLineas.indexOf(x.linea) === -1) return;
      if (!x.inv) { sin++; return; }
      var c = cant(x), k = x.inv.codigo;
      if (S.etqFiltro === 'revisados' && c <= 0) return;
      if (!por[k]) { por[k] = { codigo: k, alterno: x.inv.alterno || '', descripcion: x.inv.descripcion, n: 0, hecha: hechas[k] || 0, marcada: false }; orden.push(k); }
      por[k].n += c > 0 ? c : x.cantidad;
      // Nunca sale marcado algo que nadie ha contado, ni lo que ya se mandó a imprimir (salvo que se pida ese producto)
      if (S.etqFiltro === 'este' || (c > 0 && !por[k].hecha)) por[k].marcada = true;
    });
    S.etq = { items: orden.map(function (k) { return por[k]; }), sin: sin, local: LS.getItem('bod_local') || 'TABIAZO' };
    mostrar('vEtiquetas'); traerOrdFac(true);
    $('etqRes').innerHTML = '';
    var bot = function (id, f, t) { return '<button class="btn ' + (S.etqFiltro === f ? 'azul' : 'gris') + '" id="' + id + '" style="flex:1; padding:6px 8px; font-size:12.5px;">' + t + '</button>'; };
    $('etqCab').innerHTML = '<div class="fprov">' + esc(S.fac.factura.proveedor) + '</div><div class="fdet">Factura N° ' + esc(S.fac.factura.numero) + '</div>' +
      '<div style="display:flex; gap:8px; margin-top:8px;">' + (hayEste ? bot('bEtqEste', 'este', S.etqLineas.length > 1 ? 'Solo estos' : 'Solo este') : '') + bot('bEtqSoloRev', 'revisados', 'Todo lo revisado') + bot('bEtqTodosFac', 'todos', 'Toda la factura') + '</div>';
    if (hayEste) $('bEtqEste').onclick = function () { vistaEtiquetas('este'); };
    $('bEtqSoloRev').onclick = function () { vistaEtiquetas('revisados'); };
    $('bEtqTodosFac').onclick = function () { vistaEtiquetas('todos'); };
    pintarEtiquetas();
  }
  function totalEtq() { return S.etq.items.reduce(function (a, x) { return a + (x.marcada ? x.n : 0); }, 0); }
  function pintarEtiquetas() {
    var e = S.etq;
    $('etqLocal').innerHTML = LOCALES.map(function (l) { return '<span data-l="' + l[0] + '"' + (e.local === l[0] ? ' class="on"' : '') + '>' + l[1] + '</span>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#etqLocal span'), function (b) {
      b.onclick = function () { e.local = b.getAttribute('data-l'); LS.setItem('bod_local', e.local); pintarEtiquetas(); };
    });
    $('etqLista').innerHTML = (e.sin ? '<div class="caja aviso-amarillo">' + e.sin + ' producto(s) de la factura todavía no están en el inventario: créalos primero en "Productos nuevos" para poder imprimir su etiqueta.</div>' : '') +
      e.items.map(function (x, i) {
        return '<div class="item etq' + (x.marcada ? '' : ' apagada') + '"><input type="checkbox" data-c="' + i + '"' + (x.marcada ? ' checked' : '') + '>' +
          '<div class="itxt" data-c2="' + i + '"><div class="icod">' + esc(codEtqDe(x.codigo, x.alterno)) + (codEtqDe(x.codigo, x.alterno) !== x.codigo ? ' <span class="gris">(' + esc(x.codigo) + ')</span>' : '') + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' + (x.hecha ? '<div class="irep">Ya se mandaron ' + x.hecha + '</div>' : '') + codEtqHtml('E' + i, x.codigo, x.alterno, true) + '</div>' +
          '<div class="etqn"><button class="btn gris" data-m="' + i + '">−</button><input type="number" inputmode="numeric" min="0" max="500" value="' + x.n + '" data-n="' + i + '"><button class="btn gris" data-p="' + i + '">+</button></div></div>';
      }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-c]'), function (c) { c.onchange = function () { e.items[+c.getAttribute('data-c')].marcada = c.checked; pintarEtiquetas(); }; });
    codEtqBind($('etqLista'), function (k) { var x = e.items[+k.slice(1)]; return { codigo: x.codigo, alterno: x.alterno, listo: pintarEtiquetas }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-c2]'), function (c) { c.onclick = function (ev) { if (ev && ev.target && ev.target.closest && ev.target.closest('.codetq')) return; var x = e.items[+c.getAttribute('data-c2')]; x.marcada = !x.marcada; pintarEtiquetas(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-n]'), function (c) { c.oninput = function () { e.items[+c.getAttribute('data-n')].n = Math.max(0, Math.min(500, parseInt(c.value, 10) || 0)); botonEtq(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-m]'), function (c) { c.onclick = function () { var x = e.items[+c.getAttribute('data-m')]; x.n = Math.max(0, x.n - 1); pintarEtiquetas(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-p]'), function (c) { c.onclick = function () { var x = e.items[+c.getAttribute('data-p')]; x.n = Math.min(500, x.n + 1); pintarEtiquetas(); }; });
    botonEtq();
  }
  function botonEtq() {
    var t = totalEtq(), l = LOCALES.filter(function (x) { return x[0] === S.etq.local; })[0];
    $('bEtqMandar').textContent = 'Mandar ' + t + ' etiqueta(s) a ' + (l ? l[1] : '');
    $('bEtqMandar').disabled = !t;
  }
  function mandarEtiquetas() {
    var e = S.etq, items = e.items.filter(function (x) { return x.marcada && x.n > 0; }).map(function (x) { return { codigo: x.codigo, n: x.n, cod: codEtqGuardado(x.codigo) }; });
    if (!items.length) return aviso('Marca al menos un producto.', 'mal');
    var b = $('bEtqMandar'); b.disabled = true; b.textContent = 'Enviando…';
    api({ accion: 'imprimir', id: S.fac.factura.id, local: e.local, items: items })
      .then(function (r) { pito(true); var h = etqHechas(); e.items.forEach(function (x) { if (x.marcada && x.n > 0) { x.hecha = h[x.codigo] = (h[x.codigo] || 0) + x.n; x.marcada = false; } }); LS.setItem('bod_etq_' + S.fac.factura.id, JSON.stringify(h)); pintarEtiquetas(); $('etqRes').innerHTML = '<div class="caja res ok">' + esc(r.mensaje) + '</div>'; botonEtq(); window.scrollTo(0, document.body.scrollHeight); })
      .catch(function (err) { botonEtq(); aviso(esc(err.message), 'mal'); });
  }

  // ---------- cámara de la factura ----------
  function camara() {
    if (S.lector) {
      cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul'; return;
    }
    $('bCam').textContent = 'Abriendo…';
    abrirLector('lector', leido, function (datos) { leerCuadro(datos, $('resultado'), elegirFac, soloFactura); }).then(function (l) {
      S.lector = l; $('bCam').textContent = 'Cerrar cámara'; $('bCam').className = 'btn gris';
      if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {});
    }).catch(function (e) { $('bCam').textContent = 'Abrir cámara para escanear'; aviso(errorCamara(e), 'mal'); });
  }

  // ---------- productos sueltos, sin factura (buscar, escanear, foto, crear, imprimir) ----------
  function localEtq() { var l = LS.getItem('bod_local'); return LOCALES.some(function (x) { return x[0] === l; }) ? l : 'TABIAZO'; }
  function nombreLocal(k) { return LOCALES.filter(function (x) { return x[0] === k; })[0][1]; }
  function pintarLocalLibre() {
    $('libLocal').innerHTML = LOCALES.map(function (l) { return '<span data-l="' + l[0] + '"' + (localEtq() === l[0] ? ' class="on"' : '') + '>' + l[1] + '</span>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#libLocal span'), function (b) { b.onclick = function () { LS.setItem('bod_local', b.getAttribute('data-l')); pintarLocalLibre(); }; });
  }
  function buscarLibre(q, donde) {
    q = String(q || '').trim();
    var div = donde && donde.nodeType ? donde : $('resBuscarLibre');
    if (!q) { div.innerHTML = ''; return; }
    var turno = S.turnoLibre = (S.turnoLibre || 0) + 1;
    div.innerHTML = '<div class="gris">Buscando…</div>';
    api({ accion: 'buscarLibre', q: q }).then(function (r) {
      if (turno !== S.turnoLibre) return;   // ya se buscó otra cosa
      var items = r.items || [];
      div.innerHTML = (items.length ? items.map(function (p, i) {
        return '<div class="cand"><div class="icod">' + esc(p.codigo) + (p.alterno ? ' <span class="gris">(' + esc(p.alterno) + ')</span>' : '') + '</div><div class="idesc">' + esc(p.descripcion) + '</div><div data-stk="' + i + '"><div class="istk">Stock: consultando…</div></div>' +
          libreCosto(p) + provHtml(p, true) + codEtqHtml('L' + i, p.codigo, p.alterno) +
          '<div class="libimp"><input type="number" inputmode="numeric" data-ln="' + i + '" value="1" min="1" max="500"><button class="btn azul" data-li="' + i + '">Imprimir etiqueta</button></div></div>';
      }).join('') : '<div class="mal">No encontré "' + esc(q) + '" en el inventario.</div>') +
        '<button class="btn ' + (items.length ? 'gris' : 'verde') + '" id="bCrearLibre">' + (items.length ? 'No es ninguno: crear producto nuevo' : 'Crear producto nuevo') + '</button>';
      codEtqBind(div, function (k) { var p = items[+k.slice(1)]; return { codigo: p.codigo, alterno: p.alterno }; });
      div.querySelector('#bCrearLibre').onclick = function () { crearLibre(q, { local: localEtq(), listo: function (inv) { if (div.id === 'resBuscarLibre') $('inBuscarLibre').value = inv.codigo; buscarLibre(inv.codigo, div); } }); };
      if (items.length) api({ accion: 'stock', codigos: items.map(function (p) { return p.codigo; }) }).then(function (x) { return x.stock || {}; }, function () { return {}; }).then(function (st) {
        if (turno === S.turnoLibre) items.forEach(function (p, i) { var z = div.querySelector('[data-stk="' + i + '"]'); if (z) z.innerHTML = stockTxt(st[p.codigo], p.codigo); });
      });
      Array.prototype.forEach.call(div.querySelectorAll('[data-li]'), function (b) {
        b.onclick = function () {
          var i = b.getAttribute('data-li'), p = items[+i], n = Math.max(1, Math.min(500, parseInt(div.querySelector('[data-ln="' + i + '"]').value, 10) || 1)), loc = localEtq();
          b.disabled = true; b.textContent = 'Enviando…';
          api({ accion: 'imprimir', id: 'LIBRE', local: loc, items: [{ codigo: p.codigo, n: n, cod: codEtqGuardado(p.codigo) }] })
            .then(function () { pito(true); aviso(n + ' etiqueta(s) de ' + esc(p.codigo) + ' enviadas a ' + nombreLocal(loc) + '.'); })
            .catch(function (e) { aviso(esc(e.message), 'mal'); })
            .then(function () { b.disabled = false; b.textContent = 'Imprimir etiqueta'; });
        };
      });
    }).catch(function (e) { if (turno === S.turnoLibre) div.innerHTML = '<div class="mal">' + esc(e.message) + '</div>'; });
  }
  function crearLibre(q, cfg) {
    var esCod = /\d/.test(q) && !/\s/.test(q);   // "manguera de agua" es una descripción, no un código
    $('editor').innerHTML = '<div class="ecaja"><h2>Crear producto nuevo</h2><div class="fdet">Código</div><input id="lCod" type="text" class="nov" value="' + (esCod ? esc(q.toUpperCase()) : '') + '">' +
      '<div class="fdet" style="margin-top:10px">Descripción</div><textarea id="lDesc" rows="3">' + (esCod ? '' : esc(q.toUpperCase())) + '</textarea>' +
      '<div class="fdet" style="margin-top:10px">Precio de venta</div><input id="lPvp" type="number" inputmode="decimal" step="0.01" min="0" class="precio">' +
      '<div class="fdet">Se crea sin stock y sin proveedor. ' + esc(cfg.nota || '') + '</div><div id="lCoin"></div>' +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="lNo">Cancelar</button><button class="btn verde" id="lSi">Crear</button></div></div>';
    $('editor').style.display = 'block';
    $('lNo').onclick = cerrarEditor;
    // Mientras escribe, se muestra lo parecido que ya existe, para no crear repetidos
    var tCoin = null, nCoin = 0, coincidencias = function () {
      clearTimeout(tCoin);
      if (S.cap < 4) return;
      tCoin = setTimeout(function () {
        if (!$('lCoin')) return;
        var c = $('lCod').value.trim(), d = $('lDesc').value.trim(), pal = d.split(/\s+/).filter(function (w) { return norm(w).length > 1; }), n = ++nCoin;
        var qs = [norm(c).length >= 4 ? c : '', pal.length >= 2 ? pal.slice(0, 4).join(' ') : ''].filter(String);
        if (!qs.length) { $('lCoin').innerHTML = ''; return; }
        Promise.all(qs.map(function (z) { return api({ accion: 'buscarLibre', q: z }).then(function (r) { return r.items || []; }, function () { return []; }); })).then(function (rs) {
          if (n !== nCoin || !$('lCoin')) return;
          var ya = {}, l = [].concat.apply([], rs).filter(function (p) { if (ya[p.codigo]) return false; ya[p.codigo] = 1; return true; }).slice(0, 6);
          $('lCoin').innerHTML = l.length ? '<div class="yacont"><b>Ya existen estos parecidos.</b> Si es uno de ellos, tócalo y no lo crees otra vez:</div>' + l.map(function (p, i) { return '<div class="cand" data-co="' + i + '"><div class="icod">' + esc(p.codigo) + '</div><div class="idesc">' + esc(p.descripcion) + '</div></div>'; }).join('') : '';
          Array.prototype.forEach.call(document.querySelectorAll('[data-co]'), function (b) { b.onclick = function () { var p = l[+b.getAttribute('data-co')]; cerrarEditor(); cfg.listo(p); }; });
        });
      }, 700);
    };
    $('lCod').oninput = $('lDesc').oninput = coincidencias;
    coincidencias();
    $('lSi').onclick = function () {
      var c = $('lCod').value.trim().toUpperCase(), d = $('lDesc').value.trim().toUpperCase(), p = parseFloat($('lPvp').value), b = this;
      if (!c) return aviso('Escribe el código.', 'mal');
      if (!d) return aviso('Escribe la descripción.', 'mal');
      if (!(p > 0)) return aviso('Escribe el precio de venta.', 'mal');
      b.disabled = true; b.textContent = 'Creando…';
      api({ accion: 'crear', id: 'LIBRE', codigo: c, descripcion: d, precio: p, local: cfg.local })
        .then(function (r) { pito(true); cerrarEditor(); aviso(esc(r.mensaje)); cfg.listo(r.inv); })
        .catch(function (e) { b.disabled = false; b.textContent = 'Crear'; aviso(esc(e.message), 'mal'); });
    };
  }
  function cerrarLibre() { cerrarLector(S.lectorLibre); S.lectorLibre = null; $('bCamLibre').textContent = 'Escanear'; }
  function camaraLibre() {
    if (S.lectorLibre) return cerrarLibre();
    $('bCamLibre').textContent = 'Abriendo…';
    cerrarOtro();
    abrirLector('lectorLibre', function (cod) {
      if (!S.lectorLibre) return;
      cerrarLibre(); pito(true); $('inBuscarLibre').value = cod; buscarLibre(cod);
    }, function (datos) { cerrarLibre(); leerCuadro(datos, $('resBuscarLibre'), elegirLibre, soloInventario, true); }).then(function (l) { S.lectorLibre = l; $('bCamLibre').textContent = 'Cerrar cámara'; })
      .catch(function (e) { $('bCamLibre').textContent = 'Escanear'; aviso(errorCamara(e), 'mal'); });
  }

  // ---------- foto de un código ----------
  // Primero se busca un código de barras en la foto aquí mismo; si no hay, el servidor lee los códigos impresos.
  function achicar(file) {
    return new Promise(function (ok, mal) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        ok(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
      };
      im.onerror = function () { URL.revokeObjectURL(u); mal(new Error('No se pudo abrir la foto.')); };
      im.src = u;
    });
  }
  function barrasDeFoto(file) { return barrasNuevo(file).then(function (l) { return l.length ? l : barrasAnterior(file); }); }
  function barrasAnterior(file) {
    try {
      var l = new Html5Qrcode('lectorFoto', { formatsToSupport: formatos(), verbose: false });
      return l.scanFile(file, false).then(function (t) { try { l.clear(); } catch (e) {} return t ? [t] : []; }, function () { return []; });
    } catch (e) { return Promise.resolve([]); }
  }
  function leerFoto(input, div, alElegir, elegirSolo, conInv) {
    var file = input.files && input.files[0];
    if (!file) return;
    div.innerHTML = '<div class="gris">Leyendo la foto…</div>';
    barrasDeFoto(file).then(function (b) {
      if (b.length && S.cap >= 5 && elegirSolo === soloFactura && !b.some(function (c) { return buscar(c).length === 1; })) return leerCodigos(file).then(function (l) { return { codigos: l }; });
      if (b.length) return { codigos: b };
      return achicar(file).then(function (d) { return api({ accion: 'leerFoto', foto: { mime: 'image/jpeg', data: d }, inv: !!conInv }); });
    }).then(function (r) { input.value = ''; elegirCodigo(r, div, alElegir, elegirSolo); })
      .catch(function (e) { input.value = ''; div.innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
  }
  // Lee el código escrito en lo que se ve en la cámara en vivo
  function leerCuadro(datos, div, alElegir, elegirSolo, conInv) {
    div.innerHTML = '<div class="caja gris">Leyendo el código escrito…</div>';
    api({ accion: 'leerFoto', foto: { mime: 'image/jpeg', data: datos }, inv: !!conInv }).then(function (r) { elegirCodigo(r, div, alElegir, elegirSolo); })
      .catch(function (e) { div.innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
  }
  function elegirCodigo(r, div, alElegir, elegirSolo) {
      var l = r.codigos || [];
      S.leidos = alElegir === elegirFac ? l.slice() : [];
      if (!l.length) { div.innerHTML = '<div class="res malo">No se ve ningún código en la foto. Acércate más, con luz, o escríbelo.</div>'; return; }
      var solo = elegirSolo(l, r.inventario);
      if (solo) { div.innerHTML = ''; return alElegir(solo); }
      div.innerHTML = '<div class="res dudoso">Códigos leídos. Toca el que es:' + l.map(function (c, i) { return '<div class="elegir" data-fc="' + i + '"><b>' + esc(c) + '</b></div>'; }).join('') + '</div>';
      Array.prototype.forEach.call(div.querySelectorAll('[data-fc]'), function (b) { b.onclick = function () { alElegir(l[+b.getAttribute('data-fc')]); }; });
  }
  function elegirLibre(c) { $('inBuscarLibre').value = c; buscarLibre(c); }
  function elegirFac(c) { S.ultimo = { txt: '', t: 0 }; leido(c); }
  // En la factura: si los códigos leídos apuntan a un solo producto de esta factura, se cuenta ese
  function soloFactura(l) {
    var si = l.filter(function (c) { return buscar(c).length === 1; }), lin = {};
    si.forEach(function (c) { lin[buscar(c)[0].linea] = 1; });
    return Object.keys(lin).length === 1 ? si[0] : l.length === 1 ? l[0] : '';
  }

  // ---------- arranque ----------
  function inicio() {
    if (!S.token) {
      vistaEntrar();
      if (S.llave && LS.getItem('bod_minombre') && !S.autoIntento) { S.autoIntento = true; entrarConNombre(true); }
      return;
    }
    if (parametro('v') === 'auditoria') return vistaAuditoria();
    var f = parametro('f');
    if (f) abrirFactura(f).catch(function () {}); else vistaLista();
  }
  function enlazar() {
    $('bCredCam').onclick = credCamara;
    $('bNombre').onclick = function () { entrarConNombre(false); };
    $('miNombre').onkeydown = function (e) { if (e.key === 'Enter') entrarConNombre(false); };
    $('bConCred').onclick = function () { $('entrarNombre').style.display = 'none'; $('entrarCred').style.display = 'block'; };
    $('bCred').onclick = function () { entrar($('cred').value); };
    $('cred').onkeydown = function (e) { if (e.key === 'Enter') entrar($('cred').value); };
    $('buscarFac').oninput = pintarLista;
    $('bRecargarLista').onclick = vistaLista;
    $('inBuscarLibre').onkeydown = function (e) { if (e.key === 'Enter') buscarLibre(this.value); };
    $('bBuscarLibre').onclick = function () { buscarLibre($('inBuscarLibre').value); };
    $('bCamLibre').onclick = camaraLibre;
    $('bFotoLibre').onclick = function () { $('fotoLibre').click(); };
    $('fotoLibre').onchange = function () { leerFoto(this, $('resBuscarLibre'), elegirLibre, soloInventario, true); };
    $('bIrAud').onclick = vistaAuditoria;
    $('bIrProv').onclick = vistaProveedores;
    $('bIrOrd').onclick = vistaOrdenes;
    $('bOrdVolver').onclick = vistaLista;
    $('bOrdActualizar').onclick = vistaOrdenes;
    $('bProvVolver').onclick = vistaLista;
    $('bProvNuevo').onclick = function () { editarProv(null); };
    $('bProvGrupo').onclick = function () { modoGrupo(true); };
    $('bProvCancela').onclick = function () { modoGrupo(false); };
    $('bProvSigue').onclick = panelGrupo;
    $('bProvActualizar').onclick = traerProv;
    $('inProv').oninput = pintarProv;
    $('bAudVolver').onclick = function () { if (history.replaceState) history.replaceState(null, '', location.pathname); vistaLista(); };
    $('bAudCam').onclick = camaraAud;
    $('bAudFoto').onclick = function () { cerrarOtro(); S.aud.cam = false; $('fotoAud').click(); };
    $('fotoAud').onchange = function () { leerFoto(this, $('audRes'), buscarAud, soloInventario, true); };
    $('bAudBuscar').onclick = function () { buscarAud($('inAud').value); };
    $('inAud').onkeydown = function (e) { if (e.key === 'Enter') buscarAud(this.value); };
    $('bProdFac').onclick = function () { buscarEnFacturas($('buscarFac').value); };
    $('bCamFac').onclick = function () { alternarCamara('bCamFac', 'lectorFac', buscarEnFacturas, function (datos) { leerCuadro(datos, $('resProdFac'), buscarEnFacturas, function (l) { return l; }); }); };
    $('bFotoProd').onclick = function () { cerrarOtro(); $('fotoProd').click(); };
    $('fotoProd').onchange = function () { leerFoto(this, $('resProdFac'), buscarEnFacturas, function (l) { return l; }); };
    $('bFotoFac').onclick = function () { $('fotoFac').click(); };
    $('fotoFac').onchange = function () { leerFoto(this, $('resultado'), elegirFac, soloFactura); };
    $('bConfirmar').onclick = function () { panelConfirmar(); };
    $('bVolver').onclick = function () { enviar(); vistaLista(); };
    $('bActualizar').onclick = function () {
      if (!S.fac) return;
      var id = S.fac.factura.id, btn = $('bActualizar'), n = Object.keys(leerCola(id)).length;
      if (btn) { btn.disabled = true; btn.textContent = n ? 'Guardando…' : 'Actualizando…'; }
      var p = (n || S.enviando) ? enviar() : Promise.resolve();
      Promise.resolve(p).catch(function () {}).then(function () {
        if (btn) btn.textContent = 'Actualizando…';
        return abrirFactura(id);
      }).catch(function () {}).finally(function () {
        if (btn) { btn.disabled = false; btn.textContent = 'Actualizar'; }
      });
    };
    var bTerm = $('bTerminarFac'); if (bTerm) bTerm.onclick = terminarFactura;
    $('bCam').onclick = camara;
    $('bNuevos').onclick = vistaNuevos;
    $('bNuevosTodos').onclick = vistaNuevos;
    $('bNuevosVolver').onclick = function () { S.nuevoUno = ''; mostrar('vFactura'); pintarFactura(); };
    $('bEtiquetas').onclick = vistaEtiquetas;
    $('bEtqVolver').onclick = function () { mostrar('vFactura'); pintarFactura(); };
    $('bEtqMandar').onclick = mandarEtiquetas;
    $('bEtqTodas').onclick = function () { S.etq.items.forEach(function (x) { x.marcada = true; }); pintarEtiquetas(); };
    $('bEtqNinguna').onclick = function () { S.etq.items.forEach(function (x) { x.marcada = false; }); pintarEtiquetas(); };
    $('bEscribir').onclick = function () { var v = $('codManual').value; $('codManual').value = ''; S.ultimo = { txt: '', t: 0 }; leido(v); };
    $('codManual').onkeydown = function (e) { if (e.key === 'Enter') $('bEscribir').click(); };
    $('buscarItem').oninput = function () { S.q = this.value; pintarItems(); };
    Array.prototype.forEach.call(document.querySelectorAll('#deSel [data-d]'), function (b) {
      b.onclick = function () {
        var v = b.getAttribute('data-d');
        if (v !== 'otro') return ponerDe(v);
        pedirDe();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) { t.onclick = function () { S.filtro = t.getAttribute('data-f'); pintarItems(); }; });
    window.addEventListener('online', enviar);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') enviar();
      else if (S.vista === 'vFactura') pulso();
    });
    setInterval(pulso, 10000);
    setInterval(enviarAud, 10000);
    window.addEventListener('online', enviarAud);
  }
  if (!API) { document.body.innerHTML = '<p style="padding:20px">Falta configurar la dirección del sistema.</p>'; return; }
  // La llave del enlace se guarda en el celular y se quita de la barra de direcciones
  var llave = parametro('k'), locAud = (parametro('local') || '').toUpperCase();
  var irAud = parametro('v') === 'auditoria';
  if (irAud && audNombre(locAud)) LS.setItem('bod_aud_local', locAud);
  if (llave) {
    S.llave = llave; LS.setItem('bod_llave', llave);
    var fq = parametro('f');
    if (history.replaceState) history.replaceState(null, '', location.pathname + (irAud ? '?v=auditoria' : fq ? '?f=' + encodeURIComponent(fq) : ''));
  }
  enlazar();
  inicio();
  // El motor del lector se trae desde ya, para que la cámara abra rápido
  setTimeout(function () { var m = usarNuevo() && motorNuevo(); if (m) m.catch(function () {}); }, 1500);
})();
