using System;
using System.Collections.Generic;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Threading.Tasks;

public class DiscoveredTerminal
{
    public string IpAddress { get; set; } = string.Empty;
    public int Port { get; set; }
    public string Manufacturer { get; set; } = string.Empty;
    public string Protocol { get; set; } = string.Empty;
}

public class DeviceDiscoveryService
{
    public async Task<List<string>> DiscoverNetworkPrintersAsync()
    {
        var foundIps = new List<string>();
        string baseIp = GetLocalSubnetBase();

        var tasks = new List<Task>();
        for (int i = 1; i < 255; i++)
        {
            string ip = baseIp + i;
            tasks.Add(Task.Run(() =>
            {
                try
                {
                    using TcpClient client = new();
                    var result = client.BeginConnect(ip, 9100, null, null);
                    bool success = result.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(200));
                    if (success && client.Connected)
                    {
                        lock (foundIps)
                        {
                            foundIps.Add(ip);
                        }
                    }
                }
                catch { /* Ignore */ }
            }));
        }
        await Task.WhenAll(tasks);
        return foundIps;
    }

    public async Task<List<DiscoveredTerminal>> DiscoverBiometricTerminalsAsync()
    {
        var foundTerminals = new List<DiscoveredTerminal>();
        string baseIp = GetLocalSubnetBase();

        var portsToProbe = new (int Port, string Vendor, string Protocol)[]
        {
            (4370, "ZKTeco", "ZKTECO_ADMS_HTTP"),
            (8000, "Hikvision", "HIKVISION_ISAPI"),
            (37777, "Dahua", "DAHUA_CGI")
        };

        var tasks = new List<Task>();
        for (int i = 1; i < 255; i++)
        {
            string ip = baseIp + i;
            foreach (var probe in portsToProbe)
            {
                tasks.Add(Task.Run(() =>
                {
                    try
                    {
                        using TcpClient client = new();
                        var result = client.BeginConnect(ip, probe.Port, null, null);
                        bool success = result.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(200));
                        if (success && client.Connected)
                        {
                            lock (foundTerminals)
                            {
                                foundTerminals.Add(new DiscoveredTerminal
                                {
                                    IpAddress = ip,
                                    Port = probe.Port,
                                    Manufacturer = probe.Vendor,
                                    Protocol = probe.Protocol
                                });
                            }
                        }
                    }
                    catch { /* Ignore */ }
                }));
            }
        }
        await Task.WhenAll(tasks);
        return foundTerminals;
    }

    private static string GetLocalSubnetBase()
    {
        try
        {
            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus == OperationalStatus.Up &&
                    (ni.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ||
                     ni.NetworkInterfaceType == NetworkInterfaceType.Ethernet))
                {
                    foreach (var ip in ni.GetIPProperties().UnicastAddresses)
                    {
                        if (ip.Address.AddressFamily == AddressFamily.InterNetwork)
                        {
                            string fullIp = ip.Address.ToString();
                            int lastDot = fullIp.LastIndexOf('.');
                            if (lastDot > 0)
                            {
                                return fullIp.Substring(0, lastDot + 1);
                            }
                        }
                    }
                }
            }
        }
        catch { /* Fallback */ }
        return "192.168.1.";
    }
}
