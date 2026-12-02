import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  LogOut,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import {
  GoogleDriveAuthState,
  GoogleDriveAuthError,
  getGoogleDriveAuthState,
  subscribeGoogleDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from '../../services/googleDriveService';

interface GoogleDriveConnectCardProps {
  compact?: boolean;
  className?: string;
}

interface UnauthorizedDomainInfo {
  domain: string;
  projectId: string;
}

export const GoogleDriveConnectCard: React.FC<GoogleDriveConnectCardProps> = ({
  compact = false,
  className = '',
}) => {
  const [driveState, setDriveState] = useState<GoogleDriveAuthState>(() =>
    getGoogleDriveAuthState()
  );
  const [isConnecting, setIsConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<UnauthorizedDomainInfo | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  useEffect(() => {
    return subscribeGoogleDriveAuth((next) => {
      setDriveState(next);
      if (next.connected) {
        setErrorMsg(null);
        setUnauthorizedDomain(null);
      }
    });
  }, []);

  const handleConnect = async () => {
    setErrorMsg(null);
    setUnauthorizedDomain(null);
    setIsConnecting(true);
    try {
      await signInWithGoogleDrive();
    } catch (err: any) {
      if (
        err instanceof GoogleDriveAuthError &&
        err.code === 'auth/unauthorized-domain' &&
        err.domain
      ) {
        setUnauthorizedDomain({
          domain: err.domain,
          projectId: err.projectId || 'gen-lang-client-0304240287',
        });
      }
      setErrorMsg(err?.message || 'No se pudo conectar con Google Drive.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain?.domain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain.domain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDisconnect = async () => {
    setErrorMsg(null);
    setUnauthorizedDomain(null);
    try {
      await signOutGoogleDrive();
    } catch (err: any) {
      setErrorMsg(err?.message || 'No se pudo desconectar Google Drive.');
    }
  };

  const renderErrorBlock = () => {
    if (!errorMsg) return null;

    if (unauthorizedDomain) {
      const consoleUrl = `https://console.firebase.google.com/project/${encodeURIComponent(
        unauthorizedDomain.projectId
      )}/authentication/settings`;

      return (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-900 space-y-2 text-left">
          <div className="flex items-start gap-1.5 font-semibold">
            <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
            <span>
              Este dominio aún no está autorizado para iniciar sesión con Google Drive:
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <code className="px-2 py-0.5 rounded bg-white border border-rose-200 font-mono text-[10px] font-bold text-slate-900 break-all">
              {unauthorizedDomain.domain}
            </code>
            <button
              type="button"
              onClick={handleCopyDomain}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold text-[10px] cursor-pointer"
            >
              {copiedDomain ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copiar dominio</span>
                </>
              )}
            </button>
          </div>
          <p className="text-[10px] text-rose-800 leading-relaxed">
            Agrégalo en <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>{' '}
            (proyecto <code className="font-mono font-bold">{unauthorizedDomain.projectId}</code>) y recarga la página.
          </p>
          <a
            href={consoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-700 hover:bg-rose-800 text-white font-bold text-[10px] transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Abrir Dominios Autorizados en Firebase</span>
          </a>
        </div>
      );
    }

    return (
      <p className="text-[11px] text-rose-700 font-semibold flex items-start gap-1.5 text-left">
        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{errorMsg}</span>
      </p>
    );
  };

  const googleButton = (
    <button
      type="button"
      onClick={handleConnect}
      disabled={isConnecting}
      className="inline-flex items-center justify-center gap-2.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 active:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-xs shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
    >
      {isConnecting ? (
        <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
      ) : (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
        </svg>
      )}
      <span>
        {isConnecting
          ? 'Conectando...'
          : driveState.needsReconnect
            ? 'Reconectar con Google Drive'
            : 'Iniciar sesión con Google Drive'}
      </span>
    </button>
  );

  if (compact) {
    if (driveState.connected) {
      return (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] ${className}`}
        >
          <div className="flex items-center gap-1.5 text-emerald-900 font-semibold min-w-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="truncate">
              Google Drive conectado{driveState.userEmail ? ` (${driveState.userEmail})` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 hover:text-rose-700 cursor-pointer shrink-0"
          >
            <LogOut className="w-3 h-3" />
            <span>Desconectar</span>
          </button>
        </div>
      );
    }

    return (
      <div
        className={`p-2.5 rounded-lg bg-sky-50/80 border border-sky-200 space-y-2 ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-sky-950 font-semibold">
            <Cloud className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span>
              {driveState.needsReconnect
                ? 'Vuelve a conectar Google Drive para subir fotos en esta sesión.'
                : 'Conecta tu Google Drive para subir fotos directamente desde tu PC o celular.'}
            </span>
          </div>
          {googleButton}
        </div>
        {renderErrorBlock()}
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {driveState.connected ? (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-emerald-950 truncate">
                Google Drive conectado y listo para subir fotos
              </p>
              <p className="text-[11px] text-emerald-800 truncate">
                {driveState.userName ? `${driveState.userName} · ` : ''}
                {driveState.userEmail || 'Cuenta de Google activa'} · Carpeta:{' '}
                <strong>Servimotos Fotos</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDisconnect}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-700 hover:text-rose-700 font-semibold text-xs cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Desconectar</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="space-y-0.5 max-w-md">
            <p className="text-xs font-bold text-slate-900">
              {driveState.needsReconnect
                ? 'Sesión de Google Drive pendiente de reconexión'
                : 'Conecta tu cuenta de Google Drive'}
            </p>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Las fotos que subas se guardan en una carpeta exclusiva{' '}
              <strong>Servimotos Fotos</strong> en tu Google Drive y quedan visibles en todos los
              dispositivos sin bloqueos en Venezuela.
            </p>
          </div>
          {googleButton}
        </div>
      )}

      {renderErrorBlock()}
    </div>
  );
};
