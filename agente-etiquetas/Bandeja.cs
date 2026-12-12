using System.Drawing.Drawing2D;
using System.Drawing.Printing;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

namespace AgenteEtiquetas;

/// <summary>Icono junto al reloj de Windows: revisa la cola cada pocos segundos e imprime solo. No abre ventanas.</summary>
public sealed class Bandeja : ApplicationContext
{
    const int HorasMaximas = 24;   // pedidos más viejos no se imprimen solos (quedan para la computadora)

    Config _cfg;
    readonly Impresor _imp = new();
    readonly NotifyIcon _icono = new();
    readonly System.Windows.Forms.Timer _reloj = new();
    readonly ToolStripMenuItem _mTitulo = new() { Enabled = false };
    readonly ToolStripMenuItem _mEstado = new() { Enabled = false };
    readonly ToolStripMenuItem _mPausa = new("Pausar");
    readonly List<string> _hechos = Registro.LeerHechos();
    readonly HashSet<string> _porMarcar = new();
    readonly HashSet<string> _viejosAvisados = new();
    List<Pedido> _lista = new();
    string? _visto;
    string? _logo;
    DateTime _logoFecha = DateTime.MinValue;
    bool _ocupado, _pausado, _listo, _sanoAntes = true;
    int _fallos;
    string _error = "";
    string _ultima = "";

    public Bandeja()
    {
        _cfg = Config.Cargar();
        var menu = new ContextMenuStrip();
        menu.Items.Add(_mTitulo);
        menu.Items.Add(_mEstado);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Imprimir etiqueta de prueba", null, async (_, _) => await Prueba());
        menu.Items.Add("Revisar ahora", null, async (_, _) => await Ciclo());
        _mPausa.Click += (_, _) => { _pausado = !_pausado; _mPausa.Text = _pausado ? "Reanudar" : "Pausar"; Pintar(); };
        menu.Items.Add(_mPausa);
        menu.Items.Add("Configurar…", null, (_, _) => Configurar());
        menu.Items.Add("Ver registro", null, (_, _) => AbrirRegistro());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Salir", null, (_, _) => Salir());
        _icono.ContextMenuStrip = menu;
        _icono.DoubleClick += (_, _) => Configurar();
        _icono.Visible = true;
        _reloj.Tick += async (_, _) => await Ciclo();
        Pintar();
        _ = Arrancar();
    }

    async Task Arrancar()
    {
        try
        {
            await _imp.Iniciar();
            _listo = true;
        }
        catch (WebView2RuntimeNotFoundException)
        {
            _error = "Falta el componente WebView2 de Microsoft (viene con Windows 10/11 actualizado).";
            Registro.Anotar("ERROR: falta WebView2 Runtime");
            Pintar();
            return;
        }
        catch (Exception ex)
        {
            _error = "No pude arrancar: " + ex.Message;
            Registro.Anotar("ERROR al arrancar: " + ex);
            Pintar();
            return;
        }
        Registro.Anotar($"Programa abierto. Local {_cfg.Local}, impresora \"{_cfg.Impresora}\"");
        if (!_cfg.Completa) Configurar();
        _reloj.Interval = Math.Max(5, _cfg.Segundos) * 1000;
        _reloj.Start();
        await Ciclo();
    }

    static bool ImpresoraExiste(string nombre) =>
        PrinterSettings.InstalledPrinters.Cast<string>().Any(p => string.Equals(p, nombre, StringComparison.OrdinalIgnoreCase));

    async Task<string?> AsegurarLogo()
    {
        if (_logo != null && (DateTime.Now - _logoFecha).TotalHours < 12) return _logo;
        try
        {
            _logo = _imp.GuardarLogo(await Api.Logo(_cfg)) ?? _logo;
            _logoFecha = DateTime.Now;
        }
        catch (Exception ex) { Registro.Anotar("No pude bajar el logo: " + ex.Message); }
        return _logo;
    }

    async Task Ciclo()
    {
        if (_ocupado || _pausado || !_listo || !_cfg.Completa) return;
        _ocupado = true;
        try
        {
            var hayImpresora = !string.IsNullOrEmpty(_cfg.SoloPdf) || ImpresoraExiste(_cfg.Impresora);
            var sano = hayImpresora && _fallos < 3;
            // Si estuvo con falla, en ese rato la computadora pudo imprimirlos a mano: leer la cola de nuevo
            if (sano && !_sanoAntes) _visto = null;
            _sanoAntes = sano;
            var (v, lista) = await Api.Pendientes(_cfg, _visto, sano);
            _visto = v;
            if (lista != null) _lista = lista;
            await MarcarPendientes();
            if (!hayImpresora)
            {
                _error = $"No encuentro la impresora \"{_cfg.Impresora}\" en esta computadora.";
                return;
            }
            var porImprimir = Candidatos();
            if (porImprimir.Count > 0 && lista == null)
            {
                // Lo que tenemos en memoria puede ser viejo: confirmar con la cola antes de imprimir
                (_visto, var fresca) = await Api.Pendientes(_cfg, null, sano);
                _lista = fresca ?? new();
                porImprimir = Candidatos();
            }
            foreach (var p in porImprimir)
            {
                var logo = await AsegurarLogo();
                var err = await _imp.Imprimir(p.Etiquetas, logo, _cfg,
                    string.IsNullOrEmpty(_cfg.SoloPdf) ? null : Path.Combine(_cfg.SoloPdf, p.Id + ".pdf"));
                if (err != null)
                {
                    _fallos++;
                    _error = "No se pudo imprimir: " + err;
                    Registro.Anotar($"FALLA {p.Id} ({p.Total} etiquetas): {err}");
                    return;
                }
                _fallos = 0;
                _hechos.Add(p.Id);
                Registro.GuardarHechos(_hechos);
                _porMarcar.Add(p.Id);
                _ultima = $"{DateTime.Now:HH:mm} · {p.Total} etiqueta(s)";
                Registro.Anotar($"IMPRESO {p.Id}: {p.Total} etiqueta(s) · {p.Factura} · pedido por {p.Por}");
            }
            await MarcarPendientes();
            _error = "";
        }
        catch (ErrorServidor ex)
        {
            _error = ex.Message;
            Registro.Anotar("Servidor: " + ex.Message);
        }
        catch (Exception ex)
        {
            _error = "Sin conexión con el sistema (" + ex.Message + "). Se reintenta solo.";
        }
        finally
        {
            _ocupado = false;
            Pintar();
        }
    }

    List<Pedido> Candidatos()
    {
        var limite = DateTimeOffset.Now.AddHours(-HorasMaximas);
        var r = new List<Pedido>();
        foreach (var p in _lista)
        {
            if (_hechos.Contains(p.Id)) continue;
            if (p.Pedido_En is { } t && t < limite)
            {
                if (_viejosAvisados.Add(p.Id)) Registro.Anotar($"No se imprime solo {p.Id} (es de hace más de {HorasMaximas} h)");
                continue;
            }
            r.Add(p);
        }
        return r;
    }

    async Task MarcarPendientes()
    {
        foreach (var id in _porMarcar.ToList())
        {
            try { await Api.Marcar(_cfg, id); _porMarcar.Remove(id); }
            catch (ErrorServidor) { _porMarcar.Remove(id); }   // ya no existe o ya lo marcó otro
            catch { return; }                                  // sin conexión: se reintenta en la próxima vuelta
        }
    }

    async Task Prueba()
    {
        if (!_listo) { Aviso("El programa todavía está arrancando."); return; }
        if (!ImpresoraExiste(_cfg.Impresora)) { Aviso($"No encuentro la impresora \"{_cfg.Impresora}\". Revisa Configurar."); return; }
        var logo = _cfg.Completa ? await AsegurarLogo() : null;
        var err = await _imp.Imprimir(new[] { EtiquetaPrueba() }, logo, _cfg);
        Aviso(err == null ? "Etiqueta de prueba enviada a \"" + _cfg.Impresora + "\"." : "No se pudo imprimir: " + err);
    }

    public static Etiqueta EtiquetaPrueba() =>
        new() { Codigo = "PRUEBA1", Descripcion = "ETIQUETA DE PRUEBA DISTRICAUCHOS", Precio = 12.50, N = 1 };

    void Configurar()
    {
        using var f = new Configuracion(_cfg, _imp);
        if (f.ShowDialog() != DialogResult.OK) return;
        _cfg = f.Resultado;
        _cfg.Guardar();
        IniciarConWindows(f.ConWindows);
        _visto = null;
        _fallos = 0;
        _logo = null;
        _reloj.Interval = Math.Max(5, _cfg.Segundos) * 1000;
        Registro.Anotar($"Configuración guardada: local {_cfg.Local}, impresora \"{_cfg.Impresora}\"");
        Pintar();
        _ = Ciclo();
    }

    const string ClaveInicio = @"Software\Microsoft\Windows\CurrentVersion\Run";
    const string NombreInicio = "EtiquetasDistricauchos";

    public static bool IniciaConWindows()
    {
        using var k = Registry.CurrentUser.OpenSubKey(ClaveInicio);
        return k?.GetValue(NombreInicio) != null;
    }

    static void IniciarConWindows(bool si)
    {
        try
        {
            using var k = Registry.CurrentUser.CreateSubKey(ClaveInicio);
            if (si) k.SetValue(NombreInicio, "\"" + Environment.ProcessPath + "\"");
            else k.DeleteValue(NombreInicio, false);
        }
        catch (Exception ex) { Registro.Anotar("No pude cambiar el inicio con Windows: " + ex.Message); }
    }

    void AbrirRegistro()
    {
        Registro.Anotar("Registro abierto");
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Registro.Ruta) { UseShellExecute = true });
    }

    void Aviso(string t) => _icono.ShowBalloonTip(5000, "Etiquetas Districauchos", t, ToolTipIcon.Info);

    void Pintar()
    {
        var local = _cfg.Local.Length > 0 ? _cfg.Local : "sin configurar";
        _mTitulo.Text = $"Etiquetas · {local} → {(_cfg.Impresora.Length > 0 ? _cfg.Impresora : "sin impresora")}";
        string estado;
        Color color;
        if (!_cfg.Completa) { estado = "Falta configurar (doble clic en el icono)"; color = Color.Gray; }
        else if (_pausado) { estado = "En pausa: no imprime"; color = Color.Gray; }
        else if (_error.Length > 0) { estado = _error; color = Color.FromArgb(220, 38, 38); }
        else { estado = "Listo" + (_ultima.Length > 0 ? " · última: " + _ultima : ""); color = Color.FromArgb(37, 99, 235); }
        _mEstado.Text = estado.Length > 90 ? estado[..90] + "…" : estado;
        var tip = "Etiquetas " + local + ": " + estado;
        _icono.Text = tip.Length > 63 ? tip[..62] + "…" : tip;
        var viejo = _icono.Icon;
        _icono.Icon = Dibujar(color);
        viejo?.Dispose();
    }

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool DestroyIcon(IntPtr h);

    static Icon Dibujar(Color fondo)
    {
        using var bmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using var b = new SolidBrush(fondo);
            using var path = new GraphicsPath();
            path.AddArc(1, 1, 10, 10, 180, 90); path.AddArc(21, 1, 10, 10, 270, 90);
            path.AddArc(21, 21, 10, 10, 0, 90); path.AddArc(1, 21, 10, 10, 90, 90);
            path.CloseFigure();
            g.FillPath(b, path);
            // Etiqueta blanca con barras
            g.FillRectangle(Brushes.White, 6, 8, 20, 16);
            foreach (var (x, w) in new[] { (8, 2), (11, 1), (13, 2), (16, 1), (18, 3), (22, 1) })
                g.FillRectangle(Brushes.Black, x, 12, w, 9);
        }
        var h = bmp.GetHicon();
        var ico = (Icon)Icon.FromHandle(h).Clone();
        DestroyIcon(h);
        return ico;
    }

    void Salir()
    {
        Registro.Anotar("Programa cerrado por el usuario");
        _reloj.Stop();
        // Avisar al POS que ya no imprime solo, para que la computadora vuelva a mostrar el aviso enseguida
        if (_cfg.Completa)
            try { Task.Run(() => Api.Pendientes(_cfg, _visto, false)).Wait(4000); } catch { }
        _icono.Visible = false;
        _icono.Dispose();
        _imp.Dispose();
        ExitThread();
    }
}
