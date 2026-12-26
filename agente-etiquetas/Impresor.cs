using System.Reflection;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgenteEtiquetas;

/// <summary>
/// Dibuja las etiquetas con el MISMO código del POS (plantilla.js, sacado de ventas.html) en un navegador oculto
/// (WebView2, viene con Windows) y las manda a la impresora por su nombre, sin ventana de impresión.
/// </summary>
public sealed class Impresor : Form
{
    readonly WebView2 _web = new() { Dock = DockStyle.Fill };
    CoreWebView2Environment? _env;
    readonly string _trabajo = Path.Combine(Config.Carpeta, "trabajo");
    TaskCompletionSource<bool>? _cargada;

    public Impresor()
    {
        ShowInTaskbar = false;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        Location = new Point(-5000, -5000);
        Size = new Size(500, 400);
        Controls.Add(_web);
    }

    protected override void SetVisibleCore(bool value) => base.SetVisibleCore(false);

    public async Task Iniciar()
    {
        _ = Handle;
        CreateControl();
        Directory.CreateDirectory(_trabajo);
        _env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Config.Carpeta, "WebView2"));
        await _web.EnsureCoreWebView2Async(_env);
        var w = _web.CoreWebView2;
        w.Settings.AreDefaultContextMenusEnabled = false;
        w.Settings.AreDevToolsEnabled = false;
        w.Settings.IsStatusBarEnabled = false;
        w.SetVirtualHostNameToFolderMapping("etiquetas.local", _trabajo, CoreWebView2HostResourceAccessKind.Deny);
        w.NavigationCompleted += (_, e) => _cargada?.TrySetResult(e.IsSuccess);
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("plantilla.js")!;
        using var rd = new StreamReader(s);
        await File.WriteAllTextAsync(Path.Combine(_trabajo, "plantilla.js"), await rd.ReadToEndAsync());
    }

    /// <summary>Guarda el logo (data:image/...;base64,...) como archivo junto a la página. Devuelve su nombre o null.</summary>
    public string? GuardarLogo(string? dataUrl)
    {
        if (string.IsNullOrEmpty(dataUrl) || !dataUrl.StartsWith("data:image/")) return null;
        var coma = dataUrl.IndexOf(',');
        if (coma < 0) return null;
        var ext = dataUrl.Contains("image/png") ? "png" : "jpg";
        var nombre = "logo." + ext;
        File.WriteAllBytes(Path.Combine(_trabajo, nombre), Convert.FromBase64String(dataUrl[(coma + 1)..]));
        return nombre;
    }

    /// <summary>
    /// Imprime (o guarda en PDF si se da 'pdf'). Devuelve null si salió bien, o el motivo del error.
    /// </summary>
    public async Task<string?> Imprimir(IEnumerable<Etiqueta> etiquetas, string? logo, Config c, string? pdf = null)
    {
        if (_env == null) return "el programa todavía está arrancando";
        var lista = new List<Etiqueta>();
        foreach (var e in etiquetas)
            for (var i = 0; i < Math.Min(500, e.N); i++) lista.Add(e);
        if (lista.Count == 0) return null;
        if (lista.Count > 600) return "son más de 600 etiquetas de una vez";

        var datos = JsonSerializer.Serialize(new
        {
            lista = lista.Select(x => new { codigo = x.Codigo, descripcion = x.Descripcion, precio = x.Precio, alterno = x.Alterno }),
            logo,
            modo = logo == null ? "SIN" : null
        });
        await File.WriteAllTextAsync(Path.Combine(_trabajo, "datos.js"), "window.DATOS = " + datos + ";");
        await File.WriteAllTextAsync(Path.Combine(_trabajo, "pagina.html"),
            "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Etiquetas</title>" +
            "<script src=\"plantilla.js\"></script><script src=\"datos.js\"></script></head><body><script>" +
            "var e = rcEtq3825Html(DATOS.lista, DATOS.modo || RC_ETQ3825_LOGO, DATOS.logo);" +
            "document.write('<style>' + e.css + '</style>' + e.html + RC_ETQ3825_AJUSTE);" +
            "</script></body></html>");

        _cargada = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        _web.CoreWebView2.Navigate("https://etiquetas.local/pagina.html?t=" + DateTime.Now.Ticks);
        var fin = await Task.WhenAny(_cargada.Task, Task.Delay(30000));
        if (fin != _cargada.Task || !_cargada.Task.Result) return "no se pudo armar la página de las etiquetas";
        // Esperar a que estén las imágenes y el ajuste de letras
        for (var i = 0; i < 40; i++)
        {
            var listo = await _web.CoreWebView2.ExecuteScriptAsync(
                "document.readyState === 'complete' && Array.prototype.every.call(document.images, function(i) { return i.complete; }) && document.querySelectorAll('.e').length");
            if (int.TryParse(listo, out var n) && n == lista.Count) break;
            await Task.Delay(100);
        }
        await Task.Delay(250);

        var s = _env.CreatePrintSettings();
        s.Orientation = CoreWebView2PrintOrientation.Portrait;
        s.MediaSize = CoreWebView2PrintMediaSize.Custom;
        s.PageWidth = c.AnchoMm / 25.4;
        s.PageHeight = c.AltoMm / 25.4;
        s.MarginTop = s.MarginBottom = s.MarginLeft = s.MarginRight = 0;
        // 26/12: el cliente probó que en 38 × 25 sale perfecto con escala 92 %
        s.ScaleFactor = Math.Clamp(c.Escala ?? Api.EscalaServidor ?? 0.92, 0.5, 1.2);
        s.ShouldPrintBackgrounds = true;
        s.ShouldPrintHeaderAndFooter = false;
        s.Copies = 1;
        try
        {
            if (pdf != null)
                return await _web.CoreWebView2.PrintToPdfAsync(pdf, s) ? null : "no se pudo guardar el PDF";
            s.PrinterName = c.Impresora;
            var r = await _web.CoreWebView2.PrintAsync(s);
            return r switch
            {
                CoreWebView2PrintStatus.Succeeded => null,
                CoreWebView2PrintStatus.PrinterUnavailable => "la impresora \"" + c.Impresora + "\" no está disponible",
                _ => "la impresora dio un error"
            };
        }
        catch (Exception ex)
        {
            return "error al imprimir: " + ex.Message;
        }
    }
}
