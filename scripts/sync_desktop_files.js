const fs = require('fs');
const path = require('path');

const desktopBase = 'C:/Users/Brenden/source/repos/SalesmanProDesktop';

const files = [
  { src: `${desktopBase}/App.xaml.cs`, dest: 'scripts/App.xaml.cs' },
  { src: `${desktopBase}/Views/MainWindow.xaml.cs`, dest: 'scripts/MainWindow.xaml.cs' },
  { src: `${desktopBase}/Views/SettingsWindow.xaml.cs`, dest: 'scripts/SettingsWindow.xaml.cs' },
  { src: `${desktopBase}/Models/AppSession.cs`, dest: 'scripts/AppSession.cs' },
  { src: `${desktopBase}/Models/AppSettings.cs`, dest: 'scripts/AppSettings.cs' },
  { src: `${desktopBase}/Models/NormalizedPrintPayload.cs`, dest: 'scripts/NormalizedPrintPayload.cs' },
  { src: `${desktopBase}/Models/PrinterConnection.cs`, dest: 'scripts/PrinterConnection.cs' },
  { src: `${desktopBase}/Services/AuthService.cs`, dest: 'scripts/AuthService.cs' },
  { src: `${desktopBase}/Services/DeviceDiscoveryService.cs`, dest: 'scripts/DeviceDiscoveryService.cs' },
  { src: `${desktopBase}/Services/PrintManager.cs`, dest: 'scripts/PrintManager.cs' },
  { src: `${desktopBase}/Services/PrintQueueService.cs`, dest: 'scripts/PrintQueueService.cs' },
  { src: `${desktopBase}/Services/PrinterDiscoveryService.cs`, dest: 'scripts/PrinterDiscoveryService.cs' },
  { src: `${desktopBase}/Services/PrinterProfileService.cs`, dest: 'scripts/PrinterProfileService.cs' },
  { src: `${desktopBase}/Services/PrinterService.cs`, dest: 'scripts/PrinterService.cs' },
  { src: `${desktopBase}/Services/SecurityService.cs`, dest: 'scripts/SecurityService.cs' },
  { src: `${desktopBase}/Services/SettingServices.cs`, dest: 'scripts/SettingServices.cs' }
];

for (const f of files) {
  if (fs.existsSync(f.src)) {
    fs.copyFileSync(f.src, f.dest);
    console.log(`Synced Desktop: ${f.src} -> ${f.dest}`);
  } else {
    console.warn(`File not found: ${f.src}`);
  }
}

