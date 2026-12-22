import React, { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  encodeEan8Bits,
  encodeEan13Bits,
  isValidEan8,
  isValidEan13,
} from '../../utils/codeGenerator';

interface BarcodePreviewProps {
  code: string;
  label?: string;
  sku?: string;
  compact?: boolean;
  onCopied?: (msg: string) => void;
}

const isGuardModule = (index: number, isEan8: boolean): boolean =>
  isEan8
    ? index < 3 || (index >= 31 && index < 36) || index >= 64
    : index < 3 || (index >= 45 && index < 50) || index >= 92;

export const BarcodePreview: React.FC<BarcodePreviewProps> = ({
  code,
  label,
  sku,
  compact = false,
  onCopied,
}) => {
  const [copied, setCopied] = useState(false);
  const clean = (code || '').trim();
  const isEan8 = isValidEan8(clean);
  const isEan13 = !isEan8 && isValidEan13(clean);
  const bits = isEan8
    ? encodeEan8Bits(clean)
    : isEan13
    ? encodeEan13Bits(clean)
    : null;

  if ((!isEan8 && !isEan13) || !bits) return null;

  const moduleCount = isEan8 ? 67 : 95;
  const moduleWidth = compact ? (isEan8 ? 2 : 1.6) : isEan8 ? 2.4 : 2;
  const quietLeft = (isEan8 ? 7 : 10) * moduleWidth;
  const quietRight = (isEan8 ? 7 : 10) * moduleWidth;
  const barHeight = compact ? 38 : 48;
  const guardExtra = compact ? 6 : 8;
  const topPad = compact ? 6 : 8;
  const textBaseline = topPad + barHeight + (compact ? 12 : 14);
  const totalWidth = quietLeft + moduleCount * moduleWidth + quietRight;
  const totalHeight = textBaseline + (compact ? 4 : 6);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(clean);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = clean;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // ignore
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    if (onCopied) onCopied(`Código de barra copiado: ${clean}`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPng = () => {
    const scale = 3;
    const headerLines = (label || sku) ? (label && sku ? 2 : 1) : 0;
    const headerHeight = headerLines > 0 ? headerLines * 14 + 6 : 0;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(totalWidth * scale);
    canvas.height = Math.round((totalHeight + headerHeight) * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, totalWidth, totalHeight + headerHeight);

    let yOffset = 0;
    if (label) {
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 9.5px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label.trim().slice(0, 34), totalWidth / 2, 13);
      yOffset += 14;
    }
    if (sku) {
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 8.5px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`SKU: ${sku.trim()}`, totalWidth / 2, yOffset + 12);
      yOffset += 13;
    }
    if (headerHeight > 0) {
      yOffset = headerHeight;
    }

    ctx.fillStyle = '#000000';
    for (let i = 0; i < bits.length; i += 1) {
      if (bits[i] === '1') {
        const h = isGuardModule(i, isEan8) ? barHeight + guardExtra : barHeight;
        ctx.fillRect(quietLeft + i * moduleWidth, yOffset + topPad, moduleWidth, h);
      }
    }

    ctx.font = 'bold 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    if (isEan8) {
      ctx.fillText(clean.slice(0, 4), quietLeft + 17 * moduleWidth, yOffset + textBaseline);
      ctx.fillText(clean.slice(4, 8), quietLeft + 50 * moduleWidth, yOffset + textBaseline);
    } else {
      ctx.fillText(clean[0], quietLeft / 2, yOffset + textBaseline);
      ctx.fillText(
        clean.slice(1, 7),
        quietLeft + 24 * moduleWidth,
        yOffset + textBaseline
      );
      ctx.fillText(
        clean.slice(7, 13),
        quietLeft + 71 * moduleWidth,
        yOffset + textBaseline
      );
    }

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `barcode-${sku ? `${sku.trim()}-` : ''}${clean}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      className={`rounded-lg border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
        compact ? 'p-2' : 'p-2.5 px-3'
      }`}
    >
      <div className="flex flex-col items-center sm:items-start min-w-0">
        <svg
          width={totalWidth}
          height={totalHeight}
          viewBox={`0 0 ${totalWidth} ${totalHeight}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={`Código de barra ${isEan8 ? 'EAN-8' : 'EAN-13'} ${clean}`}
          className="max-w-full h-auto bg-white"
        >
          <rect x={0} y={0} width={totalWidth} height={totalHeight} fill="#FFFFFF" />
          {bits.split('').map((bit, i) => {
            if (bit !== '1') return null;
            const h = isGuardModule(i, isEan8) ? barHeight + guardExtra : barHeight;
            return (
              <rect
                key={i}
                x={quietLeft + i * moduleWidth}
                y={topPad}
                width={moduleWidth}
                height={h}
                fill="#000000"
              />
            );
          })}
          {isEan8 ? (
            <>
              <text
                x={quietLeft + 17 * moduleWidth}
                y={textBaseline}
                textAnchor="middle"
                fill="#000000"
                fontSize={compact ? 10 : 11.5}
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {clean.slice(0, 4)}
              </text>
              <text
                x={quietLeft + 50 * moduleWidth}
                y={textBaseline}
                textAnchor="middle"
                fill="#000000"
                fontSize={compact ? 10 : 11.5}
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {clean.slice(4, 8)}
              </text>
            </>
          ) : (
            <>
              <text
                x={quietLeft / 2}
                y={textBaseline}
                textAnchor="middle"
                fill="#000000"
                fontSize={compact ? 9 : 11}
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {clean[0]}
              </text>
              <text
                x={quietLeft + 24 * moduleWidth}
                y={textBaseline}
                textAnchor="middle"
                fill="#000000"
                fontSize={compact ? 9 : 11}
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {clean.slice(1, 7)}
              </text>
              <text
                x={quietLeft + 71 * moduleWidth}
                y={textBaseline}
                textAnchor="middle"
                fill="#000000"
                fontSize={compact ? 9 : 11}
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {clean.slice(7, 13)}
              </text>
            </>
          )}
        </svg>
        {!compact && (
          <span className="text-[10px] text-emerald-700 font-semibold mt-0.5">
            {isEan8
              ? 'EAN-8 corto · legible por cualquier lector láser o cámara'
              : 'EAN-13 estándar · legible por cualquier lector láser o cámara'}
          </span>
        )}
      </div>

      <div className="flex sm:flex-col items-center sm:items-stretch justify-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[10px] font-bold cursor-pointer"
        >
          {copied ? (
            <Check className="w-3 h-3 text-emerald-600 shrink-0" />
          ) : (
            <Copy className="w-3 h-3 shrink-0" />
          )}
          <span>{copied ? 'Copiado' : 'Copiar'}</span>
        </button>
        <button
          type="button"
          onClick={handleDownloadPng}
          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-[10px] font-bold cursor-pointer"
          title="Descargar etiqueta PNG lista para imprimir"
        >
          <Download className="w-3 h-3 shrink-0" />
          <span>PNG</span>
        </button>
      </div>
    </div>
  );
};
