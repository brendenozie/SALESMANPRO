const fs = require('fs');
const path = require('path');

const androidBase = 'C:/Users/Brenden/AndroidStudioProjects/Salesmanpro/app/src/main/java/site/salesmanpro/android';

const files = [
  { src: `${androidBase}/MainActivity.kt`, dest: 'scripts/MainActivity.kt' },
  { src: `${androidBase}/data/api/ApiService.kt`, dest: 'scripts/ApiService.kt' },
  { src: `${androidBase}/data/local/OfflineDatabaseHelper.kt`, dest: 'scripts/OfflineDatabaseHelper.kt' },
  { src: `${androidBase}/data/models/AppSession.kt`, dest: 'scripts/AppSession.kt' },
  { src: `${androidBase}/data/models/NormalizedPrintPayload.kt`, dest: 'scripts/NormalizedPrintPayload.kt' },
  { src: `${androidBase}/data/preferences/SessionManager.kt`, dest: 'scripts/SessionManager.kt' },
  { src: `${androidBase}/hardware/UnifiedPrinterManager.kt`, dest: 'scripts/UnifiedPrinterManager.kt' },
  { src: `${androidBase}/hardware/bluetooth/BluetoothPrinterService.kt`, dest: 'scripts/BluetoothPrinterService.kt' },
  { src: `${androidBase}/hardware/biometrics/BiometricAuthManager.kt`, dest: 'scripts/BiometricAuthManager.kt' },
  { src: `${androidBase}/hardware/nfc/NfcReaderManager.kt`, dest: 'scripts/NfcReaderManager.kt' },
  { src: `${androidBase}/ui/components/BluetoothScannerDialog.kt`, dest: 'scripts/BluetoothScannerDialog.kt' },
  { src: `${androidBase}/ui/screens/LoginScreen.kt`, dest: 'scripts/LoginScreen.kt' },
  { src: `${androidBase}/ui/screens/MainWebViewScreen.kt`, dest: 'scripts/MainWebViewScreen.kt' },
  { src: `${androidBase}/webbridge/WebAppInterface.kt`, dest: 'scripts/WebAppInterface.kt' }
];

for (const f of files) {
  if (fs.existsSync(f.src)) {
    fs.copyFileSync(f.src, f.dest);
    console.log(`Synced Android: ${f.src} -> ${f.dest}`);
  } else {
    console.warn(`File not found: ${f.src}`);
  }
}
