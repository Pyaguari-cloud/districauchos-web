// Districauchos · Bodega desde el celular: contar lo que llegó de una factura escaneando las etiquetas.
// Habla con el Apps Script del POS (window.BODEGA_API) por POST JSON. Lo contado se guarda en el POS (BD_Recepcion_Conteo);
// en la computadora se confirma y se reparte como siempre. Aquí nunca llegan costos, precios, stock ni ubicaciones.
(function () {
  'use strict';
  var API = window.BODEGA_API;
  var LS = window.localStorage;
  var $ = function (id) { return document.getElementById(id); };
  var S = {
    token: LS.getItem('bod_token') || '', nombre: LS.getItem('bod_nombre') || '', llave: LS.getItem('bod_llave') || '', autoIntento: false,
    vista: '', facturas: [], fac: null, filtro: 'faltan', q: '', lector: null, lectorCred: null,
    ultimo: { txt: '', t: 0 }, enviando: false, pendiente: null, timer: null, avisoT: null,
    de: 1, elegir: null
  };

  // ---------- utilidades ----------
  function esc(s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, ''); }
  function api(datos) {
    datos.token = S.token;
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(datos), redirect: 'follow', keepalive: true })
      .then(function (r) { if (!r.ok) throw new Error('El servidor respondió ' + r.status); return r.json(); })
      .then(function (r) {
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
    if (t && t.isSupported()) h += '<span data-t="1">🔦 Luz</span>';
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
    S.fac = null;
    if (history.replaceState) history.replaceState(null, '', location.pathname);
    mostrar('vLista');
    $('listaFacturas').innerHTML = '<div class="gris">Cargando facturas…</div>';
    api({ accion: 'facturas' }).then(function (r) { S.facturas = r.facturas; pintarLista(); })
      .catch(function (e) { $('listaFacturas').innerHTML = '<div class="mal">' + esc(e.message) + '</div>'; });
  }
  function pintarLista() {
    var q = norm($('buscarFac').value);
    var l = S.facturas.filter(function (f) { return !q || norm(f.proveedor + ' ' + f.numero).indexOf(q) !== -1; });
    $('listaFacturas').innerHTML = l.length ? l.map(function (f) {
      return '<div class="fac" data-id="' + esc(f.id) + '"><div class="fprov">' + esc(f.proveedor) + '</div>' +
        '<div class="fdet">N° ' + esc(f.numero) + ' · ' + esc(f.fecha) + ' · ' + f.productos + ' productos (' + f.unidades + ' u.)</div>' +
        '<div class="fdet">' + (f.contados ? '<span class="chip azul">Contados ' + f.contados + ' de ' + f.productos + '</span> ' : '') +
        (f.revisados ? '<span class="chip verde">Confirmados en PC ' + f.revisados + '</span> ' : '') +
        (f.estado === 'POR REVISAR' ? '<span class="chip gris">Por revisar</span>' : '') + '</div></div>';
    }).join('') : '<div class="gris">No hay facturas por revisar' + (q ? ' con esa búsqueda' : '') + '.</div>';
    Array.prototype.forEach.call(document.querySelectorAll('.fac'), function (d) { d.onclick = function () { abrirFactura(d.getAttribute('data-id')); }; });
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
      S.facVisto = r.v || '0';
      pintarFactura();
      if (Object.keys(leerCola(id)).length) enviar();
      return r;
    }).catch(function (e) { $('facCab').innerHTML = '<div class="mal">' + esc(e.message) + '</div><button class="btn gris" id="bVolverErr">← Facturas</button>'; $('bVolverErr').onclick = vistaLista; throw e; });
  }
  function contado(linea) {
    var k = String(linea), c = S.fac.conteo[k] ? S.fac.conteo[k].contado : 0, p = leerCola(S.fac.factura.id)[k];
    if (p) c = p.poner !== undefined ? p.poner + (p.suma || 0) : c + (p.suma || 0);
    return Math.max(0, c);
  }
  function codigoMostrar(x) { return x.inv ? x.inv.codigo : x.codigo; }
  function pintarFactura() {
    var f = S.fac.factura, items = S.fac.items, rev = S.fac.revisadas || {};
    var enPC = 0, enCelular = 0;
    items.forEach(function (x) {
      if (rev[x.linea]) enPC++;
      else if (contado(x.linea) === x.cantidad) enCelular++;
    });
    var listos = enPC + enCelular;
    $('facCab').innerHTML = '<div class="fprov">' + esc(f.proveedor) + '</div><div class="fdet">Factura N° <b>' + esc(f.numero) + '</b> · ' + esc(f.fecha) + '</div>' +
      '<div class="barra"><div style="width:' + (items.length ? Math.round(100 * listos / items.length) : 0) + '%"></div></div>' +
      '<div class="fdet">Listos <b>' + listos + '</b> de <b>' + items.length + '</b> · ' + enPC + ' en PC + ' + enCelular + ' aquí</div>' +
      (f.terminada ? '<div class="mal">Esta factura ya se terminó de revisar en la computadora: aquí solo se puede ver.</div>' : '');
    $('zonaCamara').style.display = f.terminada ? 'none' : 'block';
    var bTerm = $('bTerminarFac'); if (bTerm) bTerm.style.display = f.terminada ? 'none' : 'block';
    var sinInv = items.filter(function (x) { return !x.inv && !x.noProducto; }).length;
    $('bNuevos').style.display = sinInv && !f.terminada ? 'block' : 'none';
    $('bNuevos').textContent = '🆕 Productos nuevos: no están en el inventario (' + sinInv + ')';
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
      var c = contado(x.linea), e = estadoClase(x), rv = S.fac.revisadas[x.linea], stk = x.inv && x.inv.stock;
      var stkTxt = stk ? '<div class="istk" style="font-size:11px; color:#0369a1; margin-top:2px;">Stock: Tabiazo ' + (stk.Tabiazo || 0) + ' · Cusubamba ' + (stk.Cusubamba || 0) + ' · Maldonado ' + (stk.Maldonado || 0) + ' · Bodega ' + (stk.Bodega || 0) + '</div>' : '';
      return '<div class="item ' + e + '" data-l="' + x.linea + '">' +
        '<div class="itxt"><div class="icod">' + esc(codigoMostrar(x)) + (x.inv && x.inv.codigo !== x.codigo ? ' <span class="gris">· prov. ' + esc(x.codigo) + '</span>' : '') + '</div>' +
        '<div class="idesc">' + esc(x.descripcion) + '</div>' +
        stkTxt +
        (rv ? '<div class="ipc">Confirmado en la PC: llegó ' + rv.llego + ' (' + esc(rv.estado) + ')</div>' : '') +
        (x.noProducto ? '<div class="gris">Parece que no es producto (servicio, flete…)</div>' : '') + '</div>' +
        '<div class="icant"><div class="inum">' + c + '</div><div class="ide">de ' + x.cantidad + '</div></div></div>';
    }).join('') : '<div class="gris" style="padding:14px;">' + (S.filtro === 'faltan' ? 'No falta nada por contar. Revisa la pestaña "Todos".' : 'Nada con esa búsqueda.') + '</div>';
    Array.prototype.forEach.call(document.querySelectorAll('.item'), function (d) { d.onclick = function () { if (S.elegir) elegido(d.getAttribute('data-l')); else editar(d.getAttribute('data-l')); }; });
    $('items').classList.toggle('eligiendo', !!S.elegir);
  }
  function pintarExtras() {
    var ex = (S.fac.extras || []).filter(function (x) { return x.contado > 0; });
    $('extras').innerHTML = ex.length ? '<div class="caja aviso-amarillo"><b>Escaneados que NO están en la factura:</b> ' +
      ex.map(function (x) { return esc(x.codigo) + ' ×' + x.contado; }).join(', ') + '<div class="gris">En la computadora se ven para anotarlos como novedad.</div></div>' : '';
  }

  // ---------- contar ----------
  function sumar(linea, cuanto, poner, reparto, novedad) {
    var id = S.fac.factura.id, c = leerCola(id), k = String(linea);
    var p = c[k] || {};
    if (poner !== undefined) { p = { poner: Math.max(0, poner) }; }
    else p.suma = (p.suma || 0) + cuanto;
    if (reparto !== undefined) p.reparto = reparto;
    if (novedad !== undefined) p.novedad = novedad;
    c[k] = p;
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
    $('guardado').innerHTML = txt || (n ? '⏳ Guardando…' : '✔ Todo guardado');
    $('guardado').className = 'guardado ' + (txt ? 'mal' : n ? 'esperando' : 'ok');
  }
  function enviar() {
    if (!S.fac) return Promise.resolve();
    if (S.enviando) return S.envioProm || Promise.resolve();
    var id = S.fac.factura.id, c = leerCola(id), ks = Object.keys(c);
    if (!ks.length) { estadoEnvio(); return Promise.resolve(); }
    clearTimeout(S.timer);
    S.enviando = true;
    var cambios = ks.map(function (k) {
      var p = c[k];
      if (k.indexOf('X:') === 0) return { codigo: p.codigo, suma: p.suma };
      var out = p.poner !== undefined ? { linea: k, poner: p.poner + (p.suma || 0) } : { linea: k, suma: p.suma };
      if (p.reparto) out.reparto = p.reparto;
      if (p.novedad) out.novedad = p.novedad;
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
        else if (m.poner !== undefined && a.poner !== undefined && a.poner === m.poner) { a.suma = (a.suma || 0) - (m.suma || 0); if (!a.suma) { delete a.suma; delete ahora[k]; } }
      });
      guardarCola(id, ahora);
      if (S.fac && S.fac.factura.id === id) {
        S.fac.conteo = r.conteo; S.fac.extras = r.extras; S.fac.revisadas = r.revisadas;
        if (r.v) S.facVisto = r.v;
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

  // ---------- pulso en vivo (actualizaciones desde la PC) ----------
  function pulso() {
    if (!S.fac || S.vista !== 'vFactura' || S.enviando || document.hidden) return;
    var id = S.fac.factura.id;
    api({ accion: 'pulso', id: id, v: S.facVisto || '0', local: 'Celular' }).then(function (r) {
      if (!r || !r.cambio || !S.fac || S.fac.factura.id !== id) return;
      S.facVisto = r.v;
      if (r.revisadas) S.fac.revisadas = r.revisadas;
      if (r.terminada) S.fac.factura.terminada = true;
      if (r.conteo) S.fac.conteo = r.conteo;
      if (r.extras) S.fac.extras = r.extras;
      if (S.vista === 'vFactura' && !$('editor').style.display.match(/block/)) {
        pintarFactura();
      }
    }).catch(function () {});
  }

  // ---------- leer un código ----------
  function buscar(cod) {
    var n = norm(cod);
    if (!n) return [];
    var ex = S.fac.items.filter(function (x) {
      return [x.codigo, x.auxiliar, x.inv && x.inv.codigo, x.inv && x.inv.alterno].some(function (c) { return c && norm(c) === n; });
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
  function contarUno(x, cod, soloPintar) {
    var ap = cod ? aprendido(cod) : null, cuanto = ap && ap.unidades > 1 ? ap.unidades : S.de;
    if (soloPintar) { pintarFactura(); aviso('Paquete actualizado.'); var r0 = $('resultado').querySelector('.rgrande'); if (r0) r0.textContent = contado(x.linea) + ' de ' + x.cantidad; return; }
    sumar(x.linea, cuanto);
    pito(true);
    var c = contado(x.linea), e = c === x.cantidad ? 'ok' : c < x.cantidad ? 'faltan' : 'demas';
    $('resultado').innerHTML = '<div class="res ' + e + '">' + (cuanto > 1 ? '<div class="rmas">+' + cuanto + '</div>' : '') + '<div class="rgrande">' + c + ' de ' + x.cantidad + '</div>' +
      '<div><b>' + esc(codigoMostrar(x)) + '</b> · ' + esc(x.descripcion) + '</div>' +
      '<div>' + (e === 'ok' ? '✔ Completo' : e === 'faltan' ? 'Faltan ' + (x.cantidad - c) : '⚠ Llegaron de más (' + (c - x.cantidad) + ')') + '</div>' +
      (ap ? '<div class="paq">' + (ap.unidades > 1 ? '📦 Paquete de <b>' + ap.unidades + '</b> unidades' : 'Este código cuenta 1 unidad') + ' <a href="#" id="bPaq">cambiar</a></div>' : '') +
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
    if (!x) return;
    var rv = S.fac.revisadas[x.linea], stk = (x.inv && x.inv.stock) || {};
    var cAct = S.fac.conteo[x.linea] || {}, prevRep = cAct.reparto || {}, prevNov = cAct.novedad || '';
    var stkHtml = x.inv ? '<div style="margin:8px 0; font-size:12px; background:#f0f9ff; border:1px solid #bae6fd; padding:6px 10px; border-radius:6px; color:#0369a1;">' +
      '<b>Stock actual:</b> Tabiazo: <b>' + (stk.Tabiazo || 0) + '</b> · Cusubamba: <b>' + (stk.Cusubamba || 0) + '</b> · Maldonado: <b>' + (stk.Maldonado || 0) + '</b> · Bodega: <b>' + (stk.Bodega || 0) + '</b></div>' : '';
    $('editor').innerHTML = '<div class="ecaja"><div class="icod">' + esc(codigoMostrar(x)) + '</div><div class="idesc">' + esc(x.descripcion) + '</div>' +
      stkHtml +
      '<div class="fdet">En la factura: <b>' + x.cantidad + '</b></div>' +
      (rv ? '<div class="ipc">Ya se confirmó en la PC (llegó ' + rv.llego + '). Si cambias aquí, avisa a la computadora para corregirlo allá.</div>' : '') +
      '<div class="pasos"><button class="btn gris grande" id="eMenos">−</button><input id="eNum" type="number" inputmode="numeric" min="0" value="' + contado(x.linea) + '"><button class="btn azul grande" id="eMas">+</button></div>' +
      '<div class="fila2"><button class="btn verde" id="eTodo">Llegó completo (' + x.cantidad + ')</button><button class="btn rojo" id="eCero">No llegó (0)</button></div>' +
      '<div style="margin-top:10px; font-size:12.5px; text-align:left;"><b>Sugerir reparto:</b>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:4px;">' +
      '<div>Tabiazo: <input id="repTab" type="number" min="0" style="width:55px; padding:3px;" value="' + (prevRep.Tabiazo || '') + '"></div>' +
      '<div>Cusubamba: <input id="repCus" type="number" min="0" style="width:55px; padding:3px;" value="' + (prevRep.Cusubamba || '') + '"></div>' +
      '<div>Maldonado: <input id="repMal" type="number" min="0" style="width:55px; padding:3px;" value="' + (prevRep.Maldonado || '') + '"></div>' +
      '<div>Bodega: <input id="repBod" type="number" min="0" style="width:55px; padding:3px;" value="' + (prevRep.Bodega || '') + '"></div>' +
      '</div></div>' +
      '<div style="margin-top:8px; text-align:left; font-size:12.5px;"><b>Novedad:</b>' +
      '<input id="eNov" type="text" placeholder="Ej: Dañado, incompleto..." style="width:100%; padding:6px; box-sizing:border-box; margin-top:3px;" value="' + esc(prevNov) + '">' +
      '</div>' +
      '<div class="fila2" style="margin-top:12px;"><button class="btn gris" id="eCancel">Cancelar</button><button class="btn verde" id="eOk">Guardar</button></div></div>';
    $('editor').style.display = 'block';
    var num = $('eNum');
    $('eMenos').onclick = function () { num.value = Math.max(0, (parseInt(num.value, 10) || 0) - 1); };
    $('eMas').onclick = function () { num.value = (parseInt(num.value, 10) || 0) + 1; };
    $('eTodo').onclick = function () { num.value = x.cantidad; };
    $('eCero').onclick = function () { num.value = 0; };
    $('eCancel').onclick = cerrarEditor;
    $('eOk').onclick = function () {
      var v = Math.max(0, parseInt(num.value, 10) || 0);
      var rep = {};
      var rTab = parseInt($('repTab').value, 10) || 0; if (rTab > 0) rep.Tabiazo = rTab;
      var rCus = parseInt($('repCus').value, 10) || 0; if (rCus > 0) rep.Cusubamba = rCus;
      var rMal = parseInt($('repMal').value, 10) || 0; if (rMal > 0) rep.Maldonado = rMal;
      var rBod = parseInt($('repBod').value, 10) || 0; if (rBod > 0) rep.Bodega = rBod;
      var nov = $('eNov') ? $('eNov').value.trim() : '';
      sumar(x.linea, 0, v, rep, nov);
      cerrarEditor();
      aviso('Guardado: ' + esc(codigoMostrar(x)) + ' = ' + v);
    };
  }
  function cerrarEditor() { $('editor').style.display = 'none'; $('editor').innerHTML = ''; pintarFactura(); }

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
    if (!l.length) { $('nuevosLista').innerHTML = '<div class="caja">✔ Todos los productos de esta factura ya están en el inventario.</div>'; return; }
    $('nuevosLista').innerHTML = l.map(function (x, i) {
      if (x.hecho) return '<div class="caja nuevo hecho"><div class="icod">✔ ' + esc(x.hecho.codigo) + '</div><div class="idesc">' + esc(x.hecho.descripcion) + '</div><div class="fdet">' + esc(x.hechoTxt) + '</div></div>';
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

  // ---------- terminar factura ----------
  function terminarFactura() {
    if (!S.fac || S.fac.factura.terminada) return;
    var f = S.fac.factura, items = S.fac.items;
    var incompletos = 0, noLlegaron = 0;
    items.forEach(function (x) {
      var c = contado(x.linea);
      if (c === 0) noLlegaron++;
      else if (c < x.cantidad) incompletos++;
    });
    var msg = '¿Terminar la revisión de la factura N° ' + f.numero + ' de ' + f.proveedor + '?' +
      (noLlegaron ? '\n• ' + noLlegaron + ' producto(s) no llegaron.' : '') +
      (incompletos ? '\n• ' + incompletos + ' producto(s) llegaron incompletos.' : '') +
      '\nLos faltantes se registrarán como crédito y la factura quedará cerrada.';
    if (!confirm(msg)) return;
    var btn = $('bTerminarFac');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Terminando…'; }
    var n = Object.keys(leerCola(f.id)).length;
    var prom = n ? enviar() : Promise.resolve();
    Promise.resolve(prom).then(function () {
      return api({ accion: 'terminar', id: f.id, local: 'Celular' });
    }).then(function (r) {
      pito(true);
      S.fac.factura.terminada = true;
      pintarFactura();
      aviso('✔ ' + (r.mensaje || 'Factura terminada correctamente.'));
    }).catch(function (e) {
      aviso('Error al terminar: ' + (e.message || e), 'mal');
    }).finally(function () {
      if (btn) { btn.disabled = false; btn.textContent = '🏁 Terminar revisión'; }
    });
  }

  // ---------- imprimir etiquetas (12/12) ----------
  // El celular no imprime directo: manda el pedido a la computadora del local elegido, que lo imprime en su impresora.
  // Cantidad por defecto: lo contado (si ya se contó) o lo de la factura.
  var LOCALES = [['TABIAZO', 'Matriz Tabiazo'], ['CUSUBAMBA', 'Cusubamba'], ['MALDONADO', 'Maldonado']];
  function vistaEtiquetas(filtro) {
    if (typeof filtro !== 'string') filtro = null;
    cerrarLector(S.lector); S.lector = null; $('bCam').textContent = 'Abrir cámara para escanear'; $('bCam').className = 'btn azul';
    S.etqFiltro = filtro || S.etqFiltro || 'todos';
    var por = {}, orden = [], sin = 0;
    S.fac.items.forEach(function (x) {
      if (x.noProducto) return;
      if (!x.inv) { sin++; return; }
      var c = contado(x.linea);
      var rv = S.fac.revisadas && S.fac.revisadas[x.linea];
      var revCant = c > 0 ? c : (rv && rv.llego > 0 ? rv.llego : 0);
      if (S.etqFiltro === 'revisados' && revCant <= 0) return;
      var k = x.inv.codigo;
      if (!por[k]) { por[k] = { codigo: k, alterno: x.inv.alterno || '', descripcion: x.inv.descripcion, n: 0, marcada: true }; orden.push(k); }
      por[k].n += revCant > 0 ? revCant : x.cantidad;
    });
    S.etq = { items: orden.map(function (k) { return por[k]; }), sin: sin, local: LS.getItem('bod_local') || 'TABIAZO' };
    mostrar('vEtiquetas');
    $('etqCab').innerHTML = '<div class="fprov">' + esc(S.fac.factura.proveedor) + '</div><div class="fdet">Factura N° ' + esc(S.fac.factura.numero) + '</div>' +
      '<div style="display:flex; gap:8px; margin-top:8px;">' +
      '<button class="btn ' + (S.etqFiltro === 'revisados' ? 'azul' : 'gris') + '" id="bEtqSoloRev" style="flex:1; padding:6px 8px; font-size:12.5px;">✔ Solo revisados</button>' +
      '<button class="btn ' + (S.etqFiltro === 'todos' ? 'azul' : 'gris') + '" id="bEtqTodosFac" style="flex:1; padding:6px 8px; font-size:12.5px;">📋 Toda la factura</button></div>';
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
      .then(function (r) { pito(true); $('etqRes').innerHTML = '<div class="caja res ok">✔ ' + esc(r.mensaje) + '</div>'; botonEtq(); window.scrollTo(0, document.body.scrollHeight); })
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

  // ---------- búsqueda libre y etiquetas sueltas (14/12) ----------
  function buscarLibre(q) {
    q = String(q || '').trim();
    if (!q) { if ($('resBuscarLibre')) $('resBuscarLibre').innerHTML = ''; return; }
    if ($('resBuscarLibre')) $('resBuscarLibre').innerHTML = '<div class="caja gris">Buscando…</div>';
    api({ accion: 'buscarLibre', q: q }).then(function (r) {
      var items = (r && r.resultado && r.resultado.items) || [];
      if (!items.length) {
        $('resBuscarLibre').innerHTML = '<div class="caja mal" style="font-size:13px;">No se encontró "' + esc(q) + '" en el inventario.<br>' +
          '<button class="btn verde" id="bCrearLibre" style="margin-top:6px;">➕ Crear producto nuevo rápido</button></div>';
        $('bCrearLibre').onclick = function () { crearLibreModal(q); };
        return;
      }
      $('resBuscarLibre').innerHTML = items.map(function (p, i) {
        var stk = p.stock || {};
        return '<div class="caja" style="margin-top:6px; border:1px solid #cbd5e1; text-align:left;">' +
          '<div class="icod"><b>' + esc(p.codigo) + '</b>' + (p.alterno ? ' <span class="gris">(' + esc(p.alterno) + ')</span>' : '') + '</div>' +
          '<div class="idesc">' + esc(p.descripcion) + '</div>' +
          '<div style="font-size:12px; color:#0369a1; margin:4px 0;">Stock: Tabiazo <b>' + (stk.Tabiazo || 0) + '</b> · Cusubamba <b>' + (stk.Cusubamba || 0) + '</b> · Maldonado <b>' + (stk.Maldonado || 0) + '</b> · Bodega <b>' + (stk.Bodega || 0) + '</b></div>' +
          '<div class="fdet">Precio sugerido: <b>$' + (Number(p.precio) || 0).toFixed(2) + '</b></div>' +
          '<div class="fila2" style="margin-top:8px;">' +
          '<input type="number" id="cantLibre_' + i + '" value="1" min="1" max="100" style="width:60px; margin:0;">' +
          '<button class="btn azul" id="bImprLibre_' + i + '" style="margin:0;">🏷️ Imprimir etiqueta</button>' +
          '</div></div>';
      }).join('');
      items.forEach(function (p, i) {
        var btn = $('bImprLibre_' + i);
        if (btn) btn.onclick = function () {
          var cant = Math.max(1, parseInt($('cantLibre_' + i).value, 10) || 1);
          btn.disabled = true; btn.textContent = 'Enviando…';
          api({ accion: 'imprimir', id: 'LIBRE', local: LS.getItem('bod_local') || 'TABIAZO', items: [{ codigo: p.codigo, n: cant }] }).then(function (res) {
            pito(true); aviso('✔ ' + (res.mensaje || 'Etiqueta enviada a impresión.'));
          }).catch(function (e) {
            aviso('Error: ' + (e.message || e), 'mal');
          }).finally(function () {
            btn.disabled = false; btn.textContent = '🏷️ Imprimir etiqueta';
          });
        };
      });
    }).catch(function (e) {
      if ($('resBuscarLibre')) $('resBuscarLibre').innerHTML = '<div class="caja mal">' + esc(e.message) + '</div>';
    });
  }

  function crearLibreModal(cod) {
    $('editor').innerHTML = '<div class="ecaja"><div style="font-weight:900; font-size:16px; margin-bottom:8px;">➕ Crear nuevo producto rápido</div>' +
      '<div style="text-align:left; font-size:13px;">Código:<br><input id="cLibreCod" type="text" value="' + esc(cod) + '" style="width:100%; box-sizing:border-box; margin-top:3px;"></div>' +
      '<div style="text-align:left; font-size:13px; margin-top:6px;">Descripción:<br><input id="cLibreDesc" type="text" placeholder="DESCRIPCIÓN DEL REPUESTO" style="width:100%; box-sizing:border-box; margin-top:3px;"></div>' +
      '<div style="text-align:left; font-size:13px; margin-top:6px;">Precio de venta sugerido:<br><input id="cLibrePVP" type="number" step="0.5" placeholder="0.00" style="width:100%; box-sizing:border-box; margin-top:3px;"></div>' +
      '<div class="fila2" style="margin-top:12px;"><button class="btn gris" id="cLibreCancel">Cancelar</button><button class="btn verde" id="cLibreGuardar">Crear producto</button></div>' +
      '</div>';
    $('editor').style.display = 'block';
    $('cLibreCancel').onclick = cerrarEditor;
    $('cLibreGuardar').onclick = function () {
      var c = $('cLibreCod').value.trim().toUpperCase();
      var d = $('cLibreDesc').value.trim().toUpperCase();
      var p = parseFloat($('cLibrePVP').value) || 0;
      if (!c) return aviso('Escribe el código.', 'mal');
      if (!d) return aviso('Escribe la descripción.', 'mal');
      if (p <= 0) return aviso('Escribe el precio de venta.', 'mal');
      var b = $('cLibreGuardar'); b.disabled = true; b.textContent = 'Creando…';
      api({ accion: 'crear', id: 'LIBRE', codigo: c, descripcion: d, precio: p }).then(function (r) {
        pito(true); cerrarEditor(); aviso('✔ ' + (r.mensaje || 'Producto creado.'));
        buscarLibre(c);
      }).catch(function (e) {
        b.disabled = false; b.textContent = 'Crear producto'; aviso('Error: ' + (e.message || e), 'mal');
      });
    };
  }

  function camaraLibre() {
    if (S.lectorLibre) {
      cerrarLector(S.lectorLibre); S.lectorLibre = null;
      $('bCamLibre').textContent = '📷 Escanear'; $('bCamLibre').className = 'btn azul';
      return;
    }
    $('bCamLibre').textContent = 'Abriendo…';
    abrirLector('lectorLibre', function (cod) {
      cerrarLector(S.lectorLibre); S.lectorLibre = null;
      $('bCamLibre').textContent = '📷 Escanear'; $('bCamLibre').className = 'btn azul';
      pito(true); $('inBuscarLibre').value = cod; buscarLibre(cod);
    }).then(function (l) {
      S.lectorLibre = l; $('bCamLibre').textContent = 'Cerrar cámara'; $('bCamLibre').className = 'btn gris';
    }).catch(function (e) {
      $('bCamLibre').textContent = '📷 Escanear'; aviso(errorCamara(e), 'mal');
    });
  }

  // ---------- arranque ----------
  function inicio() {
    if (!S.token) {
      vistaEntrar();
      if (S.llave && LS.getItem('bod_minombre') && !S.autoIntento) { S.autoIntento = true; entrarConNombre(true); }
      return;
    }
    var f = parametro('f');
    if (f) abrirFactura(f); else vistaLista();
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
    if ($('inBuscarLibre')) {
      $('inBuscarLibre').onsearch = function () { buscarLibre(this.value); };
      $('inBuscarLibre').onkeydown = function (e) { if (e.key === 'Enter') buscarLibre(this.value); };
    }
    if ($('bCamLibre')) $('bCamLibre').onclick = camaraLibre;
    $('bVolver').onclick = function () { enviar(); vistaLista(); };
    $('bActualizar').onclick = function () {
      if (!S.fac) return;
      var id = S.fac.factura.id, btn = $('bActualizar'), n = Object.keys(leerCola(id)).length;
      if (btn) { btn.disabled = true; btn.textContent = n ? '⏳ Guardando…' : '⏳ Actualizando…'; }
      var p = (n || S.enviando) ? enviar() : Promise.resolve();
      Promise.resolve(p).catch(function () {}).then(function () {
        if (btn) btn.textContent = '⏳ Actualizando…';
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
    setInterval(pulso, 12000);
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
