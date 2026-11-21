package site.salesmanpro.android

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.webkit.WebView
import android.widget.Toast
import androidx.fragment.app.FragmentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.salesmanpro.android.data.api.ApiService
import site.salesmanpro.android.data.api.SessionValidationStatus
import site.salesmanpro.android.data.local.OfflineDatabaseHelper
import site.salesmanpro.android.data.models.AppSession
import site.salesmanpro.android.data.preferences.SessionManager
import site.salesmanpro.android.hardware.UnifiedPrinterManager
import site.salesmanpro.android.hardware.bluetooth.BluetoothPrinterService
import site.salesmanpro.android.hardware.biometrics.BiometricAuthManager
import site.salesmanpro.android.hardware.nfc.NfcReaderManager
import site.salesmanpro.android.hardware.voice.NativeVoiceEngine
import site.salesmanpro.android.ui.screens.LoginScreen
import site.salesmanpro.android.ui.screens.MainWebViewScreen
import site.salesmanpro.android.ui.viewmodels.BluetoothViewModel
import site.salesmanpro.android.webbridge.WebAppInterface

class MainActivity : FragmentActivity() {
    private var deepLinkUri by mutableStateOf<Uri?>(null)
    private var filePickerCallback: ((Array<Uri>) -> Unit)? = null
    private var micPermissionCallback: ((Boolean) -> Unit)? = null
    private var cameraPermissionCallback: ((Boolean) -> Unit)? = null
    private var nfcManager: NfcReaderManager? = null
    private var activeWebAppInterface: WebAppInterface? = null
    private var activeNativeVoiceEngine: NativeVoiceEngine? = null
    private var deviceStateReceiver: BroadcastReceiver? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleIntent(intent)

        val sessionManager = SessionManager(this)
        val apiService = ApiService()
        val offlineDb = OfflineDatabaseHelper(this)
        val bluetoothPrinterService = BluetoothPrinterService(this)
        val unifiedPrinterManager = UnifiedPrinterManager(this, sessionManager, bluetoothPrinterService, offlineDb)
        val webAppInterface = WebAppInterface(unifiedPrinterManager, offlineDb)
        val nativeVoiceEngine = NativeVoiceEngine(this) { eventJson ->
            webAppInterface.dispatchNativeVoiceEvent(eventJson)
        }
        webAppInterface.nativeVoiceEngine = nativeVoiceEngine
        activeWebAppInterface = webAppInterface
        activeNativeVoiceEngine = nativeVoiceEngine

        // Phase 14 & 15: Observe screen lock & Battery Saver changes so Selly immediately releases mic
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                when (intent?.action) {
                    Intent.ACTION_SCREEN_OFF -> {
                        nativeVoiceEngine.releaseAllResources()
                        webAppInterface.dispatchAndroidLifecycle("screen_locked")
                    }
                    Intent.ACTION_USER_PRESENT -> webAppInterface.dispatchAndroidLifecycle("screen_unlocked")
                    PowerManager.ACTION_POWER_SAVE_MODE_CHANGED -> {
                        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
                        val isPowerSave = pm?.isPowerSaveMode == true
                        if (isPowerSave) {
                            nativeVoiceEngine.releaseAllResources()
                        }
                        webAppInterface.dispatchAndroidLifecycle(
                            if (isPowerSave) "battery_saver_on" else "battery_saver_off"
                        )
                    }
                }
            }
        }
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_USER_PRESENT)
            addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(receiver, filter)
        }
        deviceStateReceiver = receiver

        val biometricManager = BiometricAuthManager(this)
        val nfc = NfcReaderManager(this)
        nfcManager = nfc

        nfc.onTagScannedListener = { cardUid ->
            webAppInterface.dispatchNfcScanned(cardUid)
        }

        webAppInterface.onStartNfc = {
            nfc.startListening()
        }

        webAppInterface.onStopNfc = {
            nfc.stopListening()
        }

        webAppInterface.onTriggerBiometric = { title, subtitle ->
            if (biometricManager.canAuthenticate()) {
                biometricManager.promptBiometricAuth(
                    title = title,
                    subtitle = subtitle,
                    onSuccess = {
                        webAppInterface.dispatchBiometricResult(true)
                    },
                    onError = { _, err ->
                        webAppInterface.dispatchBiometricResult(false, err.toString())
                    },
                    onFailed = {
                        webAppInterface.dispatchBiometricResult(false, "Biometric verification failed")
                    }
                )
            } else {
                webAppInterface.dispatchBiometricResult(
                    false,
                    "Biometric authentication not enrolled or unavailable"
                )
            }
        }

        val bluetoothViewModel = BluetoothViewModel()

        WebView.setWebContentsDebuggingEnabled(false)

        setContent {
            var currentSession by remember { mutableStateOf<AppSession?>(sessionManager.getSession()) }
            webAppInterface.onLogout = {
                nativeVoiceEngine.releaseAllResources()
                sessionManager.clearSession()
                currentSession = null
            }
            var isCheckingSession by remember { mutableStateOf(currentSession != null) }
            var showScanner by remember { mutableStateOf(false) }

            val context = LocalContext.current

            // Handle incoming deep link from Google OAuth or central handover
            LaunchedEffect(deepLinkUri) {
                val uri = deepLinkUri ?: return@LaunchedEffect
                if (uri.scheme == "salesmanpro" && uri.host == "callback") {
                    val token = uri.getQueryParameter("token")
                    val destination = uri.getQueryParameter("destination")
                    if (!token.isNullOrEmpty()) {
                        isCheckingSession = true
                        val exchangeResult = apiService.exchangeHandoverToken(token)
                        exchangeResult.onSuccess { session ->
                            val finalSession = if (!destination.isNullOrEmpty()) {
                                session.copy(destination = destination)
                            } else {
                                session
                            }
                            sessionManager.saveSession(finalSession)
                            currentSession = finalSession
                            Toast.makeText(context, "Welcome, ${finalSession.user.name}", Toast.LENGTH_SHORT).show()
                        }.onFailure { err ->
                            Toast.makeText(context, "Sign-in failed: ${err.message}", Toast.LENGTH_LONG).show()
                        }
                        isCheckingSession = false
                        deepLinkUri = null
                    }
                }
            }

            // Validate existing session on launch (preserving offline session when network is unreachable)
            LaunchedEffect(Unit) {
                if (deepLinkUri == null) {
                    currentSession?.let { session ->
                        val status = apiService.validateSessionStatus(
                            token = session.token,
                            companyId = session.company.id,
                            storeId = session.activeStoreId,
                            deviceId = session.device.deviceId
                        )
                        when (status) {
                            is SessionValidationStatus.Valid -> {
                                val refreshed = status.session
                                val merged = if (session.destination != null && refreshed.destination == null) {
                                    refreshed.copy(destination = session.destination)
                                } else {
                                    refreshed
                                }
                                sessionManager.saveSession(merged)
                                currentSession = merged
                            }
                            is SessionValidationStatus.Unauthorized -> {
                                // Definitive 401/403 (token expired or device revoked by manager)
                                sessionManager.clearSession()
                                currentSession = null
                                Toast.makeText(context, status.reason, Toast.LENGTH_LONG).show()
                            }
                            is SessionValidationStatus.OfflineUnreachable -> {
                                // Offline or transient network drop: preserve session if offline grant is still valid
                                if (session.isOfflineGrantValid()) {
                                    currentSession = session
                                    Toast.makeText(
                                        context,
                                        "Offline mode active — Workspace opened from local store.",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                } else {
                                    sessionManager.clearSession()
                                    currentSession = null
                                    Toast.makeText(
                                        context,
                                        "Offline authorization grant expired. Please connect to the internet to renew.",
                                        Toast.LENGTH_LONG
                                    ).show()
                                }
                            }
                        }
                        isCheckingSession = false
                    }
                }
            }

            val permissionLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestMultiplePermissions()
            ) { permissions ->
                val isConnectGranted = permissions[Manifest.permission.BLUETOOTH_CONNECT] == true
                if (isConnectGranted) {
                    bluetoothViewModel.fetchPairedDevices(context)
                }
            }

            // Phase 14: Never eagerly request RECORD_AUDIO on app launch.
            // Microphone permission is requested ONLY when the user explicitly activates voice.
            LaunchedEffect(Unit) {
                val neededPermissions = mutableListOf(Manifest.permission.CAMERA)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    neededPermissions.add(Manifest.permission.BLUETOOTH_CONNECT)
                    neededPermissions.add(Manifest.permission.BLUETOOTH_SCAN)
                } else {
                    neededPermissions.add(Manifest.permission.ACCESS_FINE_LOCATION)
                }
                permissionLauncher.launch(neededPermissions.toTypedArray())
            }

            val micPermissionLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestPermission()
            ) { granted ->
                micPermissionCallback?.invoke(granted)
                micPermissionCallback = null
            }

            val cameraPermissionLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestPermission()
            ) { granted ->
                cameraPermissionCallback?.invoke(granted)
                cameraPermissionCallback = null
            }

            LaunchedEffect(webAppInterface) {
                webAppInterface.onRequestCameraPermission = {
                    val hasCam = androidx.core.content.ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.CAMERA
                    ) == android.content.pm.PackageManager.PERMISSION_GRANTED
                    if (!hasCam) {
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                }
            }

            val filePickerLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.OpenMultipleDocuments()
            ) { uris ->
                filePickerCallback?.invoke(uris.toTypedArray())
                filePickerCallback = null
            }

            if (isCheckingSession) {
                // Splash loading screen
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(Color(0xFF0F172A)),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator(color = Color(0xFF38BDF8))
                        Spacer(Modifier.height(16.dp))
                        Text("Opening SalesmanPro Workspace...", color = Color.White, fontSize = 14.sp)
                    }
                }
            } else if (currentSession == null) {
                // Native Direct Login
                LoginScreen(
                    sessionManager = sessionManager,
                    apiService = apiService,
                    onLoginSuccess = { session ->
                        currentSession = session
                    }
                )
            } else {
                // Authenticated Session -> Load Role-Specific Authorized Workspace
                val session = currentSession!!
                val slug = session.company.slug?.ifEmpty { "admin" } ?: "admin"
                val storeId = session.activeStoreId
                val deviceId = session.device.deviceId

                val roleDestination = session.destination?.ifEmpty { null }
                val targetPath = if (!roleDestination.isNullOrEmpty()) {
                    roleDestination
                } else if (session.user.role == "STAFF" || session.user.role == "CASHIER") {
                    "/admin/$slug/storepos?storeId=$storeId&deviceId=$deviceId"
                } else if (session.user.role == "SUPER_ADMIN") {
                    "/super-admin"
                } else if (session.user.role == "AGENT") {
                    "/agents"
                } else {
                    "/admin/$slug"
                }

                val fullUrl = if (targetPath.startsWith("http")) targetPath else "https://salesmanpro.store$targetPath"
                val encodedTarget = java.net.URLEncoder.encode(fullUrl, "UTF-8")
                val tokenToUse = session.handoverToken?.ifEmpty { null } ?: session.token
                val finalWebUrl = "https://salesmanpro.store/api/auth/handover?token=$tokenToUse&target=$encodedTarget&platform=ANDROID"

                Box(modifier = Modifier.fillMaxSize()) {
                    MainWebViewScreen(
                        url = finalWebUrl,
                        directFallbackUrl = fullUrl,
                        webInterface = webAppInterface,
                        microphoneEnabled = sessionManager.isMicrophoneEnabled(),
                        onToggleMicrophone = { enabled ->
                            sessionManager.setMicrophoneEnabled(enabled)
                            if (!enabled) {
                                nativeVoiceEngine.releaseAllResources()
                                webAppInterface.dispatchAndroidLifecycle("mic_revoked")
                            } else {
                                webAppInterface.dispatchAndroidLifecycle("mic_enabled")
                            }
                        },
                        onRequestMicrophonePermission = { callback ->
                            micPermissionCallback = callback
                            micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        },
                        onRequestCameraPermission = { callback ->
                            cameraPermissionCallback = callback
                            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                        },
                        onOpenAppSettings = {
                            val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                                data = Uri.fromParts("package", packageName, null)
                            }
                            startActivity(intent)
                        },
                        onPickFiles = { mimeTypes, callback ->
                            filePickerCallback = callback
                            filePickerLauncher.launch(mimeTypes)
                        }
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onPause() {
        super.onPause()
        nfcManager?.stopListening()
        // Phase 14 & 15: Respect Android 14-16 background mic restrictions — release mic immediately on background
        activeNativeVoiceEngine?.releaseAllResources()
        activeWebAppInterface?.dispatchAndroidLifecycle("backgrounded")
    }

    override fun onResume() {
        super.onResume()
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        if (pm?.isPowerSaveMode == true) {
            activeNativeVoiceEngine?.releaseAllResources()
            activeWebAppInterface?.dispatchAndroidLifecycle("battery_saver_on")
        } else {
            activeWebAppInterface?.dispatchAndroidLifecycle("foregrounded")
        }
    }

    override fun onDestroy() {
        activeNativeVoiceEngine?.shutdown()
        activeNativeVoiceEngine = null
        deviceStateReceiver?.let {
            try {
                unregisterReceiver(it)
            } catch (_: Exception) {}
        }
        deviceStateReceiver = null
        super.onDestroy()
    }

    private fun handleIntent(intent: Intent?) {
        if (intent?.action == Intent.ACTION_VIEW && intent.data != null) {
            deepLinkUri = intent.data
        }
        val simulatedVoice = intent?.getStringExtra("SIMULATE_VOICE_UTTERANCE")
        if (!simulatedVoice.isNullOrBlank()) {
            activeNativeVoiceEngine?.simulateUtteranceForTest(simulatedVoice)
        }
    }
}
