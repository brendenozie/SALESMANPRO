package site.salesmanpro.android.hardware.voice

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.AutomaticGainControl
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import androidx.core.content.ContextCompat
import com.google.gson.Gson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Phase 15 — Authoritative Native Android Voice Activation, Local VAD Wake-Word & TTS Engine.
 *
 * Architecture:
 * 1. Stage 1 (Local On-Device Acoustic VAD Standby via AudioRecord 16kHz Mono PCM-16):
 *    - Analyzes 32ms frames (512 samples) locally in memory using RMS energy, adaptive ambient
 *      noise floor, Zero-Crossing Rate (ZCR), and Goertzel speech-band spectral ratio (300-3400 Hz).
 *    - Attaches hardware AcousticEchoCanceler, NoiseSuppressor, and AutomaticGainControl when available.
 *    - Zero continuous cloud streaming, zero audio file storage.
 * 2. Stage 2 (Short-Burst Phrase Verification & Command Capture via Android SpeechRecognizer):
 *    - Only triggered when Stage 1 detects sustained human speech onset (>= 5 consecutive frames, ~160ms)
 *      or when the user taps Push-to-Talk.
 *    - Enforces a minimum 2,200ms cooldown between Stage 2 verifications and a 3-strike error circuit
 *      breaker so the Android microphone indicator NEVER blinks in a rapid open/close loop.
 * 3. Stage 3 (Native Android TextToSpeech with AudioFocus & Echo Guard):
 *    - Suspends all microphone capture before speaking so Selly never hears its own response.
 *    - Acquires AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK and enforces a 400ms post-speech echo tail guard.
 */
class NativeVoiceEngine(
    private val context: Context,
    private val onDispatchEventToWeb: (eventJson: String) -> Unit
) {
    private val gson = Gson()
    private val mainScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val vadScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    private var audioFocusRequest: AudioFocusRequest? = null

    // Single-instance locks & telemetry counters
    private val isStandbyWanted = AtomicBoolean(false)
    private val isStandbyVadRunning = AtomicBoolean(false)
    private val isWakeVerifyRunning = AtomicBoolean(false)
    private val isCommandCaptureRunning = AtomicBoolean(false)
    private val isTtsSpeaking = AtomicBoolean(false)
    private val activeAudioSessionCount = AtomicInteger(0)
    private val activeListenerCount = AtomicInteger(0)

    private var vadJob: Job? = null
    private var audioRecord: AudioRecord? = null
    private var echoCanceler: AcousticEchoCanceler? = null
    private var noiseSuppressor: NoiseSuppressor? = null
    private var autoGainControl: AutomaticGainControl? = null

    private var speechRecognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var ttsInitialized = false

    // Configuration
    @Volatile private var mascotName: String = "selly"
    @Volatile private var languageCode: String = "en-US"
    @Volatile private var sensitivity: Double = 0.6
    @Volatile private var activeMicSessionId: String? = null
    @Volatile private var activeCorrelationId: String = "vact_init"
    @Volatile private var lastError: String? = null

    // Anti-loop & VAD state
    @Volatile private var noiseFloor: Double = 0.008
    @Volatile private var vadFramesProcessed: Long = 0
    @Volatile private var lastVerifyEndedAtMs: Long = 0
    @Volatile private var lastTtsEndedAtMs: Long = 0
    @Volatile private var consecutiveRecognizerErrors: Int = 0

    init {
        initTextToSpeech()
    }

    private fun initTextToSpeech() {
        mainScope.launch {
            try {
                tts = TextToSpeech(context.applicationContext) { status ->
                    if (status == TextToSpeech.SUCCESS) {
                        ttsInitialized = true
                        tts?.language = Locale.US
                        setupTtsListener()
                        Log.d(TAG, "Native Android TextToSpeech initialized successfully")
                    } else {
                        ttsInitialized = false
                        Log.w(TAG, "Native Android TextToSpeech initialization failed: status=$status")
                    }
                }
            } catch (e: Exception) {
                ttsInitialized = false
                Log.e(TAG, "Failed to create TextToSpeech", e)
            }
        }
    }

    private fun setupTtsListener() {
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {
                isTtsSpeaking.set(true)
                dispatchVoiceEvent(
                    mapOf(
                        "type" to "TTS_STARTED",
                        "utteranceId" to (utteranceId ?: ""),
                        "correlationId" to activeCorrelationId,
                        "engine" to "ANDROID_NATIVE_TTS"
                    )
                )
            }

            override fun onDone(utteranceId: String?) {
                isTtsSpeaking.set(false)
                lastTtsEndedAtMs = System.currentTimeMillis()
                abandonAudioFocus()
                mainScope.launch {
                    // 400ms acoustic echo tail guard before allowing mic standby to resume
                    delay(400)
                    dispatchVoiceEvent(
                        mapOf(
                            "type" to "TTS_FINISHED",
                            "utteranceId" to (utteranceId ?: ""),
                            "correlationId" to activeCorrelationId,
                            "engine" to "ANDROID_NATIVE_TTS"
                        )
                    )
                }
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                handleTtsError(utteranceId, "Native TTS playback error")
            }

            override fun onError(utteranceId: String?, errorCode: Int) {
                handleTtsError(utteranceId, "Native TTS error code $errorCode")
            }
        })
    }

    private fun handleTtsError(utteranceId: String?, reason: String) {
        isTtsSpeaking.set(false)
        lastTtsEndedAtMs = System.currentTimeMillis()
        lastError = reason
        abandonAudioFocus()
        dispatchVoiceEvent(
            mapOf(
                "type" to "TTS_ERROR",
                "utteranceId" to (utteranceId ?: ""),
                "error" to reason,
                "correlationId" to activeCorrelationId
            )
        )
    }

    fun hasRecordAudioPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    /**
     * Starts Stage 1 Local On-Device Acoustic VAD Standby (16kHz Mono PCM-16).
     * Never streams audio to the cloud; only opens Stage 2 SpeechRecognizer on verified human speech onset.
     */
    fun startWakeWordStandby(
        name: String = "Selly",
        lang: String = "en-US",
        wakeSensitivity: Double = 0.6
    ): Boolean {
        if (!hasRecordAudioPermission()) {
            lastError = "RECORD_AUDIO permission not granted"
            dispatchVoiceEvent(
                mapOf(
                    "type" to "PERMISSION_REQUIRED",
                    "error" to lastError
                )
            )
            return false
        }

        mascotName = name.trim().lowercase().ifEmpty { "selly" }
        languageCode = lang.ifEmpty { "en-US" }
        sensitivity = max(0.1, min(1.0, wakeSensitivity))
        isStandbyWanted.set(true)
        consecutiveRecognizerErrors = 0

        if (isStandbyVadRunning.get() || isWakeVerifyRunning.get() || isCommandCaptureRunning.get() || isTtsSpeaking.get()) {
            return true
        }

        return launchStage1LocalVadLoop()
    }

    private fun launchStage1LocalVadLoop(): Boolean {
        if (!isStandbyWanted.get() || !hasRecordAudioPermission()) return false
        if (isStandbyVadRunning.get() || isCommandCaptureRunning.get() || isTtsSpeaking.get()) return true

        stopAudioRecordInternal()
        val sampleRate = 16000
        val frameSamples = 512 // 32ms at 16kHz
        val minBuf = AudioRecord.getMinBufferSize(
            sampleRate,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        )
        if (minBuf == AudioRecord.ERROR || minBuf == AudioRecord.ERROR_BAD_VALUE) {
            lastError = "AudioRecord hardware unavailable"
            dispatchVoiceEvent(mapOf("type" to "DEVICE_UNAVAILABLE", "error" to lastError))
            return false
        }

        return try {
            val record = AudioRecord(
                MediaRecorder.AudioSource.VOICE_RECOGNITION,
                sampleRate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                max(minBuf, frameSamples * 8)
            )
            if (record.state != AudioRecord.STATE_INITIALIZED) {
                record.release()
                lastError = "AudioRecord failed to initialize"
                dispatchVoiceEvent(mapOf("type" to "DEVICE_UNAVAILABLE", "error" to lastError))
                return false
            }

            attachHardwareAudioEffects(record.audioSessionId)
            record.startRecording()
            audioRecord = record
            isStandbyVadRunning.set(true)
            activeAudioSessionCount.set(1)
            activeListenerCount.set(1)
            val sessionId = "and_vad_${System.currentTimeMillis()}"
            activeMicSessionId = sessionId

            dispatchVoiceEvent(
                mapOf(
                    "type" to "STANDBY_STARTED",
                    "engine" to "ANDROID_NATIVE_AUDIORECORD_VAD",
                    "micSessionId" to sessionId
                )
            )

            vadJob = vadScope.launch {
                val pcmBuffer = ShortArray(frameSamples)
                val floatBuffer = FloatArray(frameSamples)
                var consecutiveSpeechFrames = 0

                while (isActive && isStandbyWanted.get() && isStandbyVadRunning.get()) {
                    // Enforce post-TTS echo tail and post-verification cooldown
                    val now = System.currentTimeMillis()
                    if (isTtsSpeaking.get() || now - lastTtsEndedAtMs < 450) {
                        delay(60)
                        continue
                    }

                    val readCount = try {
                        record.read(pcmBuffer, 0, frameSamples)
                    } catch (e: Exception) {
                        -1
                    }
                    if (readCount <= 0) {
                        delay(32)
                        continue
                    }

                    vadFramesProcessed++
                    var sumSq = 0.0
                    var zeroCrossings = 0
                    var prev = pcmBuffer[0] / 32768.0f
                    for (i in 0 until readCount) {
                        val s = pcmBuffer[i] / 32768.0f
                        floatBuffer[i] = s
                        sumSq += (s * s)
                        if (i > 0 && ((s >= 0f && prev < 0f) || (s < 0f && prev >= 0f))) {
                            zeroCrossings++
                        }
                        prev = s
                    }

                    val rms = sqrt(sumSq / readCount)
                    val zcr = zeroCrossings.toDouble() / readCount

                    // Goertzel speech-band power (300-3400 Hz) vs rumble/hiss
                    val speechPower =
                        goertzelPower(floatBuffer, readCount, 400.0, sampleRate) +
                        goertzelPower(floatBuffer, readCount, 800.0, sampleRate) +
                        goertzelPower(floatBuffer, readCount, 1300.0, sampleRate) +
                        goertzelPower(floatBuffer, readCount, 2200.0, sampleRate) +
                        goertzelPower(floatBuffer, readCount, 3000.0, sampleRate)
                    val nonSpeechPower =
                        goertzelPower(floatBuffer, readCount, 80.0, sampleRate) +
                        goertzelPower(floatBuffer, readCount, 150.0, sampleRate) +
                        goertzelPower(floatBuffer, readCount, 5200.0, sampleRate)
                    val speechBandRatio = speechPower / (speechPower + nonSpeechPower + 1e-12)

                    val snrMultiplier = 4.0 - sensitivity * 2.5
                    val minAbsRms = 0.012 + (1.0 - sensitivity) * 0.015
                    val dynamicThreshold = max(minAbsRms, noiseFloor * snrMultiplier)

                    val isSpeechFrame =
                        rms >= dynamicThreshold &&
                        zcr in 0.015..0.42 &&
                        speechBandRatio >= 0.42

                    if (isSpeechFrame) {
                        consecutiveSpeechFrames++
                    } else {
                        consecutiveSpeechFrames = max(0, consecutiveSpeechFrames - 1)
                        noiseFloor = max(0.003, min(0.15, noiseFloor * 0.96 + rms * 0.04))
                    }

                    // Require >= 5 consecutive speech frames (~160ms) AND a 2,200ms cooldown since last verification
                    val cooldownReady = (now - lastVerifyEndedAtMs) >= MIN_VERIFY_COOLDOWN_MS
                    if (consecutiveSpeechFrames >= 5 && cooldownReady && consecutiveRecognizerErrors < MAX_CONSECUTIVE_RECOGNIZER_ERRORS) {
                        consecutiveSpeechFrames = 0
                        // Release AudioRecord before starting Stage 2 SpeechRecognizer so only 1 mic consumer exists
                        stopAudioRecordInternal()
                        mainScope.launch {
                            startStage2WakePhraseVerification()
                        }
                        break
                    }
                }
            }
            true
        } catch (e: SecurityException) {
            lastError = "Microphone security permission denied"
            dispatchVoiceEvent(mapOf("type" to "PERMISSION_REQUIRED", "error" to lastError))
            false
        } catch (e: Exception) {
            Log.e(TAG, "Failed to start Stage 1 AudioRecord VAD", e)
            lastError = e.message ?: "Failed to initialize local AudioRecord VAD"
            false
        }
    }

    private fun attachHardwareAudioEffects(audioSessionId: Int) {
        try {
            if (AcousticEchoCanceler.isAvailable()) {
                echoCanceler = AcousticEchoCanceler.create(audioSessionId)?.apply { enabled = true }
            }
            if (NoiseSuppressor.isAvailable()) {
                noiseSuppressor = NoiseSuppressor.create(audioSessionId)?.apply { enabled = true }
            }
            if (AutomaticGainControl.isAvailable()) {
                autoGainControl = AutomaticGainControl.create(audioSessionId)?.apply { enabled = true }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Optional hardware audio effects unavailable: ${e.message}")
        }
    }

    private fun stopAudioRecordInternal() {
        isStandbyVadRunning.set(false)
        vadJob?.cancel()
        vadJob = null
        try {
            echoCanceler?.release()
        } catch (_: Exception) {}
        echoCanceler = null
        try {
            noiseSuppressor?.release()
        } catch (_: Exception) {}
        noiseSuppressor = null
        try {
            autoGainControl?.release()
        } catch (_: Exception) {}
        autoGainControl = null

        val rec = audioRecord
        audioRecord = null
        if (rec != null) {
            try {
                if (rec.recordingState == AudioRecord.RECORDSTATE_RECORDING) {
                    rec.stop()
                }
            } catch (_: Exception) {}
            try {
                rec.release()
            } catch (_: Exception) {}
        }
        if (!isWakeVerifyRunning.get() && !isCommandCaptureRunning.get()) {
            activeAudioSessionCount.set(0)
            activeListenerCount.set(0)
            activeMicSessionId = null
        }
    }

    /**
     * Stage 2 — Short-burst single-utterance wake-phrase verification via native Android SpeechRecognizer.
     * Runs ONLY after Stage 1 local AudioRecord VAD detects human speech onset.
     */
    private fun startStage2WakePhraseVerification() {
        if (!isStandbyWanted.get() || isCommandCaptureRunning.get() || isTtsSpeaking.get()) return
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            // Device lacks Google/System RecognitionService — keep Stage 1 running without crashing
            consecutiveRecognizerErrors = MAX_CONSECUTIVE_RECOGNIZER_ERRORS
            lastError = "Android SpeechRecognizer service unavailable on this device"
            dispatchVoiceEvent(
                mapOf(
                    "type" to "RECOGNIZER_UNAVAILABLE",
                    "error" to lastError
                )
            )
            return
        }

        stopSpeechRecognizerInternal()
        isWakeVerifyRunning.set(true)
        activeAudioSessionCount.set(1)
        activeListenerCount.set(1)

        try {
            val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
            speechRecognizer = recognizer
            var matchedInBurst = false

            recognizer.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}

                override fun onEndOfSpeech() {}

                override fun onPartialResults(partialResults: Bundle?) {
                    val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val top = matches?.firstOrNull()?.trim().orEmpty()
                    if (top.isNotEmpty() && !matchedInBurst) {
                        dispatchVoiceEvent(
                            mapOf(
                                "type" to "PARTIAL_TRANSCRIPT",
                                "transcript" to top,
                                "mode" to "WAKE_VERIFY"
                            )
                        )
                        val eval = evaluateWakeWordNative(top, mascotName, sensitivity)
                        if (eval.matched && eval.commandSnippet.isEmpty()) {
                            // Matched "Hey Selly" on partial result — wait briefly for final or activate
                        }
                    }
                }

                override fun onResults(results: Bundle?) {
                    consecutiveRecognizerErrors = 0
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val top = matches?.firstOrNull()?.trim().orEmpty()
                    isWakeVerifyRunning.set(false)
                    lastVerifyEndedAtMs = System.currentTimeMillis()
                    stopSpeechRecognizerInternal()

                    if (top.isNotEmpty()) {
                        val eval = evaluateWakeWordNative(top, mascotName, sensitivity)
                        if (eval.matched) {
                            matchedInBurst = true
                            triggerWakeWordActivation(eval)
                            return
                        }
                    }

                    // Not a wake phrase -> return cleanly to Stage 1 local AudioRecord VAD standby
                    if (isStandbyWanted.get() && !isCommandCaptureRunning.get() && !isTtsSpeaking.get()) {
                        mainScope.launch {
                            delay(600)
                            launchStage1LocalVadLoop()
                        }
                    }
                }

                override fun onError(error: Int) {
                    isWakeVerifyRunning.set(false)
                    lastVerifyEndedAtMs = System.currentTimeMillis()
                    stopSpeechRecognizerInternal()

                    // ERROR_NO_MATCH (7) and ERROR_SPEECH_TIMEOUT (6) are normal non-wake ambient sounds
                    if (error != SpeechRecognizer.ERROR_NO_MATCH && error != SpeechRecognizer.ERROR_SPEECH_TIMEOUT) {
                        consecutiveRecognizerErrors++
                        lastError = mapSpeechError(error)
                    }

                    if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                        isStandbyWanted.set(false)
                        dispatchVoiceEvent(
                            mapOf(
                                "type" to "PERMISSION_REQUIRED",
                                "error" to "Microphone permission revoked"
                            )
                        )
                        return
                    }

                    // Resume Stage 1 local AudioRecord VAD after backoff (never loop SpeechRecognizer!)
                    if (isStandbyWanted.get() && !isCommandCaptureRunning.get() && !isTtsSpeaking.get()) {
                        mainScope.launch {
                            delay(1200)
                            launchStage1LocalVadLoop()
                        }
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageCode)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1000L)
            }
            recognizer.startListening(intent)
        } catch (e: Exception) {
            isWakeVerifyRunning.set(false)
            lastVerifyEndedAtMs = System.currentTimeMillis()
            consecutiveRecognizerErrors++
            stopSpeechRecognizerInternal()
            if (isStandbyWanted.get()) {
                mainScope.launch {
                    delay(1500)
                    launchStage1LocalVadLoop()
                }
            }
        }
    }

    private fun triggerWakeWordActivation(eval: NativeWakeEvalResult) {
        val corrId = "vact_${System.currentTimeMillis()}_${UUID.randomUUID().toString().substring(0, 6)}"
        activeCorrelationId = corrId
        playActivationTone()
        dispatchVoiceEvent(
            mapOf(
                "type" to "WAKE_WORD_DETECTED",
                "phraseMatched" to eval.phraseMatched,
                "commandSnippet" to eval.commandSnippet,
                "confidence" to eval.confidence,
                "correlationId" to corrId,
                "micSessionId" to (activeMicSessionId ?: "and_wake_$corrId")
            )
        )
    }

    /**
     * Starts active command capture (ACTIVE_LISTENING) via native Android SpeechRecognizer.
     */
    fun startCommandCapture(lang: String = "en-US", correlationId: String? = null): Boolean {
        if (!hasRecordAudioPermission()) {
            lastError = "RECORD_AUDIO permission not granted"
            dispatchVoiceEvent(mapOf("type" to "PERMISSION_REQUIRED", "error" to lastError))
            return false
        }

        if (!correlationId.isNullOrBlank()) {
            activeCorrelationId = correlationId
        } else {
            activeCorrelationId = "vact_${System.currentTimeMillis()}"
        }
        languageCode = lang.ifEmpty { "en-US" }

        // Stop Stage 1 VAD and any active TTS before opening command capture
        stopAudioRecordInternal()
        stopSpeaking()
        stopSpeechRecognizerInternal()

        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            lastError = "Android SpeechRecognizer service is unavailable on this device"
            dispatchVoiceEvent(
                mapOf(
                    "type" to "RECOGNITION_ERROR",
                    "error" to lastError,
                    "code" to "recognizer-unavailable",
                    "correlationId" to activeCorrelationId
                )
            )
            return false
        }

        mainScope.launch {
            try {
                val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
                speechRecognizer = recognizer
                isCommandCaptureRunning.set(true)
                activeAudioSessionCount.set(1)
                activeListenerCount.set(1)
                val sessionId = "and_cmd_${System.currentTimeMillis()}"
                activeMicSessionId = sessionId

                recognizer.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        dispatchVoiceEvent(
                            mapOf(
                                "type" to "COMMAND_CAPTURE_STARTED",
                                "micSessionId" to sessionId,
                                "correlationId" to activeCorrelationId
                            )
                        )
                    }

                    override fun onBeginningOfSpeech() {
                        dispatchVoiceEvent(
                            mapOf(
                                "type" to "SPEECH_ACTIVITY",
                                "audioLevel" to 0.75,
                                "correlationId" to activeCorrelationId
                            )
                        )
                    }

                    override fun onRmsChanged(rmsdB: Float) {
                        val normalized = max(0f, min(1f, (rmsdB + 2f) / 12f))
                        dispatchVoiceEvent(
                            mapOf(
                                "type" to "AUDIO_LEVEL",
                                "audioLevel" to normalized
                            )
                        )
                    }

                    override fun onBufferReceived(buffer: ByteArray?) {}

                    override fun onEndOfSpeech() {
                        dispatchVoiceEvent(
                            mapOf(
                                "type" to "TRANSCRIBING_STARTED",
                                "correlationId" to activeCorrelationId
                            )
                        )
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val partial = matches?.firstOrNull()?.trim().orEmpty()
                        if (partial.isNotEmpty()) {
                            dispatchVoiceEvent(
                                mapOf(
                                    "type" to "PARTIAL_TRANSCRIPT",
                                    "transcript" to partial,
                                    "mode" to "COMMAND_CAPTURE",
                                    "correlationId" to activeCorrelationId
                                )
                            )
                        }
                    }

                    override fun onResults(results: Bundle?) {
                        isCommandCaptureRunning.set(false)
                        consecutiveRecognizerErrors = 0
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val finalTranscript = matches?.firstOrNull()?.trim().orEmpty()
                        stopSpeechRecognizerInternal()

                        if (finalTranscript.isNotEmpty()) {
                            dispatchVoiceEvent(
                                mapOf(
                                    "type" to "FINAL_TRANSCRIPT",
                                    "transcript" to finalTranscript,
                                    "correlationId" to activeCorrelationId,
                                    "micSessionId" to sessionId
                                )
                            )
                        } else {
                            dispatchVoiceEvent(
                                mapOf(
                                    "type" to "RECOGNITION_ERROR",
                                    "code" to "no-speech",
                                    "error" to "No speech was heard. Tap the microphone or say 'Hey Selly' to try again.",
                                    "correlationId" to activeCorrelationId
                                )
                            )
                        }
                    }

                    override fun onError(error: Int) {
                        isCommandCaptureRunning.set(false)
                        val errMsg = mapSpeechError(error)
                        lastError = errMsg
                        stopSpeechRecognizerInternal()
                        dispatchVoiceEvent(
                            mapOf(
                                "type" to "RECOGNITION_ERROR",
                                "code" to mapSpeechErrorCode(error),
                                "error" to errMsg,
                                "correlationId" to activeCorrelationId
                            )
                        )
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageCode)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L)
                    putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1400L)
                }
                recognizer.startListening(intent)
            } catch (e: Exception) {
                isCommandCaptureRunning.set(false)
                lastError = e.message ?: "Failed to start native command capture"
                stopSpeechRecognizerInternal()
                dispatchVoiceEvent(
                    mapOf(
                        "type" to "RECOGNITION_ERROR",
                        "code" to "recognizer-start-failed",
                        "error" to lastError,
                        "correlationId" to activeCorrelationId
                    )
                )
            }
        }
        return true
    }

    fun stopCommandCapture() {
        isCommandCaptureRunning.set(false)
        mainScope.launch {
            stopSpeechRecognizerInternal()
        }
    }

    fun stopWakeWordStandby() {
        isStandbyWanted.set(false)
        isWakeVerifyRunning.set(false)
        stopAudioRecordInternal()
        mainScope.launch {
            stopSpeechRecognizerInternal()
            dispatchVoiceEvent(mapOf("type" to "STANDBY_STOPPED"))
        }
    }

    private fun stopSpeechRecognizerInternal() {
        val rec = speechRecognizer
        speechRecognizer = null
        if (rec != null) {
            try {
                rec.stopListening()
            } catch (_: Exception) {}
            try {
                rec.cancel()
            } catch (_: Exception) {}
            try {
                rec.destroy()
            } catch (_: Exception) {}
        }
        if (!isStandbyVadRunning.get()) {
            activeAudioSessionCount.set(0)
            activeListenerCount.set(0)
            activeMicSessionId = null
        }
    }

    /**
     * Speaks a response aloud using native Android TextToSpeech with transient AudioFocus
     * and full microphone capture suspension (echo prevention).
     */
    fun speak(text: String, lang: String = "en-US", rate: Float = 1.0f, pitch: Float = 1.0f): Boolean {
        val cleaned = text.trim()
        if (cleaned.isEmpty()) return false

        // Suspend any active mic capture immediately so Selly never hears its own TTS response
        stopAudioRecordInternal()
        mainScope.launch {
            stopSpeechRecognizerInternal()
        }

        if (!ttsInitialized || tts == null) {
            lastError = "Native Android TextToSpeech engine not ready"
            dispatchVoiceEvent(
                mapOf(
                    "type" to "TTS_ERROR",
                    "error" to lastError,
                    "correlationId" to activeCorrelationId
                )
            )
            return false
        }

        mainScope.launch {
            try {
                requestAudioFocus()
                val locale = when {
                    lang.startsWith("sw", ignoreCase = true) -> Locale("sw", "KE")
                    lang.equals("en-KE", ignoreCase = true) -> Locale("en", "KE")
                    else -> Locale.US
                }
                val langRes = tts?.setLanguage(locale)
                if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts?.setLanguage(Locale.US)
                }
                tts?.setSpeechRate(max(0.6f, min(1.6f, rate)))
                tts?.setPitch(max(0.7f, min(1.4f, pitch)))

                val utteranceId = "utt_${System.currentTimeMillis()}"
                val params = Bundle().apply {
                    putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1.0f)
                }
                tts?.speak(cleaned, TextToSpeech.QUEUE_FLUSH, params, utteranceId)
            } catch (e: Exception) {
                handleTtsError(null, e.message ?: "Native TTS speak exception")
            }
        }
        return true
    }

    fun stopSpeaking() {
        if (isTtsSpeaking.getAndSet(false)) {
            lastTtsEndedAtMs = System.currentTimeMillis()
            try {
                tts?.stop()
            } catch (_: Exception) {}
            abandonAudioFocus()
            dispatchVoiceEvent(
                mapOf(
                    "type" to "TTS_STOPPED",
                    "correlationId" to activeCorrelationId
                )
            )
        }
    }

    /**
     * Deterministic E2E injection hook for ADB / device verification tests:
     * Simulates an acoustic wake-word or spoken utterance through the exact native pipeline.
     */
    fun simulateUtteranceForTest(utterance: String) {
        val eval = evaluateWakeWordNative(utterance, mascotName, sensitivity)
        if (eval.matched) {
            triggerWakeWordActivation(eval)
        } else {
            dispatchVoiceEvent(
                mapOf(
                    "type" to "FINAL_TRANSCRIPT",
                    "transcript" to utterance.trim(),
                    "correlationId" to activeCorrelationId,
                    "micSessionId" to "and_test_sim"
                )
            )
        }
    }

    /**
     * Releases all microphone, SpeechRecognizer, and active TTS sessions immediately.
     */
    fun releaseAllResources() {
        isStandbyWanted.set(false)
        isWakeVerifyRunning.set(false)
        isCommandCaptureRunning.set(false)
        stopAudioRecordInternal()
        stopSpeaking()
        mainScope.launch {
            stopSpeechRecognizerInternal()
        }
    }

    fun shutdown() {
        releaseAllResources()
        try {
            tts?.shutdown()
        } catch (_: Exception) {}
        tts = null
        ttsInitialized = false
    }

    fun getDiagnosticsJson(): String {
        val diag = mapOf(
            "platform" to "ANDROID_NATIVE",
            "targetSdk" to 36,
            "hasRecordAudioPermission" to hasRecordAudioPermission(),
            "standbyWanted" to isStandbyWanted.get(),
            "standbyVadRunning" to isStandbyVadRunning.get(),
            "wakeVerifyRunning" to isWakeVerifyRunning.get(),
            "commandCaptureRunning" to isCommandCaptureRunning.get(),
            "ttsInitialized" to ttsInitialized,
            "ttsSpeaking" to isTtsSpeaking.get(),
            "speechRecognitionAvailable" to SpeechRecognizer.isRecognitionAvailable(context),
            "activeMicSessionId" to activeMicSessionId,
            "activeCorrelationId" to activeCorrelationId,
            "activeListenerCount" to activeListenerCount.get(),
            "activeAudioSessionCount" to activeAudioSessionCount.get(),
            "vadFramesProcessed" to vadFramesProcessed,
            "vadNoiseFloor" to noiseFloor,
            "consecutiveRecognizerErrors" to consecutiveRecognizerErrors,
            "lastError" to lastError
        )
        return gson.toJson(diag)
    }

    private fun requestAudioFocus() {
        try {
            val am = audioManager ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val attrs = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setOnAudioFocusChangeListener { change ->
                        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                            stopSpeaking()
                        }
                    }
                    .build()
                audioFocusRequest = req
                am.requestAudioFocus(req)
            } else {
                @Suppress("DEPRECATION")
                am.requestAudioFocus(
                    null,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
                )
            }
        } catch (_: Exception) {}
    }

    private fun abandonAudioFocus() {
        try {
            val am = audioManager ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(null)
            }
        } catch (_: Exception) {}
    }

    private fun playActivationTone() {
        try {
            val toneGen = ToneGenerator(AudioManager.STREAM_NOTIFICATION, 75)
            toneGen.startTone(ToneGenerator.TONE_PROP_BEEP, 140)
            mainScope.launch {
                delay(200)
                try {
                    toneGen.release()
                } catch (_: Exception) {}
            }
        } catch (_: Exception) {}
    }

    private fun dispatchVoiceEvent(payload: Map<String, Any?>) {
        val json = gson.toJson(payload)
        mainScope.launch {
            onDispatchEventToWeb(json)
        }
    }

    private fun goertzelPower(
        samples: FloatArray,
        length: Int,
        targetFreqHz: Double,
        sampleRate: Int
    ): Double {
        if (length <= 0 || targetFreqHz >= sampleRate / 2.0) return 0.0
        val k = ((length * targetFreqHz) / sampleRate).roundToInt()
        val omega = (2.0 * Math.PI * k) / length
        val coeff = 2.0 * cos(omega)
        var s0: Double
        var s1 = 0.0
        var s2 = 0.0
        for (i in 0 until length) {
            s0 = samples[i] + coeff * s1 - s2
            s2 = s1
            s1 = s0
        }
        return max(0.0, s1 * s1 + s2 * s2 - coeff * s1 * s2) / (length.toDouble() * length.toDouble())
    }

    data class NativeWakeEvalResult(
        val matched: Boolean,
        val phraseMatched: String = "",
        val commandSnippet: String = "",
        val confidence: Double = 0.0
    )

    private fun evaluateWakeWordNative(
        rawTranscript: String,
        targetName: String,
        sens: Double
    ): NativeWakeEvalResult {
        val cleaned = rawTranscript.trim().lowercase().replace(Regex("[.,!?;:]"), "")
        if (cleaned.isEmpty()) return NativeWakeEvalResult(false)

        val aliases = listOf(
            targetName,
            "selly",
            "sally",
            "sellie",
            "selli",
            "celly",
            "celli",
            "solly",
            "seley",
            "shelly",
            "sheli",
            "sali",
            "celi",
            "selling",
            "silly"
        ).distinct()

        val prefixes = listOf("hey", "hi", "hello", "okay", "ok", "hay", "he", "habari", "mambo", "hujambo")
        for (prefix in prefixes) {
            for (alias in aliases) {
                val phrase = "$prefix $alias"
                if (cleaned == phrase) {
                    return NativeWakeEvalResult(true, phrase, "", 0.98)
                }
                if (cleaned.startsWith("$phrase ")) {
                    val cmd = cleaned.removePrefix(phrase).trim()
                    return NativeWakeEvalResult(true, phrase, cmd, 0.96)
                }
                val idx = cleaned.indexOf(phrase)
                if (idx >= 0) {
                    val cmd = cleaned.substring(idx + phrase.length).trim()
                    return NativeWakeEvalResult(true, phrase, cmd, 0.92)
                }
            }
        }

        if (sens >= 0.55) {
            val words = cleaned.split(Regex("\\s+"))
            for (alias in aliases) {
                val wordIdx = words.indexOf(alias)
                if (wordIdx >= 0) {
                    val cmd = words.drop(wordIdx + 1).joinToString(" ").trim()
                    return NativeWakeEvalResult(true, alias, cmd, 0.84)
                }
            }
        }
        return NativeWakeEvalResult(false)
    }

    private fun mapSpeechErrorCode(error: Int): String {
        return when (error) {
            SpeechRecognizer.ERROR_AUDIO -> "audio-capture"
            SpeechRecognizer.ERROR_CLIENT -> "client-error"
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
            SpeechRecognizer.ERROR_NETWORK -> "network"
            SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "network-timeout"
            SpeechRecognizer.ERROR_NO_MATCH -> "no-speech"
            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "recognizer-busy"
            SpeechRecognizer.ERROR_SERVER -> "server-error"
            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "speech-timeout"
            else -> "unknown"
        }
    }

    private fun mapSpeechError(error: Int): String {
        return when (error) {
            SpeechRecognizer.ERROR_AUDIO -> "Microphone audio capture error."
            SpeechRecognizer.ERROR_CLIENT -> "Speech client stopped."
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is required."
            SpeechRecognizer.ERROR_NETWORK -> "Network connection unavailable for speech transcription."
            SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Speech transcription network timed out."
            SpeechRecognizer.ERROR_NO_MATCH -> "Didn't catch that — speak a command or type below."
            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Speech recognizer is busy."
            SpeechRecognizer.ERROR_SERVER -> "Speech recognition service error."
            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech detected before timeout."
            else -> "Speech recognition failed (code $error)."
        }
    }

    companion object {
        private const val TAG = "NativeVoiceEngine"
        private const val MIN_VERIFY_COOLDOWN_MS = 2200L
        private const val MAX_CONSECUTIVE_RECOGNIZER_ERRORS = 3
    }
}
