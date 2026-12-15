// Districauchos · Bodega desde el celular: contar lo que llegó de una factura escaneando las etiquetas.
// Habla con el Apps Script del POS (window.BODEGA_API) por POST JSON. Lo contado se guarda en el POS (BD_Recepcion_Conteo);
// se confirma y se reparte aquí o en la computadora. Nunca llegan costos ni ubicaciones (el stock por local lo pidió el cliente 14/12).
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
    cap: 0, presencia: [], linea: '', tLinea: 0, pulsando: false, envios: 0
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
      .then(function (r) { if (!r.ok) throw new Error('El servidor respondió ' + r.status); return r.json(); })
      .then(function (r) {
        // Sin emojis en el celular (pedido 15/12): algunos mensajes del POS los traen
        if (r) { if (r.error) r.error = sinEmojis(r.error); if (r.mensaje) r.mensaje = sinEmojis(r.mensaje); }
        if (r && r.sesion === false) { salir(r.error); throw new Error(r.error); }
        if (!r || !r.ok) throw new Error((r && r.error) || 'Algo salió mal.');
        return r;
      });
  }
  function aviso(txt, tipo) {
    var a = $('aviso');
    a.className = 'aviso ' + (tipo || 'ok'); a.innerHTML = txt; a.style.display = 'block';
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
    ['vEntrar', 'vLista', 'vFactura', 'vNuevos', 'vEtiquetas'].forEach(function (id) { $(id).style.display = id === v ? 'block' : 'none'; });
    $('quien').innerHTML = S.nombre ? esc(S.nombre) + ' · <a href="#" id="bSalir">salir</a>' : '';
    var b = $('bSalir'); if (b) b.onclick = function (e) { e.preventDefault(); salir(); };
    if (v !== 'vLista' && S.lectorLibre) cerrarLibre();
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
  function abrirLector(divId, alLeer) {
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
    }, alLeerSeguro, function () {}).then(function () { controles(l, visor, ctrl); return l; });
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
    if (t && t.isSupported()) h += '<span data-t="1">Luz</span>';
    ctrl.innerHTML = h ? '<div class="de">' + h + '</div>' : '';
    Array.prototype.forEach.call(ctrl.querySelectorAll('[data-z]'), function (b) {
      b.onclick = function () {
        var v = parseFloat(b.getAttribute('data-z'));
        try { z.apply(v); LS.setItem('bod_zoom', String(v)); } catch (e) {}
        Array.prototype.forEach.call(ctrl.querySelectorAll('[data-z]'), function (o) { o.classList.toggle('on', o === b); });
      };
    });
    var bt = ctrl.querySelector('[data-t]');
    if (bt) bt.onclick = function () { var on = !bt.classList.contains('on'); try { t.apply(on); bt.classList.toggle('on', on); } catch (e) {} };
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
    api({ accion: 'facturas' }).then(function (r) { S.cap = r.cap || 0; S.facturas = r.facturas; $('cajaLibre').style.display = S.cap >= 2 ? 'block' : 'none'; pintarLocalLibre(); pintarLista(); })
      .catch(function (e) { $('listaFacturas').innerHTML = '<div class="mal">' + esc(e.message) + '</div>'; });
  }
  function pintarLista() {
    var q = norm($('buscarFac').value);
    var l = S.facturas.filter(function (f) { return !q || norm(f.proveedor + ' ' + f.numero).indexOf(q) !== -1; });
    $('listaFacturas').innerHTML = l.length ? l.map(function (f) {
      return '<div class="fac" data-id="' + esc(f.id) + '"><div class="fprov">' + esc(f.proveedor) + '</div>' +
        '<div class="fdet">N° ' + esc(f.numero) + ' · ' + esc(f.fecha) + ' · ' + f.productos + ' productos (' + f.unidades + ' u.)</div>' +
        (f.total > 0 ? '<div class="ftot">Total ' + dinero(f.total) + '</div>' : '') +
        '<div class="fdet">' + (f.contados ? '<span class="chip azul">Contados ' + f.contados + ' de ' + f.productos + '</span> ' : '') +
        (f.revisados ? '<span class="chip verde">Confirmados ' + f.revisados + '</span> ' : '') +
        (f.estado === 'POR REVISAR' ? '<span class="chip gris">Por revisar</span>' : '') + '</div></div>';
    }).join('') : '<div class="gris">No hay facturas por revisar' + (q ? ' con esa búsqueda' : '') + '.</div>';
    Array.prototype.forEach.call(document.querySelectorAll('.fac'), function (d) { d.onclick = function () { abrirFactura(d.getAttribute('data-id')).catch(function () {}); }; });
  }

  // ---------- factura ----------
  function colaKey(id) { return 'bod_cola_' + id; }
  function leerCola(id) { try { return JSON.parse(LS.getItem(colaKey(id)) || '{}'); } catch (e) { return {}; } }
  function guardarCola(id, c) { if (Object.keys(c).length) LS.setItem(colaKey(id), JSON.stringify(c)); else LS.removeItem(colaKey(id)); }
  function abrirFactura(id) {
    mostrar('vFactura');
    S.elegir = null; ponerDe(1);
    if (history.replaceState) history.replaceState(null, '', location.pathname + '?f=' + encodeURIComponent(id));
    $('facCab').innerHTML = '<div class="gris">Abriendo la factura…</div>';
    $('items').innerHTML = ''; $('resultado').innerHTML = '';
    return api({ accion: 'abrir', id: id }).then(function (r) {
      S.fac = r;
      S.cap = r.cap || 0; S.presencia = [];
      pintarFactura();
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
  function stockTxt(stk) { return stk ? '<div class="istk">Stock: ' + DESTINOS.map(function (l) { return l + ' <b>' + (Number(stk[l]) || 0) + '</b>'; }).join(' · ') + '</div>' : ''; }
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
      (f.terminada ? '<div class="mal">Esta factura ya se terminó de revisar: aquí solo se puede ver.</div>' : '') + (S.finMsg && S.finMsg.id === f.id ? S.finMsg.html : '');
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
      if (S.filtro === 'faltan' && (e === 'ok' || e === 'pc' || x.noProducto)) return false;
      if (S.filtro === 'listos' && e !== 'ok' && e !== 'pc') return false;
      if (q && norm(x.descripcion + ' ' + x.codigo + ' ' + x.auxiliar + ' ' + (x.inv ? x.inv.codigo + ' ' + x.inv.alterno : '')).indexOf(q) === -1) return false;
      return true;
    });
    if (S.fac.factura.orden && S.fac.factura.orden.length) { /* respeta el orden de la factura que ya trae el servidor */ }
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) { t.classList.toggle('on', t.getAttribute('data-f') === S.filtro); });
    $('items').innerHTML = lista.length ? lista.map(function (x) {
      var rv = S.fac.revisadas[x.linea], c = rv ? rv.llego : contado(x.linea), e = estadoClase(x), det = detalle(x.linea), ot = otrosEn(x.linea), sr = sumaRep(det.reparto);
      var mas = rv ? '' : (sr ? '<div class="irep' + (sr !== c ? ' mal' : '') + '">→ ' + textoRep(det.reparto) + (sr !== c ? ' · el reparto suma ' + sr : '') + '</div>' : '') + (det.novedad ? '<div class="inov">Novedad: ' + esc(det.novedad) + '</div>' : '');
      return '<div class="item ' + e + '" data-l="' + x.linea + '">' +
        '<div class="itxt"><div class="icod">' + esc(codigoMostrar(x)) + (x.inv && x.inv.codigo !== x.codigo ? ' <span class="gris">· prov. ' + esc(x.codigo) + '</span>' : '') + '</div>' +
        '<div class="idesc">' + esc(x.descripcion) + '</div>' +
        (ot.length ? '<div class="pres">' + quienes(ot) + ' está con este producto</div>' : '') +
        stockTxt(x.inv && x.inv.stock) + mas +
        (rv ? '<div class="ipc">Confirmado: llegó ' + rv.llego + ' (' + esc(rv.estado) + ')</div>' + (rv.devuelta ? '<div class="inov">Se devuelven ' + rv.devuelta + '</div>' : '') + (rv.reparto ? '<div class="irep">→ ' + textoRep(rv.reparto) + '</div>' : '') : '') +
        (rv && rv.espera && !x.inv ? '<div class="isininv">No está en el inventario: falta crearlo. Su stock no ha subido.</div>' : '') +
        (x.noProducto ? '<div class="gris">Parece que no es producto (servicio, flete…)</div>' : '') + '</div>' +
        '<div class="icant"><div class="inum">' + c + '</div><div class="ide">de ' + x.cantidad + '</div></div></div>';
    }).join('') : '<div class="gris" style="padding:14px;">' + (S.filtro === 'faltan' ? 'No falta nada por contar. Revisa la pestaña "Todos".' : 'Nada con esa búsqueda.') + '</div>';
    Array.prototype.forEach.call(document.querySelectorAll('.item'), function (d) { d.onclick = function () { if (S.elegir) elegido(d.getAttribute('data-l')); else editar(d.getAttribute('data-l')); }; });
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
    return S.fac.items.filter(function (x) {
      return [x.codigo, x.auxiliar, x.inv && x.inv.codigo].some(function (c) { var m = norm(c); return m.length >= 4 && (m.indexOf(n) !== -1 || n.indexOf(m) !== -1); });
    });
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
    $('resultado').innerHTML = '<div class="res malo"><div class="rgrande">' + esc(txt) + '</div>No está en esta factura.' +
      '<button class="btn azul" id="bEsEste">Es un producto de esta factura: elegirlo</button>' +
      '<button class="btn naranja" id="bExtra">No está en la factura: anotarlo (+1)</button></div>';
    $('bEsEste').onclick = function () { empezarElegir(txt); };
    $('bExtra').onclick = function () { sumarExtra(txt); $('resultado').innerHTML = '<div class="res dudoso">Anotado: <b>' + esc(txt) + '</b> (no está en la factura).</div>'; };
  }
  function contarUno(x, cod, soloPintar, igual) {
    var rv0 = S.fac.revisadas[x.linea];
    if (rv0 && !soloPintar && !igual) {
      pito(false);
      $('resultado').innerHTML = '<div class="res dudoso"><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + '<div class="rgrande">Ya confirmado</div><div>Llegó ' + rv0.llego + ' de ' + x.cantidad + (rv0.por ? ' · ' + esc(rv0.por) : '') + '. No se volvió a contar.</div>' +
        (sePuedeCorregir(rv0) ? '<button class="btn azul" id="bCorr">Corregir o devolver</button></div>' : '<button class="btn gris" id="bIgual">Contarlo de todos modos (se corrige en la computadora)</button></div>');
      if ($('bCorr')) { $('bCorr').onclick = function () { panelCorregir(x.linea); }; return; }
      $('bIgual').onclick = function () { contarUno(x, cod, false, true); };
      return;
    }
    enProducto(x.linea);
    var ot = otrosEn(x.linea);
    var ap = cod ? aprendido(cod) : null, cuanto = ap && ap.unidades > 1 ? ap.unidades : S.de;
    if (soloPintar) { pintarFactura(); aviso('Paquete actualizado.'); var r0 = $('resultado').querySelector('.rgrande'); if (r0) r0.textContent = contado(x.linea) + ' de ' + x.cantidad; return; }
    sumar(x.linea, cuanto);
    pito(true);
    var c = contado(x.linea), e = c === x.cantidad ? 'ok' : c < x.cantidad ? 'faltan' : 'demas';
    $('resultado').innerHTML = '<div class="res ' + e + '">' + (ot.length ? '<div class="presgrande">' + quienes(ot) + ' también está con este producto</div>' : '') + (cuanto > 1 ? '<div class="rmas">+' + cuanto + '</div>' : '') + '<div class="rgrande">' + c + ' de ' + x.cantidad + '</div>' +
      '<div><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + '</div>' +
      '<div>' + (e === 'ok' ? 'Completo' : e === 'faltan' ? 'Faltan ' + (x.cantidad - c) : 'Llegaron de más (' + (c - x.cantidad) + ')') + '</div>' +
      (ap ? '<div class="paq">' + (ap.unidades > 1 ? 'Paquete de <b>' + ap.unidades + '</b> unidades' : 'Este código cuenta 1 unidad') + ' <a href="#" id="bPaq">cambiar</a></div>' : '') +
      '<div class="fila2"><button class="btn gris" id="bMenos">−' + cuanto + ' (me equivoqué)</button><button class="btn azul" id="bCant">Escribir cantidad</button></div></div>';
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
    if (!x || S.fac.factura.terminada) return;
    var rv = S.fac.revisadas[x.linea], det = detalle(x.linea), todo = S.cap >= 2 && !rv;
    if (sePuedeCorregir(rv)) return panelCorregir(x.linea);
    enProducto(x.linea);
    $('editor').innerHTML = '<div class="ecaja"><div id="ePres" data-l="' + x.linea + '"></div><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      stockTxt(x.inv && x.inv.stock) +
      '<div class="fdet">En la factura: <b>' + x.cantidad + '</b></div>' +
      (rv ? '<div class="ipc">Ya está confirmado (llegó ' + rv.llego + '). Si cambias el conteo aquí, en la computadora sale la diferencia para corregirla allá.</div>' : '') +
      '<div class="pasos"><button class="btn gris grande" id="eMenos">−</button><input id="eNum" type="number" inputmode="numeric" min="0" value="' + contado(x.linea) + '"><button class="btn azul grande" id="eMas">+</button></div>' +
      '<div class="fila2"><button class="btn verde" id="eTodo">Llegó completo (' + x.cantidad + ')</button><button class="btn rojo" id="eCero">No llegó (0)</button></div>' +
      (todo ? '<h2 class="sep">Reparto entre locales</h2><div class="fdet">Vacío = todo va a un solo local, que eliges al confirmar.</div><div class="rep">' +
        DESTINOS.map(function (l) { return '<label>' + l + '<input type="number" inputmode="numeric" min="0" data-rep="' + l + '" value="' + (Number(det.reparto[l]) || '') + '"></label>'; }).join('') + '</div><div id="eRep" class="fdet"></div>' +
        '<h2 class="sep">Novedad</h2><input id="eNov" type="text" class="nov" maxlength="200" placeholder="Ej.: 2 dañados, caja abierta" value="' + esc(det.novedad) + '">' : '') +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="eCancel">Cancelar</button><button class="btn ' + (todo ? 'azul' : 'verde') + '" id="eOk">Guardar</button></div>' +
      (todo ? '<button class="btn verde" id="eConf">Guardar y confirmar (sube al stock)</button>' : '') + (todo && S.cap >= 3 ? '<button class="btn naranja" id="eDev">Devolver al proveedor</button>' : '') + '</div>';
    if ($('eDev')) $('eDev').onclick = function () { panelCorregir(x.linea, { llego: valor(), reparto: leerRep(), novedad: $('eNov').value.trim() }); };
    $('editor').style.display = 'block';
    avisoEditor();
    var num = $('eNum'), reps = Array.prototype.slice.call(document.querySelectorAll('[data-rep]'));
    var valor = function () { return Math.max(0, parseInt(num.value, 10) || 0); };
    var leerRep = function () { var r = {}; reps.forEach(function (i) { var n = parseInt(i.value, 10) || 0; if (n > 0) r[i.getAttribute('data-rep')] = n; }); return r; };
    var cuadra = function () {
      if (!todo) return true;
      var s = sumaRep(leerRep()), v = valor(), bien = !s || s === v;
      $('eRep').innerHTML = !s ? '' : bien ? 'Repartido completo (' + s + ')' : '<span class="mal">Repartiste ' + s + ' de ' + v + (s < v ? ': faltan ' + (v - s) : ': sobran ' + (s - v)) + '</span>';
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
    var base = rv && rv.reparto ? rv.reparto : ini.reparto && sumaRep(ini.reparto) ? ini.reparto : {};
    var p = { llego: llego, dev: rv ? rv.devuelta || 0 : 0, motivo: tenia ? '=' : '', local: 'Tabiazo', etiqueta: (rv && rv.etiqueta) || 'DISTRICAUCHOS', firma: rv ? rv.firma : '' };
    enProducto(x.linea);
    var op = function (v, t, on) { return '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    $('editor').innerHTML = '<div class="ecaja"><h2>' + (rv ? 'Corregir o devolver' : 'Devolución') + '</h2><div id="ePres" data-l="' + x.linea + '"></div><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      '<div class="fdet">En la factura: <b>' + x.cantidad + '</b></div>' + (rv ? '<div class="ipc">Ya está confirmado. Lo que cambies se corrige solo en el stock de cada local.</div>' : '') +
      '<div class="rep"><label>¿Cuántas llegaron?<input id="kLlego" type="number" inputmode="numeric" min="0" value="' + p.llego + '"></label><label>¿Cuántas se devuelven?<input id="kDev" type="number" inputmode="numeric" min="0" value="' + (p.dev || '') + '"></label></div>' +
      '<button class="btn gris" id="kTodas">Devolver todas</button>' +
      '<div id="kMot"><h2 class="sep">Motivo de la devolución</h2><select id="kMotivo">' + (tenia ? op('=', 'El mismo de antes', true) : op('', 'Elige el motivo', true)) + MOTIVOS.map(function (m) { return op(m, m); }).join('') + '</select>' +
        (tenia ? '' : '<div class="fdet" style="margin-top:8px"><b>¿Dónde está la mercadería que se devuelve?</b></div><div class="de" id="kLocal">' + DESTINOS.slice(0, 3).map(function (l) { return '<span data-kl="' + l + '"' + (l === p.local ? ' class="on"' : '') + '>' + l + '</span>'; }).join('') + '</div>') +
        '<div class="fdet" style="margin-top:8px">Queda por confirmar en Devoluciones, igual que las de la computadora.</div></div>' +
      '<div id="kRep"><h2 class="sep">Lo que se queda: reparto entre locales</h2><div class="rep">' + DESTINOS.map(function (l) { return '<label>' + l + '<input type="number" inputmode="numeric" min="0" data-kr="' + l + '"></label>'; }).join('') + '</div><div id="kSuma" class="fdet"></div></div>' +
      '<input id="kNota" type="text" class="nov" maxlength="200" placeholder="Comentario (opcional)" value="' + esc(ini.novedad ? 'Novedad: ' + ini.novedad : '') + '">' +
      '<div id="kMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="kNo">Cancelar</button><button class="btn verde" id="kSi">Guardar</button></div></div>';
    $('editor').style.display = 'block';
    avisoEditor();
    var reps = Array.prototype.slice.call(document.querySelectorAll('[data-kr]'));
    var num = function (i) { return Math.max(0, parseInt(i.value, 10) || 0); };
    var queda = function () { return Math.max(0, num($('kLlego')) - num($('kDev'))); };
    var leerRep = function () { var r = {}; reps.forEach(function (i) { var n = num(i); if (n > 0) r[i.getAttribute('data-kr')] = n; }); return r; };
    var ponerRep = function () { var r = repAjustado(base, queda()); reps.forEach(function (i) { i.value = r[i.getAttribute('data-kr')] || ''; }); };
    var error = function () {
      var l = num($('kLlego')), d = num($('kDev')), s = sumaRep(leerRep());
      if (d > l) return 'No se puede devolver más de lo que llegó.';
      if (!rv && !d) return 'Escribe cuántas se devuelven.';
      if (d && !$('kMotivo').value) return 'Elige el motivo de la devolución.';
      if (queda() && s !== queda()) return 'El reparto suma ' + s + ' y se quedan ' + queda() + '.';
      return '';
    };
    var ver = function () {
      var d = num($('kDev')), q = queda(), s = sumaRep(leerRep());
      $('kMot').style.display = d || tenia ? 'block' : 'none';
      $('kRep').style.display = q ? 'block' : 'none';
      $('kSuma').innerHTML = s === q ? 'Repartido completo (' + s + ')' : '<span class="mal">Repartiste ' + s + ' de ' + q + '</span>';
      $('kSi').textContent = d ? 'Guardar: devolver ' + d + (q ? ', se quedan ' + q : '') : 'Guardar';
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
      // Sin revisar todavía: el conteo queda igual a lo que se guarda, para que la computadora no marque una diferencia
      if (!rv && contado(x.linea) !== d.llego) sumar(x.linea, 0, d.llego);
      var campos = document.querySelectorAll('#editor input, #editor button, #editor select');
      Array.prototype.forEach.call(campos, function (z) { z.disabled = true; });
      $('kSi').textContent = 'Guardando…'; $('kMsg').innerHTML = '';
      vaciar().then(function () { S.envios++; return api(d); }).then(function (r) {
        S.envios++;
        if (S.fac && S.fac.factura.id === id) { S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas; }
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

  // ---------- confirmar lo contado (sube al stock; la factura sigue abierta) ----------
  // Salen marcados los que llegaron completos. Los que no cuadran con la factura se marcan a mano, para no confirmar como
  // incompleto algo que otra persona todavía está contando.
  function panelConfirmar(una) {
    var l = una ? S.fac.items.filter(function (x) { return x.linea === String(una); }) : porConfirmar();
    if (!l.length) return aviso('No hay nada contado sin confirmar.', 'mal');
    var p = { destino: 'Tabiazo', etiqueta: 'DISTRICAUCHOS', filas: l.map(function (x) {
      var c = contado(x.linea), det = detalle(x.linea), s = c > 0 ? sumaRep(det.reparto) : 0, ot = otrosEn(x.linea), mal = s > 0 && s !== c;
      return { x: x, c: c, rep: s ? det.reparto : null, mal: mal, ot: ot, nov: det.novedad, si: !mal && (!!una || (c === x.cantidad && !ot.length)) };
    }) };
    var mandar = function () {
      var b = $('cfSi'), id = S.fac.factura.id, lineas = {};
      p.filas.forEach(function (f) { if (f.si) lineas[f.x.linea] = f.c; });
      Array.prototype.forEach.call(document.querySelectorAll('#editor input, #editor button'), function (z) { z.disabled = true; });
      b.textContent = 'Subiendo al stock…';
      vaciar().then(function () { S.envios++; return api({ accion: 'confirmar', id: id, lineas: lineas, local: p.destino, etiqueta: p.etiqueta }); }).then(function (r) {
        S.envios++;
        if (S.fac && S.fac.factura.id === id) { S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas; }
        S.linea = '';
        cerrarEditor(); pito(!!r.marcados);
        $('resultado').innerHTML = '<div class="res ' + (r.marcados && !r.saltados.length ? 'ok' : 'faltan') + '">' + esc(r.mensaje) + '</div>';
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
            (!f.x.inv ? '<br>No está en el inventario: sube al stock cuando lo crees' : '') + '</span></label>';
        }).join('') +
        (libre ? '<h2 class="sep">¿A qué local va lo que no tiene reparto?</h2><div class="de" id="cDest">' + DESTINOS.map(function (d) { return '<span data-dst="' + d + '"' + (d === p.destino ? ' class="on"' : '') + '>' + d + '</span>'; }).join('') + '</div>' : '') +
        '<h2 class="sep">Etiqueta</h2><div class="de" id="cEtq"><span data-e="DISTRICAUCHOS"' + (p.etiqueta === 'DISTRICAUCHOS' ? ' class="on"' : '') + '>Districauchos</span><span data-e="PROVEEDOR"' + (p.etiqueta === 'PROVEEDOR' ? ' class="on"' : '') + '>La del proveedor</span></div>' +
        '<div id="cMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="cfNo">Cancelar</button><button class="btn verde" id="cfSi"' + (n ? '' : ' disabled') + '>Confirmar ' + n + '</button></div></div>';
      $('editor').style.display = 'block';
      Array.prototype.forEach.call(document.querySelectorAll('[data-cf]'), function (c) { c.onchange = function () { p.filas[+c.getAttribute('data-cf')].si = c.checked; pintar(); }; });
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
    cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul';
    mostrar('vNuevos');
    $('nuevosCab').innerHTML = '<div class="fprov">' + esc(S.fac.factura.proveedor) + '</div><div class="fdet">Factura N° ' + esc(S.fac.factura.numero) + '</div>';
    $('nuevosLista').innerHTML = '<div class="caja gris">Buscando coincidencias en el inventario… (puede tardar unos segundos)</div>';
    api({ accion: 'nuevos', id: S.fac.factura.id }).then(function (r) { S.nuevos = r.items; pintarNuevos(); })
      .catch(function (e) { $('nuevosLista').innerHTML = '<div class="caja mal">' + esc(e.message) + '</div>'; });
  }
  function pintarNuevos() {
    var l = S.nuevos || [];
    if (!l.length) { $('nuevosLista').innerHTML = '<div class="caja">Todos los productos de esta factura ya están en el inventario.</div>'; return; }
    $('nuevosLista').innerHTML = l.map(function (x, i) {
      if (x.hecho) return '<div class="caja nuevo hecho"><div class="icod">' + esc(x.hecho.codigo) + '</div><div class="idesc">' + esc(x.hecho.descripcion) + '</div><div class="fdet">' + esc(x.hechoTxt) + '</div></div>';
      var cands = x.candidatos.map(function (c, j) {
        return '<div class="cand' + (c.otroProv ? ' otro' : '') + '" data-i="' + i + '" data-j="' + j + '">' +
          '<div class="icod">' + esc(c.codigo) + (c.igual ? ' <span class="chip verde">mismo código</span>' : '') + '</div><div class="idesc">' + esc(c.descripcion) + '</div>' +
          '<div class="fdet">Precio ' + money(c.precio) + (c.por ? ' · por ' + esc(c.por) : '') + '</div>' +
          (c.otroProv ? '<div class="mal" style="font-size:13px">Es de otro proveedor (' + esc(c.proveedor) + '): no se puede enlazar aquí.</div>' : '<button class="btn azul">Es este</button>') + '</div>';
      }).join('');
      return '<div class="caja nuevo"><div class="fdet">Producto ' + x.linea + ' de la factura · llegan ' + x.cantidad + '</div>' +
        '<div class="icod">' + esc(x.codigo) + '</div><div class="idesc grande">' + esc(x.descripcion) + '</div>' +
        (x.noProducto ? '<div class="gris">Parece que no es producto (servicio, flete…).</div>' : '') +
        (cands ? '<h2 style="margin-top:10px">¿Ya existe? Coincidencias:</h2>' + cands : '<div class="fdet" style="margin-top:8px">No encontré nada parecido en el inventario.</div>') +
        '<button class="btn verde" data-crear="' + i + '">' + (cands ? 'No es ninguno: crear producto nuevo' : 'Crear producto nuevo') + '</button></div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.cand:not(.otro) .btn'), function (b) {
      var d = b.parentNode; b.onclick = function () { esEste(+d.getAttribute('data-i'), +d.getAttribute('data-j'), b); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-crear]'), function (b) { b.onclick = function () { formCrear(+b.getAttribute('data-crear')); }; });
  }
  function marcarHecho(i, inv, txt) {
    var x = S.nuevos[i];
    x.hecho = inv; x.hechoTxt = txt;
    var it = S.fac.items.filter(function (y) { return y.linea === x.linea; })[0];
    if (it && inv) it.inv = { codigo: inv.codigo, descripcion: inv.descripcion, alterno: inv.alterno || '' };
    pintarNuevos();
    aviso(esc(txt));
  }
  function esEste(i, j, btn) {
    var x = S.nuevos[i], c = x.candidatos[j];
    if (!confirm('¿' + x.codigo + ' de la factura es el producto ' + c.codigo + ' (' + c.descripcion + ')?')) return;
    btn.disabled = true; btn.textContent = 'Guardando…';
    api({ accion: 'esEste', id: S.fac.factura.id, linea: x.linea, codigo: c.codigo })
      .then(function (r) { marcarHecho(i, r.inv || { codigo: c.codigo, descripcion: c.descripcion }, r.mensaje); })
      .catch(function (e) { btn.disabled = false; btn.textContent = 'Es este'; aviso(esc(e.message), 'mal'); });
  }
  function formCrear(i) {
    var x = S.nuevos[i];
    $('editor').innerHTML = '<div class="ecaja"><h2>Crear producto nuevo</h2>' +
      '<div class="fdet">Descripción (como se va a ver en el sistema)</div><textarea id="cDesc" rows="3">' + esc(String(x.descripcion || '').toUpperCase()) + '</textarea>' +
      '<div class="fdet" style="margin-top:10px">Precio de venta' + (x.precioSugerido > 0 ? ' (sugerido por el sistema: <b>' + money(x.precioSugerido) + '</b>)' : '') + '</div>' +
      '<input id="cPrecio" type="number" inputmode="decimal" step="0.01" min="0" value="' + (x.precioSugerido > 0 ? x.precioSugerido.toFixed(2) : '') + '" class="precio">' +
      '<div class="fdet" style="margin-top:10px">Código</div><input id="cCod" type="text" value="' + esc(x.codigoSugerido) + '">' +
      (x.codigoMotivo ? '<div class="gris">' + esc(x.codigoMotivo) + '</div>' : '') +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="cNo">Cancelar</button><button class="btn verde" id="cSi">Crear</button></div></div>';
    $('editor').style.display = 'block';
    $('cNo').onclick = function () { $('editor').style.display = 'none'; $('editor').innerHTML = ''; };
    $('cSi').onclick = function () {
      var desc = $('cDesc').value.trim(), precio = parseFloat($('cPrecio').value), cod = $('cCod').value.trim();
      if (!desc) return aviso('Escribe la descripción.', 'mal');
      if (!(precio > 0)) return aviso('Escribe el precio de venta.', 'mal');
      var b = this; b.disabled = true; b.textContent = 'Creando…';
      api({ accion: 'crear', id: S.fac.factura.id, linea: x.linea, descripcion: desc, precio: precio, codigo: cod })
        .then(function (r) { $('editor').style.display = 'none'; $('editor').innerHTML = ''; marcarHecho(i, r.inv || { codigo: cod, descripcion: desc }, r.mensaje); })
        .catch(function (e) { b.disabled = false; b.textContent = 'Crear'; aviso(esc(e.message), 'mal'); });
    };
  }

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
      '<div id="tMsg"></div><div class="fila2" style="margin-top:12px"><button class="btn gris" id="tNo">Seguir revisando</button><button class="btn ' + (faltan.length ? 'rojo' : 'verde') + '" id="tOk"' + (faltan.length ? ' disabled' : '') + '>Terminar</button></div></div>';
    $('editor').style.display = 'block';
    if (faltan.length) $('tSi').onchange = function () { $('tOk').disabled = !$('tSi').checked; };
    $('tNo').onclick = cerrarEditor;
    $('tOk').onclick = function () {
      var b = this; b.disabled = true; $('tNo').disabled = true; b.textContent = 'Terminando…';
      vaciar().then(function () { return api({ accion: 'terminar', id: f.id, faltan: faltan.length }); }).then(function (r) {
        pito(true);
        f.terminada = true;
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
  function vistaEtiquetas(filtro) {
    if (typeof filtro !== 'string') filtro = null;
    cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul';
    var hayRev = S.fac.items.some(function (x) { var r = S.fac.revisadas[x.linea]; return x.inv && (r ? r.llego - (r.devuelta || 0) > 0 : contado(x.linea) > 0); });
    S.etqFiltro = filtro || (hayRev ? 'revisados' : 'todos');
    var por = {}, orden = [], sin = 0;
    S.fac.items.forEach(function (x) {
      if (x.noProducto) return;
      if (!x.inv) { sin++; return; }
      var c = contado(x.linea);
      var rv = S.fac.revisadas && S.fac.revisadas[x.linea];
      var revCant = rv ? rv.llego - (rv.devuelta || 0) : c;
      if (S.etqFiltro === 'revisados' && revCant <= 0) return;
      var k = x.inv.codigo;
      if (!por[k]) { por[k] = { codigo: k, alterno: x.inv.alterno || '', descripcion: x.inv.descripcion, n: 0, marcada: true }; orden.push(k); }
      por[k].n += rv || revCant > 0 ? revCant : x.cantidad;
    });
    S.etq = { items: orden.map(function (k) { return por[k]; }), sin: sin, local: LS.getItem('bod_local') || 'TABIAZO' };
    mostrar('vEtiquetas');
    $('etqCab').innerHTML = '<div class="fprov">' + esc(S.fac.factura.proveedor) + '</div><div class="fdet">Factura N° ' + esc(S.fac.factura.numero) + '</div>' +
      '<div style="display:flex; gap:8px; margin-top:8px;">' +
      '<button class="btn ' + (S.etqFiltro === 'revisados' ? 'azul' : 'gris') + '" id="bEtqSoloRev" style="flex:1; padding:6px 8px; font-size:12.5px;">Solo revisados</button>' +
      '<button class="btn ' + (S.etqFiltro === 'todos' ? 'azul' : 'gris') + '" id="bEtqTodosFac" style="flex:1; padding:6px 8px; font-size:12.5px;">Toda la factura</button></div>';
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
          '<div class="itxt" data-c2="' + i + '"><div class="icod">' + esc(x.alterno || x.codigo) + (x.alterno ? ' <span class="gris">(' + esc(x.codigo) + ')</span>' : '') + '</div><div class="idesc">' + esc(x.descripcion) + '</div></div>' +
          '<div class="etqn"><button class="btn gris" data-m="' + i + '">−</button><input type="number" inputmode="numeric" min="0" max="500" value="' + x.n + '" data-n="' + i + '"><button class="btn gris" data-p="' + i + '">+</button></div></div>';
      }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-c]'), function (c) { c.onchange = function () { e.items[+c.getAttribute('data-c')].marcada = c.checked; pintarEtiquetas(); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-c2]'), function (c) { c.onclick = function () { var x = e.items[+c.getAttribute('data-c2')]; x.marcada = !x.marcada; pintarEtiquetas(); }; });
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
    var e = S.etq, items = e.items.filter(function (x) { return x.marcada && x.n > 0; }).map(function (x) { return { codigo: x.codigo, n: x.n }; });
    if (!items.length) return aviso('Marca al menos un producto.', 'mal');
    var b = $('bEtqMandar'); b.disabled = true; b.textContent = 'Enviando…';
    api({ accion: 'imprimir', id: S.fac.factura.id, local: e.local, items: items })
      .then(function (r) { pito(true); $('etqRes').innerHTML = '<div class="caja res ok">' + esc(r.mensaje) + '</div>'; botonEtq(); window.scrollTo(0, document.body.scrollHeight); })
      .catch(function (err) { botonEtq(); aviso(esc(err.message), 'mal'); });
  }

  // ---------- cámara de la factura ----------
  function camara() {
    if (S.lector) {
      cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul'; return;
    }
    $('bCam').textContent = 'Abriendo…';
    abrirLector('lector', leido).then(function (l) {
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
  function buscarLibre(q) {
    q = String(q || '').trim();
    var div = $('resBuscarLibre');
    if (!q) { div.innerHTML = ''; return; }
    var turno = S.turnoLibre = (S.turnoLibre || 0) + 1;
    div.innerHTML = '<div class="gris">Buscando…</div>';
    api({ accion: 'buscarLibre', q: q }).then(function (r) {
      if (turno !== S.turnoLibre) return;   // ya se buscó otra cosa
      var items = r.items || [];
      div.innerHTML = (items.length ? items.map(function (p, i) {
        return '<div class="cand"><div class="icod">' + esc(p.codigo) + (p.alterno ? ' <span class="gris">(' + esc(p.alterno) + ')</span>' : '') + '</div><div class="idesc">' + esc(p.descripcion) + '</div><div data-stk="' + i + '"><div class="istk">Stock: consultando…</div></div>' +
          '<div class="fdet">Precio de venta: <b>' + money(p.precio) + '</b></div>' +
          '<div class="libimp"><input type="number" inputmode="numeric" data-ln="' + i + '" value="1" min="1" max="500"><button class="btn azul" data-li="' + i + '">Imprimir etiqueta</button></div></div>';
      }).join('') : '<div class="mal">No encontré "' + esc(q) + '" en el inventario.</div>') +
        '<button class="btn ' + (items.length ? 'gris' : 'verde') + '" id="bCrearLibre">' + (items.length ? 'No es ninguno: crear producto nuevo' : 'Crear producto nuevo') + '</button>';
      $('bCrearLibre').onclick = function () { crearLibre(q); };
      if (items.length) api({ accion: 'stock', codigos: items.map(function (p) { return p.codigo; }) }).then(function (x) { return x.stock || {}; }, function () { return {}; }).then(function (st) {
        if (turno === S.turnoLibre) items.forEach(function (p, i) { var z = div.querySelector('[data-stk="' + i + '"]'); if (z) z.innerHTML = stockTxt(st[p.codigo]); });
      });
      Array.prototype.forEach.call(div.querySelectorAll('[data-li]'), function (b) {
        b.onclick = function () {
          var i = b.getAttribute('data-li'), p = items[+i], n = Math.max(1, Math.min(500, parseInt(div.querySelector('[data-ln="' + i + '"]').value, 10) || 1)), loc = localEtq();
          b.disabled = true; b.textContent = 'Enviando…';
          api({ accion: 'imprimir', id: 'LIBRE', local: loc, items: [{ codigo: p.codigo, n: n }] })
            .then(function () { pito(true); aviso(n + ' etiqueta(s) de ' + esc(p.codigo) + ' enviadas a ' + nombreLocal(loc) + '.'); })
            .catch(function (e) { aviso(esc(e.message), 'mal'); })
            .then(function () { b.disabled = false; b.textContent = 'Imprimir etiqueta'; });
        };
      });
    }).catch(function (e) { if (turno === S.turnoLibre) div.innerHTML = '<div class="mal">' + esc(e.message) + '</div>'; });
  }
  function crearLibre(q) {
    var esCod = /\d/.test(q) && !/\s/.test(q);   // "manguera de agua" es una descripción, no un código
    $('editor').innerHTML = '<div class="ecaja"><h2>Crear producto nuevo</h2><div class="fdet">Código</div><input id="lCod" type="text" class="nov" value="' + (esCod ? esc(q.toUpperCase()) : '') + '">' +
      '<div class="fdet" style="margin-top:10px">Descripción</div><textarea id="lDesc" rows="3">' + (esCod ? '' : esc(q.toUpperCase())) + '</textarea>' +
      '<div class="fdet" style="margin-top:10px">Precio de venta</div><input id="lPvp" type="number" inputmode="decimal" step="0.01" min="0" class="precio">' +
      '<div class="fdet">Se crea sin stock y sin proveedor.</div>' +
      '<div class="fila2" style="margin-top:12px"><button class="btn gris" id="lNo">Cancelar</button><button class="btn verde" id="lSi">Crear</button></div></div>';
    $('editor').style.display = 'block';
    $('lNo').onclick = cerrarEditor;
    $('lSi').onclick = function () {
      var c = $('lCod').value.trim().toUpperCase(), d = $('lDesc').value.trim().toUpperCase(), p = parseFloat($('lPvp').value), b = this;
      if (!c) return aviso('Escribe el código.', 'mal');
      if (!d) return aviso('Escribe la descripción.', 'mal');
      if (!(p > 0)) return aviso('Escribe el precio de venta.', 'mal');
      b.disabled = true; b.textContent = 'Creando…';
      api({ accion: 'crear', id: 'LIBRE', codigo: c, descripcion: d, precio: p, local: localEtq() })
        .then(function (r) { pito(true); cerrarEditor(); aviso(esc(r.mensaje)); $('inBuscarLibre').value = r.inv.codigo; buscarLibre(r.inv.codigo); })
        .catch(function (e) { b.disabled = false; b.textContent = 'Crear'; aviso(esc(e.message), 'mal'); });
    };
  }
  function cerrarLibre() { cerrarLector(S.lectorLibre); S.lectorLibre = null; $('bCamLibre').textContent = 'Escanear'; }
  function camaraLibre() {
    if (S.lectorLibre) return cerrarLibre();
    $('bCamLibre').textContent = 'Abriendo…';
    abrirLector('lectorLibre', function (cod) {
      if (!S.lectorLibre) return;
      cerrarLibre(); pito(true); $('inBuscarLibre').value = cod; buscarLibre(cod);
    }).then(function (l) { S.lectorLibre = l; $('bCamLibre').textContent = 'Cerrar cámara'; })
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
  function barrasDeFoto(file) {
    try {
      var l = new Html5Qrcode('lectorFoto', { formatsToSupport: formatos(), verbose: false });
      return l.scanFile(file, false).then(function (t) { try { l.clear(); } catch (e) {} return t ? [t] : []; }, function () { return []; });
    } catch (e) { return Promise.resolve([]); }
  }
  function leerFoto(input, div, alElegir, elegirSolo) {
    var file = input.files && input.files[0];
    if (!file) return;
    div.innerHTML = '<div class="gris">Leyendo la foto…</div>';
    barrasDeFoto(file).then(function (b) {
      if (b.length) return b;
      return achicar(file).then(function (d) { return api({ accion: 'leerFoto', foto: { mime: 'image/jpeg', data: d } }); }).then(function (r) { return r.codigos || []; });
    }).then(function (l) {
      input.value = '';
      if (!l.length) { div.innerHTML = '<div class="res malo">No se ve ningún código en la foto. Acércate más, con luz, o escríbelo.</div>'; return; }
      var solo = elegirSolo(l);
      if (solo) { div.innerHTML = ''; return alElegir(solo); }
      div.innerHTML = '<div class="res dudoso">Códigos leídos. Toca el que es:' + l.map(function (c, i) { return '<div class="elegir" data-fc="' + i + '"><b>' + esc(c) + '</b></div>'; }).join('') + '</div>';
      Array.prototype.forEach.call(div.querySelectorAll('[data-fc]'), function (b) { b.onclick = function () { alElegir(l[+b.getAttribute('data-fc')]); }; });
    }).catch(function (e) { input.value = ''; div.innerHTML = '<div class="res malo">' + esc(e.message) + '</div>'; });
  }

  // ---------- arranque ----------
  function inicio() {
    if (!S.token) {
      vistaEntrar();
      if (S.llave && LS.getItem('bod_minombre') && !S.autoIntento) { S.autoIntento = true; entrarConNombre(true); }
      return;
    }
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
    $('fotoLibre').onchange = function () { leerFoto(this, $('resBuscarLibre'), function (c) { $('inBuscarLibre').value = c; buscarLibre(c); }, function (l) { return l.length === 1 ? l[0] : ''; }); };
    $('bFotoFac').onclick = function () { $('fotoFac').click(); };
    // En la factura: si los códigos leídos apuntan a un solo producto de esta factura, se cuenta ese
    $('fotoFac').onchange = function () {
      leerFoto(this, $('resultado'), function (c) { S.ultimo = { txt: '', t: 0 }; leido(c); }, function (l) {
        var si = l.filter(function (c) { return buscar(c).length === 1; }), lin = {};
        si.forEach(function (c) { lin[buscar(c)[0].linea] = 1; });
        return Object.keys(lin).length === 1 ? si[0] : l.length === 1 ? l[0] : '';
      });
    };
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
    $('bNuevosVolver').onclick = function () { mostrar('vFactura'); pintarFactura(); };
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
  }
  if (!API) { document.body.innerHTML = '<p style="padding:20px">Falta configurar la dirección del sistema.</p>'; return; }
  // La llave del enlace se guarda en el celular y se quita de la barra de direcciones
  var llave = parametro('k');
  if (llave) {
    S.llave = llave; LS.setItem('bod_llave', llave);
    var fq = parametro('f');
    if (history.replaceState) history.replaceState(null, '', location.pathname + (fq ? '?f=' + encodeURIComponent(fq) : ''));
  }
  enlazar();
  inicio();
})();
