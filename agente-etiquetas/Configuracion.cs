using System.Drawing.Printing;

namespace AgenteEtiquetas;

/// <summary>Ventana de configuración: local, impresora de etiquetas, dirección del sistema y clave.</summary>
public sealed class Configuracion : Form
{
    readonly ComboBox _local = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 320 };
    readonly ComboBox _impresora = new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 320 };
    readonly TextBox _url = new() { Width = 320 };
    readonly TextBox _clave = new() { Width = 320, UseSystemPasswordChar = true };
    readonly CheckBox _inicio = new() { Text = "Abrir solo al prender la computadora", AutoSize = true, Checked = true };
    readonly Label _msg = new() { AutoSize = false, Width = 470, Height = 40, ForeColor = Color.FromArgb(55, 65, 81) };
    readonly Impresor _imp;
    readonly Config _base;

    public Config Resultado { get; private set; } = new();
    public bool ConWindows => _inicio.Checked;

    public Configuracion(Config c, Impresor imp)
    {
        _imp = imp;
        _base = c;
        Text = "Etiquetas Districauchos · Configurar";
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 10f);
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        Padding = new Padding(14);
        TopMost = true;

        _local.Items.AddRange(Config.Locales);
        _local.SelectedItem = Config.Locales.Contains(c.Local) ? c.Local : null;
        foreach (string p in PrinterSettings.InstalledPrinters) _impresora.Items.Add(p);
        _impresora.SelectedItem = _impresora.Items.Cast<string>().FirstOrDefault(p => string.Equals(p, c.Impresora, StringComparison.OrdinalIgnoreCase));
        if (_impresora.SelectedItem == null)   // sugerir la que parezca de etiquetas
            _impresora.SelectedItem = _impresora.Items.Cast<string>().FirstOrDefault(p =>
                p.Contains("PTL", StringComparison.OrdinalIgnoreCase) || p.Contains("label", StringComparison.OrdinalIgnoreCase) ||
                p.Contains("etiq", StringComparison.OrdinalIgnoreCase) || p.Contains("avicar", StringComparison.OrdinalIgnoreCase));
        _url.Text = c.Url;
        _clave.Text = c.Clave;
        _inicio.Checked = Bandeja.IniciaConWindows() || !c.Completa;

        var t = new TableLayoutPanel { ColumnCount = 2, AutoSize = true, Dock = DockStyle.Top };
        void Fila(string txt, Control ctl)
        {
            t.Controls.Add(new Label { Text = txt, AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(0, 8, 10, 4) });
            t.Controls.Add(ctl);
        }
        Fila("Local:", _local);
        Fila("Impresora de etiquetas:", _impresora);
        Fila("Dirección del sistema:", _url);
        Fila("Clave del programa:", _clave);
        t.Controls.Add(new Label());
        t.Controls.Add(_inicio);

        var probarCon = new Button { Text = "Probar conexión", AutoSize = true };
        var probarImp = new Button { Text = "Imprimir prueba", AutoSize = true };
        var guardar = new Button { Text = "Guardar", AutoSize = true, BackColor = Color.FromArgb(37, 99, 235), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
        var cancelar = new Button { Text = "Cancelar", AutoSize = true, DialogResult = DialogResult.Cancel };
        probarCon.Click += async (_, _) => await ProbarConexion();
        probarImp.Click += async (_, _) => await ProbarImpresion();
        guardar.Click += (_, _) => Guardar();
        AcceptButton = guardar;
        CancelButton = cancelar;

        var botones = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Top, Margin = new Padding(0, 10, 0, 0) };
        botones.Controls.AddRange(new Control[] { probarCon, probarImp, guardar, cancelar });
        var todo = new FlowLayoutPanel { FlowDirection = FlowDirection.TopDown, AutoSize = true, Dock = DockStyle.Fill };
        todo.Controls.Add(new Label
        {
            Text = "Este programa imprime solo las etiquetas que mandan desde el celular a este local.\nNo abre ventanas ni interrumpe las ventas.",
            AutoSize = true, Margin = new Padding(0, 0, 0, 10)
        });
        todo.Controls.Add(t);
        todo.Controls.Add(botones);
        todo.Controls.Add(_msg);
        Controls.Add(todo);
    }

    Config Leer() => new()
    {
        Url = _url.Text.Trim(),
        Clave = _clave.Text.Trim(),
        Local = _local.SelectedItem as string ?? "",
        Impresora = _impresora.SelectedItem as string ?? "",
        Segundos = _base.Segundos,
        AnchoMm = _base.AnchoMm,
        AltoMm = _base.AltoMm,
        Escala = _base.Escala,
        SoloPdf = _base.SoloPdf
    };

    void Msg(string t, bool error = false)
    {
        _msg.Text = t;
        _msg.ForeColor = error ? Color.FromArgb(185, 28, 28) : Color.FromArgb(21, 128, 61);
    }

    async Task ProbarConexion()
    {
        var c = Leer();
        if (!c.Url.StartsWith("https://") || c.Clave.Length < 20 || c.Local.Length == 0) { Msg("Completa local, dirección y clave.", true); return; }
        Msg("Probando…");
        try
        {
            var (_, lista) = await Api.Pendientes(c, null, false);
            Msg("Conexión correcta. Pedidos pendientes para " + c.Local + ": " + (lista?.Count ?? 0) + ".");
        }
        catch (Exception ex) { Msg("No se pudo: " + ex.Message, true); }
    }

    async Task ProbarImpresion()
    {
        var c = Leer();
        if (c.Impresora.Length == 0) { Msg("Elige la impresora de etiquetas.", true); return; }
        Msg("Imprimiendo…");
        string? logo = null;
        try { if (c.Url.StartsWith("https://") && c.Clave.Length >= 20 && c.Local.Length > 0) logo = _imp.GuardarLogo(await Api.Logo(c)); }
        catch { /* sin conexión: sale sin logo */ }
        var err = await _imp.Imprimir(new[] { Bandeja.EtiquetaPrueba() }, logo, c);
        if (err == null) Msg("Enviada a \"" + c.Impresora + "\"" + (logo == null ? " (sin logo: falta la conexión)." : ". Revisa que salga bien centrada."));
        else Msg("No se pudo imprimir: " + err, true);
    }

    void Guardar()
    {
        var c = Leer();
        if (!c.Completa) { Msg("Falta algo: elige local e impresora, y pon la dirección (https://…) y la clave.", true); return; }
        Resultado = c;
        DialogResult = DialogResult.OK;
        Close();
    }
}
