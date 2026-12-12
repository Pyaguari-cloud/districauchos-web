namespace AgenteEtiquetas;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();

        // Para revisar el diseño sin impresora: EtiquetasDistricauchos.exe --pdf salida.pdf [logo.jpg]
        if (args.Length >= 2 && args[0] == "--pdf") return Pdf(args[1], args.Length > 2 ? args[2] : null);

        using var unico = new Mutex(true, @"Local\EtiquetasDistricauchos", out var primero);
        if (!primero)
        {
            MessageBox.Show("El programa de etiquetas ya está abierto (icono junto al reloj).", "Etiquetas Districauchos",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 0;
        }
        Application.ThreadException += (_, e) => Registro.Anotar("ERROR: " + e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Registro.Anotar("ERROR GRAVE: " + e.ExceptionObject);
        Application.Run(new Bandeja());
        return 0;
    }

    static int Pdf(string salida, string? logoArchivo)
    {
        var codigo = 1;
        var imp = new Impresor();
        var ctx = new ApplicationContext();
        async void Hacer()
        {
            try
            {
                await imp.Iniciar();
                string? logo = null;
                if (logoArchivo != null)
                {
                    var b = File.ReadAllBytes(logoArchivo);
                    logo = imp.GuardarLogo("data:image/" + (logoArchivo.EndsWith(".png") ? "png" : "jpeg") + ";base64," + Convert.ToBase64String(b));
                }
                var lista = new[]
                {
                    Bandeja.EtiquetaPrueba(),
                    new Etiqueta { Codigo = "27779M", Descripcion = "MANGUERA RADIADOR SUPERIOR CHEVROLET AVEO 1.6", Precio = 12.5, N = 2 },
                    new Etiqueta { Codigo = "B02934156A", Alterno = "C7684", Descripcion = "CAUCHO ESTABILIZADOR MAZDA 323", Precio = 3.75, N = 1 }
                };
                var err = await imp.Imprimir(lista, logo, new Config(), Path.GetFullPath(salida));
                Console.WriteLine(err ?? "PDF listo: " + salida);
                codigo = err == null ? 0 : 2;
            }
            catch (Exception ex) { Console.WriteLine("ERROR: " + ex); }
            finally { ctx.ExitThread(); }
        }
        var t = new System.Windows.Forms.Timer { Interval = 10 };
        t.Tick += (_, _) => { t.Stop(); Hacer(); };
        t.Start();
        Application.Run(ctx);
        return codigo;
    }
}
