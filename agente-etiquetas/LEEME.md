# Etiquetas Districauchos (programa de impresión)

Programa pequeño para la computadora de cada local. Imprime **solo** las etiquetas que mandan desde el celular
(`/bodega/`) a ese local, en la impresora de etiquetas, sin abrir ventanas ni interrumpir las ventas.

## Cómo funciona
- Cada 15 s le pregunta al POS (Apps Script, `doPost` con `accion: 'agente'` y la clave `AGENTE_ETQ_CLAVE`)
  si hay pedidos `PENDIENTE` en `BD_Cola_Etiquetas` para su local.
- Dibuja las etiquetas con el **mismo código del POS** (`plantilla.js`, sacado de `ventas.html` con
  `node sacar-plantilla.js <ventas.html>`) en un navegador oculto (WebView2, viene con Windows) y las imprime
  en la impresora elegida, por su nombre, en 38 × 25 mm sin márgenes.
- Marca el pedido `IMPRESO` (Impreso_Por = "Impresora <Local>").
- Mientras está sano avisa al POS que está vivo (5 min); con eso la computadora **no** muestra el aviso
  "Etiquetas enviadas desde el celular". Si se cierra, no encuentra la impresora o falla 3 veces seguidas, el aviso
  de la computadora vuelve a salir solo.
- Pedidos de hace más de 24 h no se imprimen solos.

## Archivos en la computadora
`%APPDATA%\EtiquetasDistricauchos\`: `config.json` (local, impresora, dirección y clave), `registro.txt`
(lo que imprimió y errores), `hechos.txt` (pedidos ya impresos, para no repetir).

## Compilar
```
cd agente-etiquetas
dotnet publish -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:EnableCompressionInSingleFile=true -o ../out/agente-etiquetas/publicado
```
Probar el diseño sin impresora: `EtiquetasDistricauchos.exe --pdf salida.pdf logo.jpg`.
Probar sin imprimir: en `config.json` poner `"SoloPdf": "C:\\carpeta"` (guarda cada pedido como PDF).

## Instalar en una computadora (por AnyDesk)
1. Copiar `EtiquetasDistricauchos.exe` a `C:\Districauchos\` y abrirlo.
2. En la ventana: local, impresora de etiquetas, dirección del POS (`.../exec`) y la clave (del `.env`).
3. "Probar conexión" → "Imprimir prueba" → "Guardar" (queda abriéndose solo al prender la computadora).
4. Queda un icono junto al reloj: azul = listo, rojo = problema (pasar el mouse dice cuál), gris = en pausa.
