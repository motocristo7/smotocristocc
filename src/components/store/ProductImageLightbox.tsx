import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Images,
} from 'lucide-react';
import { Product } from '../../types';
import { getDisplayImageUrl, handleProductImageError } from '../../utils/imageUrl';

interface ProductImageLightboxProps {
  product: Product;
  images: string[];
  activeIndex: number;
  variantLabel?: string;
  priceLabel?: string;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.5;

export const ProductImageLightbox: React.FC<ProductImageLightboxProps> = ({
  product,
  images,
  activeIndex,
  variantLabel,
  priceLabel,
  onChangeIndex,
  onClose,
}) => {
  const safeIndex = activeIndex >= 0 && activeIndex < images.length ? activeIndex : 0;
  const activeSrc = images[safeIndex];
  const hasMultiple = images.length > 1;

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const didDragRef = useRef<boolean>(false);
  const pinchStartRef = useRef<{ distance: number; startZoom: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const resetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Reset zoom & pan whenever active image changes
  useEffect(() => {
    resetZoom();
  }, [safeIndex]);

  const applyZoom = (nextZoomRaw: number) => {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(nextZoomRaw * 100) / 100));
    setZoom(clamped);
    if (clamped <= 1) {
      setPan({ x: 0, y: 0 });
    }
  };

  const handleZoomIn = () => applyZoom(zoom + ZOOM_STEP);
  const handleZoomOut = () => applyZoom(zoom - ZOOM_STEP);

  const handlePrev = () => {
    if (!hasMultiple) return;
    onChangeIndex((safeIndex - 1 + images.length) % images.length);
  };

  const handleNext = () => {
    if (!hasMultiple) return;
    onChangeIndex((safeIndex + 1) % images.length);
  };

  // Keyboard shortcuts: Escape closes lightbox, arrows switch photos, +/-/0 adjust zoom
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowLeft' && hasMultiple) {
        e.preventDefault();
        onChangeIndex((safeIndex - 1 + images.length) % images.length);
      } else if (e.key === 'ArrowRight' && hasMultiple) {
        e.preventDefault();
        onChangeIndex((safeIndex + 1) % images.length);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(MAX_ZOOM, Math.round((z + ZOOM_STEP) * 100) / 100));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => {
          const next = Math.max(MIN_ZOOM, Math.round((z - ZOOM_STEP) * 100) / 100);
          if (next <= 1) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        e.preventDefault();
        resetZoom();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [hasMultiple, images.length, onChangeIndex, onClose, safeIndex]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.3 : -0.3;
    applyZoom(zoom + delta);
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || zoom <= 1) return;
    e.preventDefault();
    didDragRef.current = false;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      didDragRef.current = true;
    }
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleImageClick = (e: React.MouseEvent<HTMLImageElement>) => {
    e.stopPropagation();
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    if (zoom <= 1) {
      applyZoom(2.25);
    } else {
      resetZoom();
    }
  };

  const getTouchDistance = (t1: React.Touch, t2: React.Touch) => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      pinchStartRef.current = {
        distance: getTouchDistance(e.touches[0], e.touches[1]),
        startZoom: zoom,
      };
      dragStartRef.current = null;
      setIsDragging(false);
    } else if (e.touches.length === 1 && zoom > 1) {
      didDragRef.current = false;
      setIsDragging(true);
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: pan.x,
        panY: pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchStartRef.current.distance > 0) {
        const ratio = dist / pinchStartRef.current.distance;
        applyZoom(pinchStartRef.current.startZoom * ratio);
      }
    } else if (e.touches.length === 1 && dragStartRef.current && zoom > 1) {
      const dx = e.touches[0].clientX - dragStartRef.current.x;
      const dy = e.touches[0].clientY - dragStartRef.current.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        didDragRef.current = true;
      }
      setPan({
        x: dragStartRef.current.panX + dx,
        y: dragStartRef.current.panY + dy,
      });
    }
  };

  const handleTouchEnd = () => {
    pinchStartRef.current = null;
    dragStartRef.current = null;
    setIsDragging(false);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-950/95 backdrop-blur-md flex flex-col select-none animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`Ampliar foto de ${product.name}`}
    >
      {/* Top Toolbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between gap-3 px-3 sm:px-6 py-3 bg-slate-950/90 border-b border-slate-800/80 text-white shrink-0"
      >
        <div className="min-w-0 flex items-center gap-2.5">
          {hasMultiple && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-xs font-bold font-mono tabular-nums text-amber-400 shrink-0">
              <Images className="w-3.5 h-3.5" />
              {safeIndex + 1} / {images.length}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <p className="text-xs sm:text-sm font-bold text-white truncate">{product.name}</p>
              {(variantLabel || priceLabel) && (
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  {variantLabel && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-800 border border-slate-600 text-[11px] font-semibold text-slate-100">
                      {variantLabel}
                    </span>
                  )}
                  {priceLabel && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[11px] font-extrabold font-mono tabular-nums">
                      {priceLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              {zoom > 1
                ? 'Arrastra para moverte por la imagen · Clic para restablecer'
                : 'Haz clic en la foto, usa la rueda del mouse o pellizca para acercar'}
            </p>
          </div>
        </div>

        {/* Zoom & Close Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="inline-flex items-center bg-slate-900 border border-slate-700 rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= MIN_ZOOM}
              className="p-1.5 sm:p-2 rounded-lg text-slate-200 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              title="Alejar (-)"
              aria-label="Alejar foto"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-1.5 sm:px-2 text-xs font-mono font-bold tabular-nums text-amber-400 min-w-[46px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= MAX_ZOOM}
              className="p-1.5 sm:p-2 rounded-lg text-slate-200 hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              title="Acercar (+)"
              aria-label="Acercar foto"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            {zoom > 1 && (
              <button
                type="button"
                onClick={resetZoom}
                className="p-1.5 sm:p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer transition-colors"
                title="Restablecer tamaño (0)"
                aria-label="Restablecer zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors"
            title="Cerrar vista ampliada (Esc)"
            aria-label="Cerrar vista ampliada"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Cerrar</span>
          </button>
        </div>
      </div>

      {/* Main Zoomable Stage */}
      <div
        ref={stageRef}
        onClick={(e) => {
          if (e.target === stageRef.current && zoom <= 1) {
            onClose();
          } else {
            e.stopPropagation();
          }
        }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative flex-1 overflow-hidden flex items-center justify-center touch-none ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
        }`}
      >
        <img
          key={`lightbox-${product.id}-${safeIndex}`}
          src={getDisplayImageUrl(activeSrc)}
          alt={`${product.name} - Foto ampliada ${safeIndex + 1}`}
          draggable={false}
          onClick={handleImageClick}
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
          className={`max-w-[96vw] max-h-[82vh] w-auto h-auto object-contain rounded-lg shadow-2xl ${
            isDragging ? '' : 'transition-transform duration-150 ease-out'
          }`}
          referrerPolicy="no-referrer"
          onError={(e) => handleProductImageError(e, { ...product, imageUrl: activeSrc })}
        />

        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrev();
              }}
              className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-slate-900/85 hover:bg-amber-500 hover:text-slate-950 text-white border border-slate-700 flex items-center justify-center shadow-xl transition-colors cursor-pointer"
              aria-label="Foto anterior"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNext();
              }}
              className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-slate-900/85 hover:bg-amber-500 hover:text-slate-950 text-white border border-slate-700 flex items-center justify-center shadow-xl transition-colors cursor-pointer"
              aria-label="Foto siguiente"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}
      </div>

      {/* Bottom Thumbnail Strip (when multiple photos exist) */}
      {hasMultiple && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="px-4 py-3 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-center gap-2 overflow-x-auto shrink-0"
        >
          {images.map((imgSrc, idx) => (
            <button
              key={`lb-thumb-${idx}-${imgSrc.slice(0, 24)}`}
              type="button"
              onClick={() => onChangeIndex(idx)}
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer bg-slate-900 ${
                idx === safeIndex
                  ? 'border-amber-400 ring-2 ring-amber-400/40 scale-105'
                  : 'border-slate-700 opacity-65 hover:opacity-100 hover:border-slate-400'
              }`}
              title={`Ver foto ${idx + 1}`}
            >
              <img
                src={getDisplayImageUrl(imgSrc)}
                alt={`Miniatura ${idx + 1}`}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                onError={(e) => handleProductImageError(e, { ...product, imageUrl: imgSrc })}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
