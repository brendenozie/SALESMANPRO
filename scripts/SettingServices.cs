using SalesmanProDesktop.Models;
﻿using System.IO;
using System.Text.Json;

public class SettingsService
{
    private readonly string path = "settings.json";

    public AppSettings Load()
    {
        if (!File.Exists(path))
            return new AppSettings
            {
                RoutePrinters = new Dictionary<string, PrinterConnection>()
            };

        return JsonSerializer.Deserialize<AppSettings>(
            File.ReadAllText(path)
        );
    }

    public void Save(AppSettings settings)
    {
        File.WriteAllText(path, JsonSerializer.Serialize(settings));
    }
}