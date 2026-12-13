import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  CheckCircle2,
  RefreshCw,
  LogOut,
  X,
  Smartphone,
  Monitor,
  AlertTriangle,
  Upload,
  Download,
  GitMerge,
  ShieldCheck
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';

export interface SyncConflictInfo {
  localCounts: { companies: number; invoices: number; payments: number };
  cloudCounts: { companies: number; invoices: number; payments: number };
}

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  localCounts: { companies: number; invoices: number; payments: number };
  syncConflict: SyncConflictInfo | null;
  onResolveConflict: (choice: 'use_cloud' | 'merge' | 'upload_local') => Promise<void>;
  onForceUploadLocal: () => Promise<void>;
  syncErrorMessage: string | null;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  onClose,
  localCounts,
  syncConflict,
  onResolveConflict,
  onForceUploadLocal,
  syncErrorMessage
}) => {
  const {
    user,
    syncStatus,
    authError,
    isSigningIn,
    signInWithGoogle,
    logout,
    clearAuthError
  } = useFirebase();

  const [isBusy, setIsBusy] = useState(false);
  const [confirmUpload, setConfirmUpload] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSignIn = async () => {
    clearAuthError();
    setActionFeedback(null);
    await signInWithGoogle();
  };

  const handleLogout = async () => {
    setIsBusy(true);
    try {
      await logout();
      setConfirmUpload(false);
      setActionFeedback(null);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConflictAction = async (choice: 'use_cloud' | 'merge' | 'upload_local') => {
    setIsBusy(true);
    setActionFeedback(null);
    try {
      await onResolveConflict(choice);
      setActionFeedback('Senkronizasyon başarıyla tamamlandı.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleForceUpload = async () => {
    setIsBusy(true);
    setActionFeedback(null);
    try {
      await onForceUploadLocal();
      setConfirmUpload(false);
      setActionFeedback('Bu cihazdaki tüm veriler buluta aktarıldı.');
    } finally {
      setIsBusy(false);
    }
  };

  const renderStatusBanner = () => {
    if (!user) {
      return (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-amber-950/40 border border-amber-700/60 text-amber-200">
          <CloudOff className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="text-xs">
            <p className="font-bold text-amber-100">Bulut Senkronizasyonu Kapalı</p>
            <p className="text-amber-200/80 mt-0.5">
              Verileriniz şu an yalnızca bu cihazda saklanıyor. Bilgisayar ve telefon arasında eşitlemek için Google ile giriş yapın.
            </p>
          </div>
        </div>
      );
    }

    if (!user.emailVerified) {
      return (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-rose-950/50 border border-rose-700/60 text-rose-200">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          <div className="text-xs">
            <p className="font-bold text-rose-100">E-posta Doğrulaması Gerekli</p>
            <p className="text-rose-200/80 mt-0.5">
              Güvenlik kuralları gereği bulut senkronizasyonu yalnızca doğrulanmış Google hesaplarıyla çalışır.
            </p>
          </div>
        </div>
      );
    }

    if (syncStatus === 'error' || syncErrorMessage) {
      return (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-rose-950/50 border border-rose-700/60 text-rose-200">
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          <div className="text-xs break-words">
            <p className="font-bold text-rose-100">Senkronizasyon Hatası</p>
            <p className="text-rose-200/80 mt-0.5">
              {syncErrorMessage || 'Bulut bağlantısı sırasında bir sorun oluştu.'}
            </p>
          </div>
        </div>
      );
    }

    if (syncStatus === 'connecting' || syncStatus === 'syncing') {
      return (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-sky-950/40 border border-sky-700/60 text-sky-200">
          <RefreshCw className="w-5 h-5 text-sky-400 animate-spin shrink-0" />
          <div className="text-xs">
            <p className="font-bold text-sky-100">
              {syncStatus === 'connecting' ? 'Buluta Bağlanılıyor...' : 'Veriler Senkronize Ediliyor...'}
            </p>
            <p className="text-sky-200/80 mt-0.5">
              Değişiklikler tüm cihazlarınıza aktarılıyor.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-700/60 text-emerald-200">
        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
        <div className="text-xs">
          <p className="font-bold text-emerald-100">Canlı Bulut Senkronizasyonu Aktif</p>
          <p className="text-emerald-200/80 mt-0.5">
            Windows bilgisayarınız ve telefonunuz aynı veritabanını anlık olarak paylaşıyor.
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
      <div className="bg-[#181e26] border border-slate-700 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden text-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#141920]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-400">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-sm text-white">Bulut Senkronizasyonu (PC ↔ Telefon)</h2>
              <p className="text-[11px] text-slate-400">Tüm cihazlarda anlık ortak veri erişimi</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {renderStatusBanner()}

          {authError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700 text-xs text-rose-200">
              {authError}
            </div>
          )}

          {actionFeedback && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700 text-xs text-emerald-200">
              {actionFeedback}
            </div>
          )}

          {!user ? (
            <>
              {/* Step by step guide */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 space-y-3 text-xs text-slate-300">
                <h3 className="font-bold text-white text-xs flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Bilgisayar ve Telefon Nasıl Bağlanır?</span>
                </h3>
                <div className="flex items-start gap-2.5">
                  <Monitor className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-white">1. Windows Masaüstü:</strong> Google hesabınızla giriş yapın. Bilgisayarınızdaki mevcut {localCounts.companies} şirket, {localCounts.invoices} fatura ve {localCounts.payments} ödeme kaydı otomatik olarak buluta aktarılır.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-white">2. Cep Telefonu (PWA):</strong> Uygulamayı telefonunuza yükleyip <strong className="text-white">aynı Google hesabıyla</strong> giriş yapın. Tüm kayıtlar anında telefonunuza gelir ve iki cihaz birbirini canlı günceller.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isSigningIn}
                onClick={handleSignIn}
                className="w-full py-3 px-4 bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-bold rounded-xl text-xs flex items-center justify-center gap-2.5 shadow-lg transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.585-5.17 3.585-8.97z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.5v3.14C3.475 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.535 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.5C.55 8.51 0 10.67 0 12s.55 3.49 1.5 5.38l4.035-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0 7.565 0 3.475 2.7 1.5 6.62l4.035 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                <span>
                  {isSigningIn ? 'Google Hesabı Açılıyor...' : 'Google ile Giriş Yap ve Senkronize Et'}
                </span>
              </button>
            </>
          ) : (
            <>
              {/* Connected User Info */}
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900 border border-slate-800">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Kullanıcı'}
                      className="w-10 h-10 rounded-full border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-sky-600 flex items-center justify-center font-bold text-white text-sm shrink-0">
                      {(user.email || 'K')[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-white truncate">
                      {user.displayName || 'Google Hesabı'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate font-mono">
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 border border-slate-700 hover:border-rose-700 text-slate-300 hover:text-rose-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Çıkış</span>
                </button>
              </div>

              {/* Conflict Resolution Section */}
              {syncConflict ? (
                <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-600/70 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-bold text-amber-100">
                        Hem Bu Cihazda Hem Bulutta Veri Bulundu
                      </p>
                      <p className="text-amber-200/80 mt-0.5">
                        Veri kaybını önlemek için lütfen hangi verinin kullanılacağını seçin:
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-slate-900/90 border border-slate-700">
                      <span className="text-slate-400 block mb-1">Bu Cihaz (Yerel)</span>
                      <span className="font-bold text-white font-mono block">
                        {syncConflict.localCounts.companies} Şirket
                      </span>
                      <span className="text-slate-300 font-mono">
                        {syncConflict.localCounts.invoices} Fatura / {syncConflict.localCounts.payments} Ödeme
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-900/90 border border-sky-800/70">
                      <span className="text-sky-300 block mb-1">Bulut (Diğer Cihazlar)</span>
                      <span className="font-bold text-white font-mono block">
                        {syncConflict.cloudCounts.companies} Şirket
                      </span>
                      <span className="text-slate-300 font-mono">
                        {syncConflict.cloudCounts.invoices} Fatura / {syncConflict.cloudCounts.payments} Ödeme
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleConflictAction('use_cloud')}
                      className="w-full py-2.5 px-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Buluttaki Verileri İndir ve Kullan (Önerilen)</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleConflictAction('merge')}
                      className="w-full py-2.5 px-3 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <GitMerge className="w-4 h-4" />
                      <span>Birleştir (İki Cihazdaki Farklı Kayıtları Koru)</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleConflictAction('upload_local')}
                      className="w-full py-2 px-3 bg-slate-800 hover:bg-rose-900/70 border border-slate-700 hover:border-rose-700 disabled:opacity-50 text-slate-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Bu Cihazdaki Verileri Buluta Yaz (Bulutu Ez)</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Normal Active Sync Info & Manual Force Push */
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Şirket</span>
                      <span className="font-bold text-sm text-white font-mono">
                        {localCounts.companies}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Fatura</span>
                      <span className="font-bold text-sm text-white font-mono">
                        {localCounts.invoices}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Ödeme</span>
                      <span className="font-bold text-sm text-white font-mono">
                        {localCounts.payments}
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Telefonunuzdan veya başka bir bilgisayardan <strong className="text-slate-200">{user.email}</strong> hesabıyla giriş yaptığınızda tüm bu veriler otomatik olarak açılır ve yapılan her değişiklik saniyeler içinde eşitlenir.
                  </p>

                  {!confirmUpload ? (
                    <button
                      type="button"
                      onClick={() => setConfirmUpload(true)}
                      className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-xl text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      <span>Yerel Verileri Buluta Yeniden Yükle</span>
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-900 border border-amber-700/60 space-y-2">
                      <p className="text-[11px] text-amber-200">
                        Bu cihazdaki mevcut tüm kayıtlar bulut veritabanının üzerine yazılacaktır. Onaylıyor musunuz?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={handleForceUpload}
                          className="flex-1 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          {isBusy ? 'Aktarılıyor...' : 'Evet, Buluta Yaz'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmUpload(false)}
                          className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs cursor-pointer"
                        >
                          İptal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#141920] border-t border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
};
