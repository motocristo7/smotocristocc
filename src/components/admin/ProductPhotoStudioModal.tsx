import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  X,
  RotateCcw,
  Check,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Eye,
  AlertTriangle,
  Grid3x3,
  Eraser,
} from 'lucide-react';
import {
  DEFAULT_STUDIO_OPTIONS,
  STUDIO_CANVAS_SIZE,
  STUDIO_MATERIAL_PRESETS,
  StudioMaterialPresetId,
  StudioOutputFormat,
  StudioProcessingOptions,
  captureSquareFromVideo,
  exportStudioCanvasToFile,
  loadImageFileToWorkingCanvas,
  renderStudioPhotoCanvas,
} from '../../utils/productPhotoStudio';

export interface ProductPhotoStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called with the processed 1000×1000 WebP/JPG File when user confirms. */
  onConfirm: (file: File, meta: { format: StudioOutputFormat; sizeBytes: number }) => Promise<void> | void;
  /** Optional prefix used for the exported filename (e.g. SKU or product name). */
  filenamePrefix?: string;
  /** Optional context label (e.g. "Galería principal" or "Variante ROJO"). */
  targetLabel?: string;
  zIndexClass?: string;
}

type StudioStage = 'camera' | 'preview';

function formatKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const ProductPhotoStudioModal: React.FC<ProductPhotoStudioModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  filenamePrefix = 'repuesto',
  targetLabel,
  zIndexClass = 'z-[90]',
}) => {
  const [stage, setStage] = useState<StudioStage>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraStatus, setCameraStatus] = useState<'idle' | 'starting' | 'ready' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [options, setOptions] = useState<StudioProcessingOptions>(DEFAULT_STUDIO_OPTIONS);
  const [activePreset, setActivePreset] = useState<StudioMaterialPresetId | 'custom'>('metal_holes');
  const [outputFormat, setOutputFormat] = useState<StudioOutputFormat>('image/webp');
  const [showOriginal, setShowOriginal] = useState(false);
  const [showMarginGuide, setShowMarginGuide] = useState(true);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [bgRemovedPercent, setBgRemovedPercent] = useState(0);
  const [holesCleanedCount, setHolesCleanedCount] = useState(0);
  const [fallbackUsed, setFallbackUsed] = useState(false);
  const [estimatedSizeBytes, setEstimatedSizeBytes] = useState(0);
  const [actualFormat, setActualFormat] = useState<StudioOutputFormat>('image/webp');
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<string | null>(null);
  const [processedPreviewUrl, setProcessedPreviewUrl] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalObjectUrlRef = useRef<string | null>(null);
  const processedObjectUrlRef = useRef<string | null>(null);

  const stopCameraStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const revokePreviewUrls = useCallback(() => {
    if (originalObjectUrlRef.current) {
      URL.revokeObjectURL(originalObjectUrlRef.current);
      originalObjectUrlRef.current = null;
    }
    if (processedObjectUrlRef.current) {
      URL.revokeObjectURL(processedObjectUrlRef.current);
      processedObjectUrlRef.current = null;
    }
  }, []);

  // Reset modal state on open/close
  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      revokePreviewUrls();
      sourceCanvasRef.current = null;
      processedCanvasRef.current = null;
      setStage('camera');
      setCameraStatus('idle');
      setCameraError(null);
      setProcessError(null);
      setOriginalPreviewUrl(null);
      setProcessedPreviewUrl(null);
      setShowOriginal(false);
      setIsConfirming(false);
      setIsProcessing(false);
      setHolesCleanedCount(0);
      return;
    }
    setStage('camera');
    setOptions(DEFAULT_STUDIO_OPTIONS);
    setActivePreset('metal_holes');
    setOutputFormat('image/webp');
    setShowOriginal(false);
    setProcessError(null);
    setHolesCleanedCount(0);
  }, [isOpen, stopCameraStream, revokePreviewUrls]);

  // Manage live camera stream while in camera stage
  useEffect(() => {
    if (!isOpen || stage !== 'camera') {
      stopCameraStream();
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) {
          setCameraStatus('error');
          setCameraError(
            'Este dispositivo o navegador no permite acceso directo a la cámara. Puedes subir una imagen desde tu galería o computadora.'
          );
        }
        return;
      }

      setCameraStatus('starting');
      setCameraError(null);
      stopCameraStream();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {
            // Safari autoplay fallback handled by loadedmetadata
          });
        }
        setCameraStatus('ready');
      } catch (err: any) {
        if (cancelled) return;
        const name = err?.name || '';
        const message =
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Permiso de cámara denegado. Habilita el permiso en tu navegador o sube una imagen.'
            : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? 'No se detectó una cámara disponible. Puedes subir una foto desde tu dispositivo.'
            : 'No se pudo iniciar la cámara. Intenta subir una imagen directamente.';
        setCameraStatus('error');
        setCameraError(message);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [isOpen, stage, facingMode, stopCameraStream]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
      revokePreviewUrls();
    };
  }, [stopCameraStream, revokePreviewUrls]);

  // Run the 1000×1000 processing pipeline whenever source or options change
  useEffect(() => {
    if (!isOpen || stage !== 'preview' || !sourceCanvasRef.current) return;

    let cancelled = false;
    setIsProcessing(true);
    setProcessError(null);

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const srcCanvas = sourceCanvasRef.current;
          if (!srcCanvas || cancelled) return;

          const result = renderStudioPhotoCanvas(srcCanvas, options);
          if (cancelled) return;
          processedCanvasRef.current = result.canvas;
          setBgRemovedPercent(result.bgRemovedPercent);
          setHolesCleanedCount(result.holesCleanedCount);
          setFallbackUsed(result.fallbackUsed);

          const exported = await exportStudioCanvasToFile(
            result.canvas,
            filenamePrefix,
            outputFormat,
            0.88
          );
          if (cancelled) return;

          setEstimatedSizeBytes(exported.sizeBytes);
          setActualFormat(exported.actualFormat);

          const nextUrl = URL.createObjectURL(exported.blob);
          if (processedObjectUrlRef.current) {
            URL.revokeObjectURL(processedObjectUrlRef.current);
          }
          processedObjectUrlRef.current = nextUrl;
          setProcessedPreviewUrl(nextUrl);
        } catch (err: any) {
          if (!cancelled) {
            setProcessError(err?.message || 'Error al procesar la fotografía.');
          }
        } finally {
          if (!cancelled) setIsProcessing(false);
        }
      })();
    }, 35);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, stage, options, outputFormat, filenamePrefix]);

  const setSourceCanvasAndEnterPreview = useCallback((canvas: HTMLCanvasElement) => {
    sourceCanvasRef.current = canvas;
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        if (originalObjectUrlRef.current) {
          URL.revokeObjectURL(originalObjectUrlRef.current);
        }
        originalObjectUrlRef.current = url;
        setOriginalPreviewUrl(url);
      },
      'image/jpeg',
      0.9
    );
    setShowOriginal(false);
    setStage('preview');
  }, []);

  const handleCaptureFromCamera = () => {
    const video = videoRef.current;
    if (!video || cameraStatus !== 'ready') return;
    try {
      setProcessError(null);
      const squareCanvas = captureSquareFromVideo(video, 0.92, STUDIO_CANVAS_SIZE);
      stopCameraStream();
      setSourceCanvasAndEnterPreview(squareCanvas);
    } catch (err: any) {
      setCameraError(err?.message || 'No se pudo capturar la foto.');
    }
  };

  const handleFileSelected = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProcessError('Selecciona un archivo de imagen válido (JPG, PNG o WebP).');
      return;
    }
    try {
      setProcessError(null);
      setIsProcessing(true);
      const workingCanvas = await loadImageFileToWorkingCanvas(file, STUDIO_CANVAS_SIZE);
      stopCameraStream();
      setSourceCanvasAndEnterPreview(workingCanvas);
    } catch (err: any) {
      setProcessError(err?.message || 'No se pudo abrir la imagen seleccionada.');
      setIsProcessing(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    void handleFileSelected(file);
  };

  const handleRetake = () => {
    sourceCanvasRef.current = null;
    processedCanvasRef.current = null;
    revokePreviewUrls();
    setOriginalPreviewUrl(null);
    setProcessedPreviewUrl(null);
    setProcessError(null);
    setShowOriginal(false);
    setStage('camera');
  };

  const handleConfirmPhoto = async () => {
    const finalCanvas = processedCanvasRef.current;
    if (!finalCanvas || isConfirming) return;

    setIsConfirming(true);
    setProcessError(null);
    try {
      const exported = await exportStudioCanvasToFile(
        finalCanvas,
        filenamePrefix,
        outputFormat,
        0.88
      );
      await onConfirm(exported.file, {
        format: exported.actualFormat,
        sizeBytes: exported.sizeBytes,
      });
      onClose();
    } catch (err: any) {
      setProcessError(err?.message || 'No se pudo subir la foto procesada.');
    } finally {
      setIsConfirming(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4`}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold leading-tight truncate">
                Estudio Fotográfico (1000×1000 px)
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                {targetLabel ? `${targetLabel} · ` : ''}
                Fondo blanco puro (#FFFFFF), margen 10% y compresión automática
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden shared file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleInputChange}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-slate-50">
          {stage === 'camera' ? (
            <div className="space-y-4">
              {/* Viewfinder with square visual guide */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const dropped = e.dataTransfer.files?.[0];
                  void handleFileSelected(dropped);
                }}
                className={`relative mx-auto w-full max-w-[460px] aspect-square rounded-2xl overflow-hidden bg-slate-950 shadow-inner border-2 transition-colors ${
                  isDraggingFile ? 'border-amber-400' : 'border-slate-800'
                }`}
              >
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  } ${cameraStatus === 'ready' ? 'opacity-100' : 'opacity-0'}`}
                />

                {/* Square guide overlay (10% inner safe box + corner brackets + center reticle) */}
                {cameraStatus === 'ready' && (
                  <div className="pointer-events-none absolute inset-0">
                    {/* Outer subtle dark vignette outside the square safe capture zone */}
                    <div className="absolute inset-0 border-[16px] sm:border-[18px] border-slate-950/45" />

                    {/* Main square frame */}
                    <div className="absolute inset-[4%] rounded-lg">
                      {/* Amber corner brackets */}
                      <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-amber-400 rounded-tl-md" />
                      <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-amber-400 rounded-tr-md" />
                      <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-amber-400 rounded-bl-md" />
                      <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-amber-400 rounded-br-md" />
                    </div>

                    {/* Inner 10% margin safe area */}
                    <div className="absolute inset-[10%] border border-dashed border-white/75 rounded-md">
                      {/* Rule of thirds faint lines */}
                      <div className="absolute inset-y-0 left-1/3 border-l border-white/20" />
                      <div className="absolute inset-y-0 left-2/3 border-l border-white/20" />
                      <div className="absolute inset-x-0 top-1/3 border-t border-white/20" />
                      <div className="absolute inset-x-0 top-2/3 border-t border-white/20" />
                    </div>

                    {/* Center crosshair */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
                      <div className="w-6 h-px bg-amber-300/90" />
                      <div className="h-6 w-px bg-amber-300/90 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
                    </div>

                    {/* Compact bottom guidance */}
                    <div className="absolute bottom-2.5 inset-x-0 flex justify-center">
                      <span className="px-2.5 py-1 rounded-full bg-slate-950/75 text-white text-[11px] font-semibold backdrop-blur-xs">
                        Centra el repuesto dentro del recuadro punteado
                      </span>
                    </div>
                  </div>
                )}

                {/* Loading state */}
                {cameraStatus === 'starting' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-white gap-2 p-4 text-center">
                    <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
                    <p className="text-sm font-semibold">Abriendo cámara...</p>
                  </div>
                )}

                {/* Camera unavailable / denied fallback */}
                {cameraStatus === 'error' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-slate-900 text-white gap-3">
                    <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 max-w-xs">
                      <p className="text-sm font-bold">Cámara no disponible</p>
                      <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Seleccionar imagen</span>
                    </button>
                  </div>
                )}

                {/* Flip camera control */}
                {cameraStatus === 'ready' && (
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                    }
                    className="absolute top-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-950 text-white text-[11px] font-bold inline-flex items-center gap-1 backdrop-blur-xs cursor-pointer"
                    title="Cambiar cámara frontal/trasera"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-amber-400" />
                    <span>Voltear</span>
                  </button>
                )}
              </div>

              {processError && (
                <div className="max-w-[460px] mx-auto px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{processError}</span>
                </div>
              )}

              {/* Primary camera actions */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCaptureFromCamera}
                  disabled={cameraStatus !== 'ready'}
                  className={`px-6 py-2.5 rounded-xl font-extrabold text-sm inline-flex items-center gap-2 shadow-sm transition-colors ${
                    cameraStatus === 'ready'
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-300 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <span>Capturar Foto</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-slate-600" />
                  <span>Subir imagen</span>
                </button>
              </div>

              <p className="text-center text-[11px] text-slate-500 max-w-md mx-auto">
                Consejo: coloca el repuesto sobre una superficie lisa (mesa, tela o cartulina) con buena luz para lograr un recorte automático más limpio.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Preview Column */}
              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setShowOriginal(false)}
                      className={`px-3 py-1 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                        !showOriginal
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Estudio 1000×1000</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOriginal(true)}
                      className={`px-3 py-1 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                        showOriginal
                          ? 'bg-white text-slate-900 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver original</span>
                    </button>
                  </div>

                  {!showOriginal && (
                    <button
                      type="button"
                      onClick={() => setShowMarginGuide((prev) => !prev)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                        showMarginGuide
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Grid3x3 className="w-3.5 h-3.5" />
                      <span>Guía margen 10%</span>
                    </button>
                  )}
                </div>

                {/* Square 1000×1000 preview frame */}
                <div className="relative mx-auto w-full max-w-[460px] aspect-square rounded-2xl bg-white border border-slate-300 shadow-sm overflow-hidden flex items-center justify-center">
                  {showOriginal && originalPreviewUrl ? (
                    <img
                      src={originalPreviewUrl}
                      alt="Foto original"
                      className="w-full h-full object-contain bg-slate-100"
                    />
                  ) : processedPreviewUrl ? (
                    <img
                      src={processedPreviewUrl}
                      alt="Vista previa procesada 1000×1000"
                      className="w-full h-full object-contain bg-white"
                    />
                  ) : (
                    <div className="text-slate-400 text-xs flex flex-col items-center gap-2">
                      <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                      <span>Procesando imagen...</span>
                    </div>
                  )}

                  {/* Margin 10% visual guide overlay */}
                  {!showOriginal && showMarginGuide && processedPreviewUrl && (
                    <div className="pointer-events-none absolute inset-0">
                      <div className="absolute inset-[10%] border border-dashed border-amber-500/70 rounded-xs" />
                      <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] font-bold uppercase tracking-wider text-amber-700 bg-white/85 px-1.5 py-0.5 rounded">
                        Margen 10%
                      </span>
                    </div>
                  )}

                  {isProcessing && (
                    <div className="absolute inset-0 bg-white/60 backdrop-blur-[1px] flex items-center justify-center">
                      <div className="px-3 py-1.5 rounded-full bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-2 shadow">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                        <span>Procesando...</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Output stats */}
                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-slate-600">
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800">
                    1000 × 1000 px
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800 uppercase">
                    {actualFormat === 'image/webp' ? 'WebP' : 'JPG'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-800">
                    {formatKb(estimatedSizeBytes)}
                  </span>
                  {options.removeBackground && !fallbackUsed && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800">
                      Fondo eliminado: {bgRemovedPercent}%
                      {holesCleanedCount > 0
                        ? ` · ${holesCleanedCount} ${holesCleanedCount === 1 ? 'hueco' : 'huecos'}`
                        : ''}
                    </span>
                  )}
                </div>

                {fallbackUsed && options.removeBackground && (
                  <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <span>
                      La sensibilidad estaba muy alta y se conservó la imagen completa para evitar borrar el repuesto. Reduce el control de sensibilidad para recortar el fondo.
                    </span>
                  </div>
                )}

                {processError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{processError}</span>
                  </div>
                )}
              </div>

              {/* Controls Column */}
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <SlidersHorizontal className="w-4 h-4 text-amber-500" />
                    <span>Procesamiento de imagen</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOptions(DEFAULT_STUDIO_OPTIONS);
                      setActivePreset('metal_holes');
                    }}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restablecer</span>
                  </button>
                </div>

                {/* Engine selector — Recorte local active by default (no external keys required) */}
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2">
                  <span className="text-[11px] font-bold text-slate-600">Motor</span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 text-white text-[11px] font-bold shadow-2xs">
                    <Check className="w-3 h-3 text-amber-400" />
                    <span>Recorte local</span>
                  </span>
                </div>

                {/* Quick material presets */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-700">Tipo de repuesto</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {STUDIO_MATERIAL_PRESETS.map((preset) => {
                      const isActive = activePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setActivePreset(preset.id);
                            setOptions((prev) => ({ ...prev, ...preset.options }));
                          }}
                          title={preset.description}
                          className={`px-2 py-1.5 rounded-lg text-[10px] font-bold border leading-tight transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50 hover:border-amber-300'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Background removal toggle */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                    <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <Eraser className="w-4 h-4 text-amber-600" />
                      <span>Eliminar fondo automáticamente</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={options.removeBackground}
                      onChange={(e) => {
                        setActivePreset('custom');
                        setOptions((prev) => ({ ...prev, removeBackground: e.target.checked }));
                      }}
                      className="w-4 h-4 accent-amber-500 cursor-pointer"
                    />
                  </label>

                  {options.removeBackground && (
                    <div className="pl-1 space-y-2.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-600">Sensibilidad del fondo</span>
                          <span className="font-bold text-slate-900">{options.bgTolerance}</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={85}
                          step={1}
                          value={options.bgTolerance}
                          onChange={(e) => {
                            setActivePreset('custom');
                            setOptions((prev) => ({
                              ...prev,
                              bgTolerance: Number(e.target.value),
                            }));
                          }}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-600">Precisión de bordes</span>
                          <span className="font-bold text-slate-900">{options.edgePrecision}%</span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={95}
                          step={1}
                          value={options.edgePrecision}
                          onChange={(e) => {
                            setActivePreset('custom');
                            setOptions((prev) => ({
                              ...prev,
                              edgePrecision: Number(e.target.value),
                            }));
                          }}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-600">Reducción de halos grises</span>
                          <span className="font-bold text-slate-900">{options.haloReduction}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={options.haloReduction}
                          onChange={(e) => {
                            setActivePreset('custom');
                            setOptions((prev) => ({
                              ...prev,
                              haloReduction: Number(e.target.value),
                            }));
                          }}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-1.5">
                        <label className="flex items-center justify-between text-[11px] font-medium text-slate-700 cursor-pointer select-none">
                          <span>Suavizar contorno y desenmarcar</span>
                          <input
                            type="checkbox"
                            checked={options.featherEdges}
                            onChange={(e) => {
                              setActivePreset('custom');
                              setOptions((prev) => ({ ...prev, featherEdges: e.target.checked }));
                            }}
                            className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
                          />
                        </label>
                        <label className="flex items-center justify-between text-[11px] font-medium text-slate-700 cursor-pointer select-none">
                          <span>Limpiar huecos internos (coronas/discos/soportes)</span>
                          <input
                            type="checkbox"
                            checked={options.removeInteriorHoles}
                            onChange={(e) => {
                              setActivePreset('custom');
                              setOptions((prev) => ({
                                ...prev,
                                removeInteriorHoles: e.target.checked,
                              }));
                            }}
                            className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Tone optimization */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                    <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      <span>Optimizar luz automáticamente</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={options.autoEnhance}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, autoEnhance: e.target.checked }))
                      }
                      className="w-4 h-4 accent-amber-500 cursor-pointer"
                    />
                  </label>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-600">Brillo</span>
                      <span className="font-bold text-slate-900">
                        {options.brightness > 0 ? `+${options.brightness}` : options.brightness}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-35}
                      max={35}
                      step={1}
                      value={options.brightness}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, brightness: Number(e.target.value) }))
                      }
                      className="w-full accent-slate-800 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-600">Contraste</span>
                      <span className="font-bold text-slate-900">
                        {options.contrast > 0 ? `+${options.contrast}` : options.contrast}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-30}
                      max={40}
                      step={1}
                      value={options.contrast}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, contrast: Number(e.target.value) }))
                      }
                      className="w-full accent-slate-800 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Output format */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-[11px] font-bold text-slate-700">Formato comprimido</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOutputFormat('image/webp')}
                      className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        outputFormat === 'image/webp'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      WebP (más ligero)
                    </button>
                    <button
                      type="button"
                      onClick={() => setOutputFormat('image/jpeg')}
                      className={`px-2.5 py-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                        outputFormat === 'image/jpeg'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      JPG (universal)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {stage === 'preview' ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRetake}
                  disabled={isConfirming}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Tomar otra</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isConfirming}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Cambiar imagen</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isConfirming}
                  className="px-3.5 py-2 rounded-lg text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmPhoto()}
                  disabled={isProcessing || isConfirming || !processedPreviewUrl}
                  className={`px-4 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-colors ${
                    isProcessing || isConfirming || !processedPreviewUrl
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                  }`}
                >
                  {isConfirming ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Subiendo...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Usar esta foto</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="w-full flex items-center justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
