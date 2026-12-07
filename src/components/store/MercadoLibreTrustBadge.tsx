import React from 'react';
import {
  BusinessSettings,
  DEFAULT_MERCADOLIBRE_REPUTATION,
  MercadoLibreMedal,
  MercadoLibreReputationConfig,
  MercadoLibreThermometerLevel,
} from '../../types';
import {
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  Pencil,
  ShieldCheck,
  Star,
} from 'lucide-react';

export function resolveMercadoLibreReputation(
  settings?: BusinessSettings | null
): MercadoLibreReputationConfig {
  const custom = settings?.mercadoLibreReputation;
  if (!custom || typeof custom !== 'object') {
    return {
      ...DEFAULT_MERCADOLIBRE_REPUTATION,
      sellerName: settings?.commercialName || DEFAULT_MERCADOLIBRE_REPUTATION.sellerName,
    };
  }
  const safeLevel = Number(custom.thermometerLevel);
  const thermometerLevel: MercadoLibreThermometerLevel =
    safeLevel >= 1 && safeLevel <= 5 ? (Math.round(safeLevel) as MercadoLibreThermometerLevel) : 5;

  return {
    ...DEFAULT_MERCADOLIBRE_REPUTATION,
    ...custom,
    enabled: custom.enabled !== false,
    profileUrl:
      typeof custom.profileUrl === 'string' && custom.profileUrl.trim()
        ? custom.profileUrl.trim()
        : DEFAULT_MERCADOLIBRE_REPUTATION.profileUrl,
    sellerId:
      typeof custom.sellerId === 'string' && custom.sellerId.trim()
        ? custom.sellerId.trim()
        : DEFAULT_MERCADOLIBRE_REPUTATION.sellerId,
    sellerName:
      typeof custom.sellerName === 'string' && custom.sellerName.trim()
        ? custom.sellerName.trim()
        : settings?.commercialName || DEFAULT_MERCADOLIBRE_REPUTATION.sellerName,
    thermometerLevel,
    salesCountLabel: typeof custom.salesCountLabel === 'string' ? custom.salesCountLabel.trim() : '',
    positiveRatingLabel:
      typeof custom.positiveRatingLabel === 'string' ? custom.positiveRatingLabel.trim() : '',
    yearsSellingLabel:
      typeof custom.yearsSellingLabel === 'string' ? custom.yearsSellingLabel.trim() : '',
    goodAttention: custom.goodAttention !== false,
    onTimeDelivery: custom.onTimeDelivery !== false,
  };
}

export const MERCADOLIBRE_MEDAL_META: Record<
  MercadoLibreMedal,
  {
    title: string;
    subtitle: string;
    shortLabel: string;
    badgeClass: string;
  }
> = {
  MERCADOLIDER_PLATINUM: {
    title: 'MercadoLíder Platinum',
    subtitle: '¡Es uno de los mejores del sitio!',
    shortLabel: 'MercadoLíder Platinum',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 border-emerald-300',
  },
  MERCADOLIDER_GOLD: {
    title: 'MercadoLíder Gold',
    subtitle: '¡Es uno de los mejores del sitio!',
    shortLabel: 'MercadoLíder Gold',
    badgeClass: 'bg-amber-400/20 text-amber-900 border-amber-300',
  },
  MERCADOLIDER: {
    title: 'MercadoLíder',
    subtitle: 'Vendedor destacado en MercadoLibre Venezuela',
    shortLabel: 'MercadoLíder',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 border-emerald-300',
  },
  VERIFIED_SELLER: {
    title: 'Vendedor Verificado',
    subtitle: 'Trayectoria comprobable en MercadoLibre Venezuela',
    shortLabel: 'Vendedor Verificado ML',
    badgeClass: 'bg-emerald-500/15 text-emerald-800 border-emerald-300',
  },
};

export const THERMOMETER_LEVEL_LABELS: Record<MercadoLibreThermometerLevel, string> = {
  5: 'Reputación en Verde (Excelente)',
  4: 'Reputación Verde Claro (Muy Buena)',
  3: 'Reputación Amarilla',
  2: 'Reputación Naranja',
  1: 'Reputación Roja',
};

const THERMOMETER_SEGMENTS: {
  level: MercadoLibreThermometerLevel;
  activeBg: string;
  inactiveBg: string;
  inactiveDarkBg: string;
}[] = [
  { level: 1, activeBg: 'bg-rose-500', inactiveBg: 'bg-rose-200/80', inactiveDarkBg: 'bg-rose-950/60' },
  { level: 2, activeBg: 'bg-orange-500', inactiveBg: 'bg-orange-200/80', inactiveDarkBg: 'bg-orange-950/60' },
  { level: 3, activeBg: 'bg-amber-400', inactiveBg: 'bg-amber-200/80', inactiveDarkBg: 'bg-amber-950/60' },
  { level: 4, activeBg: 'bg-lime-500', inactiveBg: 'bg-lime-200/80', inactiveDarkBg: 'bg-lime-950/60' },
  { level: 5, activeBg: 'bg-emerald-500', inactiveBg: 'bg-emerald-200/80', inactiveDarkBg: 'bg-emerald-950/60' },
];

export const MercadoLibreThermometer: React.FC<{
  level: MercadoLibreThermometerLevel;
  size?: 'xs' | 'sm' | 'md';
  dark?: boolean;
}> = ({ level, size = 'md', dark = false }) => {
  const activeHeight =
    size === 'xs' ? 'h-2' : size === 'sm' ? 'h-2.5' : 'h-3';
  const inactiveHeight =
    size === 'xs' ? 'h-1.5' : size === 'sm' ? 'h-1.5' : 'h-2';

  return (
    <div
      className="flex items-center gap-1 w-full"
      role="img"
      aria-label={THERMOMETER_LEVEL_LABELS[level]}
      title={THERMOMETER_LEVEL_LABELS[level]}
    >
      {THERMOMETER_SEGMENTS.map((seg) => {
        const isCurrent = seg.level === level;
        return (
          <div
            key={seg.level}
            className={`flex-1 rounded-xs transition-all ${
              isCurrent
                ? `${activeHeight} ${seg.activeBg} shadow-xs`
                : `${inactiveHeight} ${dark ? seg.inactiveDarkBg : seg.inactiveBg}`
            }`}
          />
        );
      })}
    </div>
  );
};

interface MercadoLibreTrustBadgeProps {
  settings: BusinessSettings;
  variant: 'hero' | 'compact' | 'section' | 'checkout';
  isAdmin?: boolean;
  onEditClick?: () => void;
  className?: string;
}

export const MercadoLibreTrustBadge: React.FC<MercadoLibreTrustBadgeProps> = ({
  settings,
  variant,
  isAdmin = false,
  onEditClick,
  className = '',
}) => {
  const rep = resolveMercadoLibreReputation(settings);
  if (!rep.enabled) return null;

  const medalMeta = MERCADOLIBRE_MEDAL_META[rep.medal] || MERCADOLIBRE_MEDAL_META.VERIFIED_SELLER;
  const hasStats = Boolean(rep.salesCountLabel || rep.positiveRatingLabel || rep.yearsSellingLabel);

  if (variant === 'hero') {
    return (
      <div
        className={`rounded-2xl bg-slate-900/90 backdrop-blur-md border border-yellow-400/35 shadow-2xl overflow-hidden text-white ${className}`}
      >
        {/* Top MercadoLibre Yellow Header Strip */}
        <div className="bg-[#FFE600] text-slate-950 px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-slate-950 text-[#FFE600] flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0 leading-tight">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-800 block">
                MercadoLibre Venezuela
              </span>
              <span className="text-xs font-black text-slate-950 truncate block">
                {medalMeta.title}
              </span>
            </div>
          </div>

          {isAdmin && onEditClick && (
            <button
              type="button"
              onClick={onEditClick}
              className="px-2 py-1 rounded-md bg-slate-950/10 hover:bg-slate-950/20 text-slate-950 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shrink-0"
              title="Actualizar tus métricas reales de MercadoLibre"
            >
              <Pencil className="w-3 h-3" />
              <span>Editar</span>
            </button>
          )}
        </div>

        <div className="p-4 space-y-3.5">
          {/* Seller subtitle + Thermometer */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{THERMOMETER_LEVEL_LABELS[rep.thermometerLevel]}</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                ID #{rep.sellerId}
              </span>
            </div>

            <MercadoLibreThermometer level={rep.thermometerLevel} size="md" dark />
          </div>

          {/* Optional Owner-Verified Stats Row */}
          {hasStats && (
            <div className="grid grid-cols-3 gap-2 pt-1">
              {rep.salesCountLabel && (
                <div className="rounded-lg bg-slate-800/80 border border-slate-700/80 px-2.5 py-2 text-center">
                  <span className="text-sm font-extrabold font-mono text-white block leading-none tabular-nums">
                    {rep.salesCountLabel}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-1">Ventas ML</span>
                </div>
              )}
              {rep.positiveRatingLabel && (
                <div className="rounded-lg bg-slate-800/80 border border-slate-700/80 px-2.5 py-2 text-center">
                  <span className="text-sm font-extrabold font-mono text-emerald-400 block leading-none tabular-nums">
                    {rep.positiveRatingLabel}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-1">Positivas</span>
                </div>
              )}
              {rep.yearsSellingLabel && (
                <div className="rounded-lg bg-slate-800/80 border border-slate-700/80 px-2.5 py-2 text-center">
                  <span className="text-sm font-extrabold font-mono text-amber-300 block leading-none tabular-nums">
                    {rep.yearsSellingLabel}
                  </span>
                  <span className="text-[10px] text-slate-400 block mt-1">En ML</span>
                </div>
              )}
            </div>
          )}

          {/* Service Guarantee Pillars */}
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2 text-[11px] text-slate-200">
            {rep.goodAttention && (
              <div className="flex items-center gap-1.5 bg-slate-800/60 border border-slate-700/60 rounded-lg px-2.5 py-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Brinda buena atención</span>
              </div>
            )}
            {rep.onTimeDelivery && (
              <div className="flex items-center gap-1.5 bg-slate-800/60 border border-slate-700/60 rounded-lg px-2.5 py-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Despacha a tiempo</span>
              </div>
            )}
          </div>

          {rep.highlightNote && (
            <p className="text-[11px] text-slate-300 leading-relaxed">
              {rep.highlightNote}
            </p>
          )}

          {/* Direct Verification CTA */}
          <a
            href={rep.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-3.5 rounded-xl bg-[#FFE600] hover:bg-yellow-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <Star className="w-3.5 h-3.5 fill-slate-950 shrink-0" />
            <span>Ver nuestra reputación en MercadoLibre</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </div>
    );
  }

  if (variant === 'section') {
    return (
      <div
        className={`rounded-2xl border border-yellow-300 bg-gradient-to-r from-[#FFFBE6] via-white to-emerald-50/60 p-4 sm:p-5 shadow-xs ${className}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#FFE600] border border-yellow-400 text-slate-950 flex items-center justify-center shrink-0 shadow-2xs">
              <Award className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FFE600] text-slate-950">
                  MercadoLibre Venezuela
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded border ${medalMeta.badgeClass}`}
                >
                  {medalMeta.title}
                </span>
                {rep.salesCountLabel && (
                  <span className="text-xs font-bold font-mono text-slate-900">
                    {rep.salesCountLabel} ventas
                  </span>
                )}
                {rep.positiveRatingLabel && (
                  <span className="text-xs font-bold font-mono text-emerald-700">
                    · {rep.positiveRatingLabel} positivas
                  </span>
                )}
                {rep.yearsSellingLabel && (
                  <span className="text-xs font-semibold text-slate-600">
                    · {rep.yearsSellingLabel}
                  </span>
                )}
              </div>

              <h3 className="text-sm sm:text-base font-extrabold text-slate-950 leading-snug">
                Compra con total confianza: verifica nuestra reputación real en MercadoLibre
              </h3>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                <div className="w-36 shrink-0">
                  <MercadoLibreThermometer level={rep.thermometerLevel} size="sm" />
                </div>
                {rep.goodAttention && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Brinda buena atención</span>
                  </span>
                )}
                {rep.onTimeDelivery && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Despacha sus productos a tiempo</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isAdmin && onEditClick && (
              <button
                type="button"
                onClick={onEditClick}
                className="px-3 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Editar métricas</span>
              </button>
            )}
            <a
              href={rep.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-[#FFE600] hover:bg-yellow-300 text-slate-950 border border-yellow-400 font-extrabold text-xs inline-flex items-center gap-2 transition-colors shadow-2xs whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Verificar perfil en MercadoLibre</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  // 'compact' (Product Detail Modal) & 'checkout' (CartDrawer)
  return (
    <div
      className={`rounded-xl border border-yellow-300 bg-[#FFFDF0] px-3 py-2.5 flex items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[#FFE600] border border-yellow-400 text-slate-950 flex items-center justify-center shrink-0">
          <Award className="w-4 h-4" />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 leading-tight">
            <span className="text-[11px] font-extrabold text-slate-950">
              {medalMeta.shortLabel}
            </span>
            {rep.salesCountLabel && (
              <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                {rep.salesCountLabel} ventas
              </span>
            )}
            {rep.positiveRatingLabel && (
              <span className="text-[10px] font-mono font-bold text-emerald-800">
                {rep.positiveRatingLabel} positivas
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="w-24 shrink-0">
              <MercadoLibreThermometer level={rep.thermometerLevel} size="xs" />
            </div>
            <span className="text-[10px] text-slate-600 truncate">
              {variant === 'checkout'
                ? 'Compra respaldada por nuestra reputación real'
                : 'Reputación comprobable en MercadoLibre'}
            </span>
          </div>
        </div>
      </div>

      <a
        href={rep.profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="px-2.5 py-1.5 rounded-lg bg-[#FFE600] hover:bg-yellow-300 text-slate-950 border border-yellow-400 text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap"
        title="Abrir nuestro perfil oficial en MercadoLibre Venezuela para verificar reputación"
      >
        <span>Ver ML</span>
        <ExternalLink className="w-3 h-3" />
      </a>
    </div>
  );
};
