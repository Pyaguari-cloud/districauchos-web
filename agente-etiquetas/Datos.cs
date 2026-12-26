using System.Text.Json;
using System.Text.Json.Serialization;

namespace AgenteEtiquetas;

/// <summary>Configuración de esta computadora (en %APPDATA%\EtiquetasDistricauchos\config.json).</summary>
public sealed class Config
{
    public static readonly string[] Locales = { "TABIAZO", "CUSUBAMBA", "MALDONADO" };

    public string Url { get; set; } = "";
    public string Clave { get; set; } = "";
    public string Local { get; set; } = "";
    public string Impresora { get; set; } = "";
    public int Segundos { get; set; } = 15;
    public double AnchoMm { get; set; } = 38;
    public double AltoMm { get; set; } = 25;
    /// <summary>Escala al imprimir (0,92 = 92 %). Vacío: la que diga el POS (26/12: 0,92); si el POS no dice, 0,92.</summary>
    public double? Escala { get; set; }
    /// <summary>Solo para pruebas: en vez de imprimir, guarda cada pedido como PDF en esta carpeta.</summary>
    public string? SoloPdf { get; set; }

    public static string Carpeta =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "EtiquetasDistricauchos");
    static string Archivo => Path.Combine(Carpeta, "config.json");

    [JsonIgnore]
    public bool Completa =>
        Url.StartsWith("https://", StringComparison.OrdinalIgnoreCase) && Clave.Length >= 20 &&
        Locales.Contains(Local) && (Impresora.Length > 0 || !string.IsNullOrEmpty(SoloPdf));

    static readonly JsonSerializerOptions Opc = new() { WriteIndented = true };

    /// <summary>Lee la configuración. Si todavía no hay, toma la que venga junto al programa (instalación).</summary>
    public static Config Cargar()
    {
        foreach (var f in new[] { Archivo, Path.Combine(AppContext.BaseDirectory, "config.json") })
        {
            try
            {
                if (File.Exists(f)) return JsonSerializer.Deserialize<Config>(File.ReadAllText(f)) ?? new Config();
            }
            catch { /* archivo dañado: se usa el siguiente */ }
        }
        return new Config();
    }

    public void Guardar()
    {
        Directory.CreateDirectory(Carpeta);
        File.WriteAllText(Archivo, JsonSerializer.Serialize(this, Opc));
    }
}

/// <summary>Una etiqueta tal como la manda el POS (la misma que imprime la computadora).</summary>
public sealed class Etiqueta
{
    [JsonPropertyName("codigo")] public string Codigo { get; set; } = "";
    [JsonPropertyName("descripcion")] public string Descripcion { get; set; } = "";
    [JsonPropertyName("precio")] public double Precio { get; set; }
    [JsonPropertyName("alterno")] public string Alterno { get; set; } = "";
    [JsonPropertyName("n")] public int N { get; set; }
}

/// <summary>Un pedido de la cola (BD_Cola_Etiquetas).</summary>
public sealed class Pedido
{
    [JsonPropertyName("id")] public string Id { get; set; } = "";
    [JsonPropertyName("fecha")] public string Fecha { get; set; } = "";
    [JsonPropertyName("por")] public string Por { get; set; } = "";
    [JsonPropertyName("factura")] public string Factura { get; set; } = "";
    [JsonPropertyName("total")] public int Total { get; set; }
    [JsonPropertyName("etiquetas")] public List<Etiqueta> Etiquetas { get; set; } = new();

    /// <summary>Cuándo se pidió (el ID es "ET-" + milisegundos).</summary>
    public DateTimeOffset? Pedido_En =>
        Id.StartsWith("ET-") && long.TryParse(Id[3..], out var ms) ? DateTimeOffset.FromUnixTimeMilliseconds(ms) : null;
}

/// <summary>Registro de lo que hizo el programa (registro.txt) y pedidos ya impresos (hechos.txt).</summary>
public static class Registro
{
    static string Archivo => Path.Combine(Config.Carpeta, "registro.txt");
    static string ArchivoHechos => Path.Combine(Config.Carpeta, "hechos.txt");
    public static string Ruta => Archivo;

    public static void Anotar(string texto)
    {
        try
        {
            Directory.CreateDirectory(Config.Carpeta);
            var fi = new FileInfo(Archivo);
            if (fi.Exists && fi.Length > 512 * 1024)
            {
                var resto = File.ReadAllLines(Archivo);
                File.WriteAllLines(Archivo, resto.Skip(resto.Length / 2));
            }
            File.AppendAllText(Archivo, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss}  {texto}{Environment.NewLine}");
        }
        catch { /* el registro nunca debe frenar la impresión */ }
    }

    public static List<string> LeerHechos()
    {
        try { return File.Exists(ArchivoHechos) ? File.ReadAllLines(ArchivoHechos).Where(l => l.Length > 0).ToList() : new(); }
        catch { return new(); }
    }

    public static void GuardarHechos(IEnumerable<string> ids)
    {
        try
        {
            Directory.CreateDirectory(Config.Carpeta);
            File.WriteAllLines(ArchivoHechos, ids.TakeLast(500));
        }
        catch { }
    }
}
