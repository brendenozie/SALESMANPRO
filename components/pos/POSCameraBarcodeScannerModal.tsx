'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  XMarkIcon,
  CameraIcon,
  ArrowPathIcon,
  BoltIcon,
  QrCodeIcon,
} from '@heroicons/react/24/outline';
import { scanAudio } from '@/lib/pos/useBarcodeScannerWedge';

interface POSCameraBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
}

export default function POSCameraBarcodeScannerModal({
  isOpen,
  onClose,
  onScan,
}: POSCameraBarcodeScannerModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [usingNativeFallback, setUsingNativeFallback] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [activeCameraId, setActiveCameraId] = useState<string | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const html5QrCodeRef = useRef<any>(null);
  const isScanningRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    let isSubscribed = true;
    startScanning(isSubscribed);

    return () => {
      isSubscribed = false;
      stopCamera();
    };
  }, [isOpen]);

  const stopCamera = () => {
    isScanningRef.current = false;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (html5QrCodeRef.current) {
      const scanner = html5QrCodeRef.current;
      html5QrCodeRef.current = null;
      try {
        Promise.resolve(scanner.stop())
          .catch(() => { })
          .finally(() => {
            try {
              scanner.clear();
            } catch { }
          });
      } catch { }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
    setUsingNativeFallback(false);
    setTorchOn(false);
    setHasTorch(false);
  };

    const inspectStreamTorch = (stream: MediaStream | null) => {
      if (!stream) return;
      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        const capabilities: any = videoTrack.getCapabilities ? videoTrack.getCapabilities() : {};
        setHasTorch(Boolean(capabilities?.torch));
      }
    };

    const startScanning = async (isSubscribed: boolean, preferredDeviceId?: string | null) => {
      setError(null);
      setIsScanning(true);
      setUsingNativeFallback(false);
      isScanningRef.current = true;

        if (
          typeof window !== 'undefined' &&
          !window.isSecureContext &&
          window.location.hostname !== 'localhost' &&
          window.location.hostname !== '127.0.0.1'
        ) {
          setError('Camera requires HTTPS. Please access this page over a secure HTTPS connection.');
          setIsScanning(false);
          isScanningRef.current = false;
          return;
        }

        // If running inside the SalesmanPro Android app, ensure native OS camera permission is granted first
        try {
          const androidBridge = typeof window !== 'undefined' ? (window as any).AndroidBridge : null;
          if (androidBridge && typeof androidBridge.ensureCameraPermission === 'function') {
            androidBridge.ensureCameraPermission();
          }
        } catch { }

        // Try HTML5-QRCode if dynamically available
        try {
          const html5QrCodeModule = await import('html5-qrcode').catch(() => null);
          if (html5QrCodeModule && isSubscribed) {
            const { Html5Qrcode } = html5QrCodeModule;
            const scannerId = 'pos-camera-scanner-viewport';


            // Ensure element is ready in DOM
            setTimeout(async () => {
              if (!isSubscribed || !isScanningRef.current) return;
              const containerEl = document.getElementById(scannerId);
              if (!containerEl) {
                fallbackNativeCamera(isSubscribed, undefined, preferredDeviceId);
                return;
              }

              try {
                // Clear any leftover children from previous scans
                containerEl.innerHTML = '';
                const scanner = new Html5Qrcode(scannerId);
                html5QrCodeRef.current = scanner;

                const config = {
                  fps: 15,
                  qrbox: { width: 250, height: 180 },
                  disableFlip: false,
                };

                const cameraConstraint: any = preferredDeviceId
                  ? { deviceId: { exact: preferredDeviceId } }
                  : { facingMode: 'environment' };

                try {
                  await scanner.start(
                    cameraConstraint,
                    config,
                    (decodedText: string) => {
                      if (!isScanningRef.current) return;
                      isScanningRef.current = false;
                      scanAudio.playSuccess();
                      onScan(decodedText.trim());
                      onClose();
                    },
                    () => { } // Ignored per-frame decode miss
                  );
                } catch (firstAttemptErr) {
                  // On some Android devices/tablets, { facingMode: 'environment' } fails if only a single camera exists
                  await scanner.start(
                    { facingMode: 'user' },
                    config,
                    (decodedText: string) => {
                      if (!isScanningRef.current) return;
                      isScanningRef.current = false;
                      scanAudio.playSuccess();
                      onScan(decodedText.trim());
                      onClose();
                    },
                    () => { }
                  );
                }

                // Ensure the injected <video> fills the viewport properly on Android WebView
                const injectedVideo = containerEl.querySelector('video') as HTMLVideoElement | null;
                if (injectedVideo) {
                  injectedVideo.setAttribute('playsinline', 'true');
                  injectedVideo.setAttribute('webkit-playsinline', 'true');
                  injectedVideo.muted = true;
                  injectedVideo.style.width = '100%';
                  injectedVideo.style.height = '100%';
                  injectedVideo.style.objectFit = 'cover';
                  if (injectedVideo.srcObject instanceof MediaStream) {
                    inspectStreamTorch(injectedVideo.srcObject);
                  }
                }

                if (navigator.mediaDevices?.enumerateDevices) {
                  navigator.mediaDevices
                    .enumerateDevices()
                    .then((devs) => {
                      if (isSubscribed) {
                        setCameras(devs.filter((d) => d.kind === 'videoinput'));
                      }
                    })
                    .catch(() => { });
                }
              } catch (scannerErr: any) {
                console.warn('[CameraScanner] html5-qrcode fallback to native media stream:', scannerErr);
                fallbackNativeCamera(isSubscribed, scannerErr, preferredDeviceId);
              }
          }, 120);
          return;
        }
    } catch {
        // Fallback to native camera stream
      }

      fallbackNativeCamera(isSubscribed, undefined, preferredDeviceId);
    };

    const getCleanErrorMessage = (err: any) => {
      if (!err) return 'Unable to access device camera.';
      const name = err.name || '';
      const msg = typeof err === 'string' ? err : err.message || '';
      if (name === 'NotAllowedError' || msg.includes('Permission denied') || msg.includes('Permission dismissed')) {
        return 'Camera permission was denied. Please allow camera access in your app or browser settings.';
      }
      if (name === 'NotFoundError' || msg.includes('not found') || msg.includes('DevicesNotFoundError')) {
        return 'No camera was found on this device.';
      }
      if (name === 'NotReadableError' || msg.includes('in use') || msg.includes('could not start')) {
        return 'Camera is in use by another application or tab.';
      }
      return msg || 'Unable to access device camera.';
    };

      const fallbackNativeCamera = async (
        isSubscribed: boolean,
        previousErr?: any,
        preferredDeviceId?: string | null
      ) => {
        try {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Camera access is not supported by this browser or requires HTTPS.');
          }

          setUsingNativeFallback(true);

            let stream: MediaStream;
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                video: preferredDeviceId
                  ? { deviceId: { exact: preferredDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
                  : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
                audio: false,
              });
            } catch {
              // Fallback to any available video input device on Android tablets/POS terminals
              stream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false,
              });
            }

            if (!isSubscribed || !isScanningRef.current) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }

            inspectStreamTorch(stream);

              if (navigator.mediaDevices?.enumerateDevices) {
                navigator.mediaDevices
                  .enumerateDevices()
                  .then((devs) => {
                    if (isSubscribed) {
                      setCameras(devs.filter((d) => d.kind === 'videoinput'));
                    }
                  })
                  .catch(() => { });
              }

              if (videoRef.current) {
                videoRef.current.srcObject = stream;
                await videoRef.current.play().catch(() => { });

                // Native BarcodeDetector API if available (supported in Android Chromium WebView)
                if ('BarcodeDetector' in window) {
                  const barcodeDetector = new (window as any).BarcodeDetector({
                    formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
                  });

                  const detectFrame = async () => {
                    if (!videoRef.current || !isScanningRef.current) return;
                    try {
                      const barcodes = await barcodeDetector.detect(videoRef.current);
                        if (barcodes.length > 0 && isScanningRef.current) {
                          const code = barcodes[0].rawValue;
                          if (code) {
                            isScanningRef.current = false;
                            scanAudio.playSuccess();
                            onScan(code.trim());
                            onClose();
                            return;
                          }
                        }
                      } catch { }
                      if (isScanningRef.current) {
                        animationFrameRef.current = requestAnimationFrame(detectFrame);
                      }
                    };

                    animationFrameRef.current = requestAnimationFrame(detectFrame);
                  }
                }
              } catch (err: any) {
                if (isSubscribed) {
                  console.error('[CameraScanner] Error accessing camera:', err);
                  setError(getCleanErrorMessage(err || previousErr));
                  setIsScanning(false);
                  isScanningRef.current = false;
                }
              }
            };

            const switchCamera = () => {
              if (cameras.length < 2) return;
              const currentIndex = cameras.findIndex((c) => c.deviceId === activeCameraId);
              const nextCamera = cameras[(currentIndex + 1) % cameras.length];
              if (nextCamera) {
                setActiveCameraId(nextCamera.deviceId);
                stopCamera();
                startScanning(true, nextCamera.deviceId);
              }
            };

            const toggleTorch = async () => {
              if (!streamRef.current) return;
              const track = streamRef.current.getVideoTracks()[0];
              if (track && hasTorch) {
                try {
                  const nextState = !torchOn;
                  await (track as any).applyConstraints({ advanced: [{ torch: nextState }] });
                  setTorchOn(nextState);
                } catch (err) {
                  console.warn('Torch toggle failed:', err);
                }
              }
            };

            if (!isOpen) return null;

            return (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
                <div className="relative w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden text-white">

                  {/* HEADER */}
                  <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900/90">
                    <div className="flex items-center gap-2">
                      <CameraIcon className="w-5 h-5 text-indigo-400" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Camera Barcode Scanner</h3>
                    </div>
                    <div className="flex items-center gap-1">
                      {cameras.length > 1 && (
                        <button
                          type="button"
                          onClick={switchCamera}
                          className="p-1.5 rounded-xl border bg-slate-800 text-slate-400 border-slate-700 hover:text-white transition"
                          title="Switch Camera"
                        >
                          <ArrowPathIcon className="w-4 h-4" />
                        </button>
                      )}
                      {hasTorch && (
                        <button
                          type="button"
                          onClick={toggleTorch}
                          className={`p-1.5 rounded-xl border transition ${torchOn
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
                            }`}
                          title="Toggle Flashlight / Torch"
                        >
                          <BoltIcon className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={onClose}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
                      >
                        <XMarkIcon className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* SCANNER VIEWPORT */}
                  <div className="relative aspect-square w-full bg-black flex items-center justify-center overflow-hidden">
                    <div
                      id="pos-camera-scanner-viewport"
                      className="w-full h-full [&>video]:w-full [&>video]:h-full [&>video]:object-cover"
                    />
                    <video
                      ref={videoRef}
                      className={`absolute inset-0 w-full h-full object-cover ${usingNativeFallback ? 'block' : 'hidden pointer-events-none'
                        }`}
                      playsInline
                      muted
                      autoPlay
                    />

                    {/* RETICLE OVERLAY */}
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-64 h-48 border-2 border-indigo-400/80 rounded-2xl relative shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
                        {/* Corner Accents */}
                        <div className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-indigo-400 rounded-tl-lg" />
                        <div className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-indigo-400 rounded-tr-lg" />
                        <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-indigo-400 rounded-bl-lg" />
                        <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-indigo-400 rounded-br-lg" />
                        {/* Laser Line Animation */}
                        <div className="absolute left-2 right-2 top-1/2 h-0.5 bg-rose-500/80 shadow-[0_0_8px_#f43f5e] animate-pulse" />
                      </div>
                    </div>

                    {error && (
                      <div className="absolute inset-x-4 p-4 rounded-2xl bg-rose-950/95 border border-rose-800 text-center z-10 shadow-xl backdrop-blur-sm">
                        <p className="text-xs font-bold text-rose-200">{error}</p>
                        <p className="text-[11px] text-rose-300/80 mt-1">
                          Please allow camera access in your browser or device settings.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            stopCamera();
                            startScanning(true);
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition"
                        >
                          <ArrowPathIcon className="w-3.5 h-3.5" />
                          Retry Camera
                        </button>
                      </div>
                    )}
                  </div>

                  {/* FOOTER */}
                  <div className="p-4 bg-slate-900 border-t border-slate-800 text-center">
                    <p className="text-xs text-slate-300 font-semibold">Align barcode or QR code inside the box</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">Scans automatically upon recognition</p>
                  </div>
                </div>
              </div>
            );
          }
