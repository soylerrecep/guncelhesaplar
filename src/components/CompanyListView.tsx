import React, { useState } from 'react';
import { CompanyAccount, CompanySummary } from '../types';
import { formatCurrencyTRY } from '../services/storageService';
import { ArrowUpDown, ArrowRight, TrendingUp, TrendingDown, MinusCircle } from 'lucide-react';

interface CompanyListViewProps {
  summaries: CompanySummary[];
  onSelectCompany: (company: CompanyAccount) => void;
  searchQuery: string;
  currency?: string;
}

export const CompanyListView: React.FC<CompanyListViewProps> = ({
  summaries,
  onSelectCompany,
  searchQuery,
  currency = '₺'
}) => {
  const [sortField, setSortField] = useState<'name' | 'balance' | 'invoices' | 'payments'>('balance');
  const [sortAsc, setSortAsc] = useState(false);

  // Filter
  const filtered = summaries.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      s.company.name.toLowerCase().includes(q) ||
      s.company.taxNumber?.includes(q) ||
      s.company.phone?.includes(q)
    );
  });

  // Sort
  const sorted = [...filtered].sort((a, b) => {
    let comp = 0;
    if (sortField === 'name') {
      comp = a.company.name.localeCompare(b.company.name, 'tr');
    } else if (sortField === 'balance') {
      comp = a.balance - b.balance;
    } else if (sortField === 'invoices') {
      comp = a.totalInvoices - b.totalInvoices;
    } else if (sortField === 'payments') {
      comp = a.totalPayments - b.totalPayments;
    }
    return sortAsc ? comp : -comp;
  });

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="max-w-[1500px] w-full mx-auto px-3 sm:px-6 pb-8">
      <div className="bg-[#181e26] border border-slate-700/80 rounded-xl shadow-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3 bg-[#12161c] border-b border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-xs sm:text-sm text-slate-200">
            Kayıtlı Şirketler ({sorted.length})
          </span>
          <span className="hidden sm:inline text-xs text-slate-400">
            Detaylar ve fatura/ödeme girişleri için satıra tıklayınız
          </span>

          {/* Mobile Sort Controls */}
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'balance', label: 'Bakiye' },
                { id: 'name', label: 'İsim' },
                { id: 'invoices', label: 'Fatura' },
                { id: 'payments', label: 'Ödeme' }
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleSort(item.id)}
                className={`px-2 py-1 rounded text-[11px] font-semibold border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                  sortField === item.id
                    ? 'bg-sky-900/70 text-sky-200 border-sky-500'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                <span>{item.label}</span>
                {sortField === item.id && (
                  <span className="text-[10px]">{sortAsc ? '↑' : '↓'}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* MOBILE CARD LIST (< md) */}
        <div className="md:hidden divide-y divide-slate-800">
          {sorted.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              Kayıtlı şirket bulunamadı.
            </div>
          ) : (
            sorted.map((s) => (
              <button
                key={s.company.id}
                type="button"
                onClick={() => onSelectCompany(s.company)}
                className="w-full text-left p-3.5 hover:bg-slate-800/60 active:bg-slate-800 transition-colors flex items-center justify-between gap-3 min-h-[68px] cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs text-slate-100 uppercase truncate">
                      {s.company.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                    <span className="text-rose-300/90 font-mono">
                      Fatura: {formatCurrencyTRY(s.totalInvoices, currency)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300/90 font-mono">
                      Ödeme: {formatCurrencyTRY(s.totalPayments, currency)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <span
                      className={`font-mono font-bold text-sm tabular-nums block ${
                        s.balance > 0
                          ? 'text-rose-400'
                          : s.balance < 0
                          ? 'text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatCurrencyTRY(s.balance, currency)}
                    </span>
                    <span
                      className={`text-[10px] font-medium ${
                        s.balance > 0
                          ? 'text-rose-300/80'
                          : s.balance < 0
                          ? 'text-emerald-300/80'
                          : 'text-slate-500'
                      }`}
                    >
                      {s.balance > 0 ? 'Borçlu' : s.balance < 0 ? 'Alacaklı' : 'Kapalı'}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500" />
                </div>
              </button>
            ))
          )}
        </div>

        {/* DESKTOP TABLE (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#141920] text-slate-400 border-b border-slate-700 select-none">
              <tr>
                <th
                  onClick={() => toggleSort('name')}
                  className="py-3 px-4 font-semibold cursor-pointer hover:text-white"
                >
                  <div className="flex items-center gap-1">
                    <span>Şirket Adı</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-4 font-semibold text-center w-24">Konum</th>
                <th
                  onClick={() => toggleSort('invoices')}
                  className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Toplam Gelen Fatura</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('payments')}
                  className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Toplam Yapılan Ödeme</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th
                  onClick={() => toggleSort('balance')}
                  className="py-3 px-4 font-semibold text-right cursor-pointer hover:text-white"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Güncel Bakiye</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </div>
                </th>
                <th className="py-3 px-4 font-semibold text-center w-36">Durum</th>
                <th className="py-3 px-4 text-center w-16">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {sorted.map((s) => (
                <tr
                  key={s.company.id}
                  onClick={() => onSelectCompany(s.company)}
                  className="hover:bg-slate-800/60 transition-colors cursor-pointer group"
                >
                  <td className="py-3 px-4 font-bold text-slate-100 group-hover:text-sky-300 transition-colors">
                    <div className="flex items-center gap-2">
                      <span className="uppercase">{s.company.name}</span>
                      {(s.company.customColumns?.length || 0) > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-950/90 text-sky-300 border border-sky-800 font-normal">
                          {s.company.customColumns?.length} Özel Sütun
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center text-slate-400 font-mono text-[11px]">
                    S{s.company.gridRow} : C{s.company.gridCol}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-rose-300 font-medium tabular-nums">
                    {formatCurrencyTRY(s.totalInvoices, currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-300 font-medium tabular-nums">
                    {formatCurrencyTRY(s.totalPayments, currency)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-sm tabular-nums">
                    <span
                      className={
                        s.balance > 0
                          ? 'text-rose-400'
                          : s.balance < 0
                          ? 'text-emerald-400'
                          : 'text-slate-400'
                      }
                    >
                      {formatCurrencyTRY(s.balance, currency)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    {s.balance > 0 ? (
                      <span className="inline-flex items-center gap-1 bg-rose-950 text-rose-300 px-2 py-0.5 rounded text-[10px] font-semibold border border-rose-800">
                        <TrendingUp className="w-3 h-3" />
                        <span>Borçlu (+Toplamda)</span>
                      </span>
                    ) : s.balance < 0 ? (
                      <span className="inline-flex items-center gap-1 bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded text-[10px] font-semibold border border-emerald-800">
                        <TrendingDown className="w-3 h-3" />
                        <span>Alacaklı (Eksi)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-400 px-2 py-0.5 rounded text-[10px] font-semibold border border-slate-700">
                        <MinusCircle className="w-3 h-3" />
                        <span>0,00 {currency} Kapalı</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <div className="p-1 rounded bg-slate-800 text-slate-400 group-hover:text-white group-hover:bg-sky-600 transition-colors inline-block">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
