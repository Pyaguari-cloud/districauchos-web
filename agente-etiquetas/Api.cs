using System.Text;
using System.Text.Json;

namespace AgenteEtiquetas;

public sealed class ErrorServidor(string mensaje) : Exception(mensaje);

/// <summary>Habla con el POS (Apps Script, doPost con accion 'agente').</summary>
public static class Api
{
    static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = true }) { Timeout = TimeSpan.FromSeconds(60) };

    /// <summary>Escala que manda el POS con los pedidos (null si el POS no la manda).</summary>
    public static double? EscalaServidor;

    public static async Task<JsonElement> Llamar(Config c, Dictionary<string, object?> datos)
    {
        datos["accion"] = "agente";
        datos["clave"] = c.Clave;
        datos["local"] = c.Local;
        using var cuerpo = new StringContent(JsonSerializer.Serialize(datos), Encoding.UTF8, "text/plain");
        using var r = await Http.PostAsync(c.Url, cuerpo);
        var txt = await r.Content.ReadAsStringAsync();
        if (!r.IsSuccessStatusCode) throw new Exception($"el servidor respondió {(int)r.StatusCode}");
        JsonElement d;
        try { d = JsonDocument.Parse(txt).RootElement.Clone(); }
        catch { throw new ErrorServidor("La dirección del sistema no responde como el POS. Revisa la dirección en Configurar."); }
        if (!d.TryGetProperty("ok", out var ok) || ok.ValueKind != JsonValueKind.True)
            throw new ErrorServidor(d.TryGetProperty("error", out var e) && e.ValueKind == JsonValueKind.String ? e.GetString()! : "Error del servidor.");
        return d;
    }

    /// <summary>Pedidos pendientes de este local. lista = null si nada cambió desde 'visto'.</summary>
    public static async Task<(string v, List<Pedido>? lista)> Pendientes(Config c, string? visto, bool sano)
    {
        var d = await Llamar(c, new() { ["op"] = "pendientes", ["visto"] = visto, ["sano"] = sano });
        var v = d.TryGetProperty("v", out var vv) ? vv.GetString() ?? "" : "";
        if (d.TryGetProperty("escala", out var es) && es.ValueKind == JsonValueKind.Number) EscalaServidor = es.GetDouble();
        List<Pedido>? lista = null;
        if (d.TryGetProperty("lista", out var l) && l.ValueKind == JsonValueKind.Array)
            lista = l.Deserialize<List<Pedido>>() ?? new();
        return (v, lista);
    }

    public static async Task<string> Logo(Config c)
    {
        var d = await Llamar(c, new() { ["op"] = "logo" });
        return d.GetProperty("logo").GetString() ?? "";
    }

    public static Task Marcar(Config c, string id) => Llamar(c, new() { ["op"] = "marcar", ["id"] = id, ["estado"] = "IMPRESO" });
}
