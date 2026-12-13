import React, { useState, useMemo } from 'react';
import { CompanyAccount, CompanySummary } from '../types';
import { formatCurrencyTRY } from '../services/storageService';
import { Plus, ArrowUpRight, Rows, PlusCircle, Building2, LayoutGrid, Table2 } from 'lucide-react';

interface CompanyGridProps {
  summaries: CompanySummary[];
  onSelectCompany: (company: CompanyAccount) => void;
  onAddCompanyAtSlot?: (row: number, col: number) => void;
  searchQuery?: string;
  activeFilter?: 'all' | 'debt' | 'credit' | 'zero';
  currency?: string;
}

const TOTAL_COLS = 11;

export const CompanyGrid: React.FC<CompanyGridProps> = ({
  summaries,
  onSelectCompany,
  onAddCompanyAtSlot,
  searchQuery = '',
  activeFilter = 'all',
  currency = '₺'
}) => {
  const maxExistingRow = summaries.reduce((max, s) => Math.max(max, s.company.gridRow), 4);
  const [extraRows, setExtraRows] = useState(0);
  const [mobileMatrixMode, setMobileMatrixMode] = useState<'cards' | 'matrix'>('cards');
  const totalRows = Math.max(4, maxExistingRow + extraRows);

  // Build 2D lookup map [row][col]
  const slotMap = new Map<string, CompanySummary>();
  for (const s of summaries) {
    slotMap.set(`${s.company.gridRow}-${s.company.gridCol}`, s);
  }

  // Filter helper
  const matchesFilter = (s: CompanySummary) => {
    if (activeFilter === 'debt' && s.balance <= 0) return false;
    if (activeFilter === 'credit' && s.balance >= 0) return false;
    if (activeFilter === 'zero' && Math.abs(s.balance) > 0.001) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return s.company.name.toLowerCase().includes(q);
    }
    return true;
  };

  // Ordered summaries for mobile touch card layout
  const mobileFilteredSummaries = useMemo(() => {
    return [...summaries]
      .filter((s) => matchesFilter(s))
      .sort((a, b) => a.company.gridRow - b.company.gridRow || a.company.gridCol - b.company.gridCol);
  }, [summaries, activeFilter, searchQuery]);

  // Helper for balance cell background color
  const getBalanceStyle = (balance: number) => {
    if (Math.abs(balance) < 0.001) {
      return {
        bg: 'bg-white',
        text: 'text-slate-900',
        label: 'Kapalı'
      };
    } else if (balance > 0) {
      if (balance > 200000) {
        return {
          bg: 'bg-[#fca5a5]',
          text: 'text-black font-extrabold',
          label: 'Borçlu'
        };
      }
      return {
        bg: 'bg-[#fee2e2]',
        text: 'text-black font-bold',
        label: 'Borçlu'
      };
    } else {
      return {
        bg: 'bg-[#bbf7d0]',
        text: 'text-black font-bold',
        label: 'Alacaklı'
      };
    }
  };

  return (
    <div className="w-full pb-8 px-3 sm:px-4">
      {/* Mobile Layout Switcher (Touch Cards vs Classic 11-Col Matrix) */}
      <div className="md:hidden flex items-center justify-between mb-2.5 px-1">
        <span className="text-[11px] font-semibold text-slate-400">
          {mobileFilteredSummaries.length} Şirket Gösteriliyor
        </span>
        <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setMobileMatrixMode('cards')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              mobileMatrixMode === 'cards'
                ? 'bg-slate-700 text-white font-semibold'
                : 'text-slate-400'
            }`}
          >
            <LayoutGrid className="w-3 h-3" />
            <span>Mobil Kart</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMatrixMode('matrix')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              mobileMatrixMode === 'matrix'
                ? 'bg-slate-700 text-white font-semibold'
                : 'text-slate-400'
            }`}
          >
            <Table2 className="w-3 h-3" />
            <span>11 Sütun</span>
          </button>
        </div>
      </div>

      {/* MOBILE TOUCH CARDS VIEW (< md when mobileMatrixMode === 'cards') */}
      {mobileMatrixMode === 'cards' && (
        <div className="md:hidden space-y-3">
          {summaries.length === 0 ? (
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-700 text-center text-slate-300 flex flex-col items-center justify-center gap-2.5">
              <Building2 className="w-9 h-9 text-sky-400 opacity-80" />
              <h3 className="font-bold text-white text-sm">Kayıtlı Şirket Yok</h3>
              <p className="text-xs text-slate-400">
                İlk cari kartınızı eklemek için aşağıdaki butona dokunun.
              </p>
              <button
                type="button"
                onClick={() => onAddCompanyAtSlot && onAddCompanyAtSlot(1, 1)}
                className="mt-1 min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>İlk Şirketi Ekle</span>
              </button>
            </div>
          ) : mobileFilteredSummaries.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 text-center text-xs text-slate-400">
              Arama veya filtre kriterine uyan şirket bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {mobileFilteredSummaries.map((summary) => {
                const balStyle = getBalanceStyle(summary.balance);
                return (
                  <button
                    key={summary.company.id}
                    type="button"
                    onClick={() => onSelectCompany(summary.company)}
                    className="flex flex-col border-[1.5px] border-black rounded-lg overflow-hidden shadow-md active:scale-[0.98] transition-transform text-left cursor-pointer"
                  >
                    <div className="w-full min-h-[44px] px-2 py-1.5 bg-[#dbeafe] border-b border-black flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-[#1e3a8a] uppercase leading-tight line-clamp-2">
                        {summary.company.name}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#1e3a8a] shrink-0 opacity-70" />
                    </div>
                    <div
                      className={`w-full min-h-[40px] px-2 py-1.5 flex items-center justify-between gap-1 tabular-nums ${balStyle.bg}`}
                    >
                      <span className="text-[10px] text-slate-700 font-mono">
                        S{summary.company.gridRow}:{summary.company.gridCol}
                      </span>
                      <span className={`text-xs font-mono ${balStyle.text} truncate`}>
                        {formatCurrencyTRY(summary.balance, currency)}
                      </span>
                    </div>
                  </button>
                );
              })}

              {onAddCompanyAtSlot && (
                <button
                  type="button"
                  onClick={() => {
                    const nextRow = summaries.length % 11 === 0 ? maxExistingRow + 1 : maxExistingRow;
                    const nextCol = (summaries.length % 11) + 1;
                    onAddCompanyAtSlot(nextRow, nextCol);
                  }}
                  className="min-h-[84px] flex flex-col items-center justify-center gap-1 border border-dashed border-slate-600 bg-slate-800/40 hover:bg-slate-800/70 rounded-lg text-slate-300 text-xs font-semibold cursor-pointer active:scale-[0.98]"
                >
                  <Plus className="w-5 h-5 text-sky-400" />
                  <span>+ Şirket Ekle</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* DESKTOP 11-COLUMN MATRIX (always visible on md+, or on mobile when user toggles '11 Sütun') */}
      <div className={`overflow-x-auto ${mobileMatrixMode === 'matrix' ? 'block' : 'hidden md:block'}`}>
        <div className="min-w-[1240px] max-w-[1650px] mx-auto bg-[#8b93a0] p-4 sm:p-5 rounded-xl border border-slate-700 shadow-2xl">
          {/* Empty state reminder if no companies exist yet */}
          {summaries.length === 0 && (
            <div className="mb-4 p-4 rounded-lg bg-slate-900/90 border border-slate-700 text-center text-slate-300 flex flex-col items-center justify-center gap-2">
              <Building2 className="w-8 h-8 text-sky-400 opacity-80" />
              <h3 className="font-bold text-white text-sm">Veritabanınız Başlatıldı (Kayıtlı Şirket Yok)</h3>
              <p className="text-xs text-slate-400 max-w-lg">
                Tablodaki boş kutulara tıklayarak veya aşağıdaki "+ Yeni Şirket Ekle" butonunu kullanarak ilk cari kartınızı eklemeye başlayabilirsiniz.
              </p>
              <button
                onClick={() => onAddCompanyAtSlot && onAddCompanyAtSlot(1, 1)}
                className="mt-1 px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs flex items-center gap-1.5 shadow transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>İlk Şirketi Ekle (Satır 1, Sütun 1)</span>
              </button>
            </div>
          )}

          {/* Matrix Grid */}
          <div className="flex flex-col gap-2.5 sm:gap-3">
            {Array.from({ length: totalRows }, (_, rIdx) => {
              const rowNumber = rIdx + 1;
              return (
                <div
                  key={`row-${rowNumber}`}
                  className="grid grid-cols-11 gap-1.5 sm:gap-2"
                >
                  {Array.from({ length: TOTAL_COLS }, (_, cIdx) => {
                    const colNumber = cIdx + 1;
                    const key = `${rowNumber}-${colNumber}`;
                    const summary = slotMap.get(key);

                    if (!summary) {
                      return (
                        <div
                          key={key}
                          onClick={() => onAddCompanyAtSlot && onAddCompanyAtSlot(rowNumber, colNumber)}
                          className="group flex flex-col h-[74px] border border-slate-600/70 bg-[#9ca3af]/40 hover:bg-[#cbd5e1] hover:border-slate-800 transition-all cursor-pointer justify-center items-center text-slate-600 hover:text-slate-900 rounded-xs"
                          title={`Boş Slot (Satır: ${rowNumber}, Sütun: ${colNumber}) - Tıklayarak Şirket Ekleyin`}
                        >
                          <Plus className="w-4 h-4 opacity-40 group-hover:opacity-100 group-hover:scale-110 transition-all" />
                          <span className="text-[10px] font-mono opacity-0 group-hover:opacity-90 font-bold transition-opacity">
                            + Ekle
                          </span>
                        </div>
                      );
                    }

                    const isHighlighted = matchesFilter(summary);
                    const balStyle = getBalanceStyle(summary.balance);

                    return (
                      <div
                        key={key}
                        onClick={() => onSelectCompany(summary.company)}
                        className={`flex flex-col border-[1.5px] border-black transition-all cursor-pointer shadow-sm rounded-xs overflow-hidden ${
                          isHighlighted
                            ? 'opacity-100 hover:scale-[1.03] hover:shadow-lg'
                            : 'opacity-30 grayscale hover:opacity-100'
                        }`}
                        title={`${summary.company.name} - Güncel Bakiye: ${formatCurrencyTRY(summary.balance, currency)} (Detaylar için tıklayın)`}
                      >
                        <button
                          type="button"
                          className="w-full h-[36px] px-1 bg-[#dbeafe] hover:bg-[#bfdbfe] active:bg-[#93c5fd] border-b border-black text-center flex items-center justify-center transition-colors group cursor-pointer"
                        >
                          <span className="text-[11px] sm:text-[12px] font-bold text-[#1e3a8a] truncate leading-tight uppercase tracking-tight select-none">
                            {summary.company.name}
                          </span>
                          {(summary.company.customColumns?.length || 0) > 0 && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-blue-600 ml-1 shrink-0"
                              title={`${summary.company.customColumns?.length} adet özel sütun tanımlı`}
                            />
                          )}
                          <ArrowUpRight className="w-3 h-3 text-[#1e3a8a] opacity-0 group-hover:opacity-100 ml-0.5 shrink-0 transition-opacity" />
                        </button>

                        <div
                          className={`w-full h-[36px] px-1 flex items-center justify-center text-center tabular-nums select-none ${balStyle.bg}`}
                        >
                          <span className={`text-[12px] sm:text-[13px] font-mono ${balStyle.text} truncate`}>
                            {formatCurrencyTRY(summary.balance, currency)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Dynamic Downward Row Expansion Bar */}
          <div className="mt-4 pt-3 border-t border-slate-700/60 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-slate-200 font-semibold flex items-center gap-2">
              <Rows className="w-4 h-4 text-sky-300" />
              <span>Aktif Tablo Satır Sayısı: {totalRows} Satır ({totalRows * TOTAL_COLS} Slot)</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setExtraRows((prev) => prev + 1)}
                className="px-3.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-900 text-sky-300 hover:text-white border border-slate-700 hover:border-sky-500 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer"
                title="Tablonun altına yeni boş bir satır (11 yeni şirket slotu) ekler"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Aşağıya Yeni Satır Ekle (+11 Slot)</span>
              </button>

              {extraRows > 0 && (
                <button
                  onClick={() => setExtraRows((prev) => Math.max(0, prev - 1))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white text-xs border border-slate-700 hover:border-slate-500 transition-colors"
                  title="Eklenen boş satırı kaldır"
                >
                  Satırı Daralt
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
