import React from 'react';
import { formatCurrencyTRY } from '../services/storageService';
import { TrendingUp, TrendingDown, MinusCircle } from 'lucide-react';

interface TotalDebtDisplayProps {
  totalPositiveDebt: number;
  totalNegativeCredit: number;
  debtCompanyCount: number;
  creditCompanyCount: number;
  zeroCompanyCount: number;
  currency?: string;
  fiscalYear?: number;
  onFilterClick?: (filter: 'all' | 'debt' | 'credit' | 'zero') => void;
  activeFilter?: string;
}

export const TotalDebtDisplay: React.FC<TotalDebtDisplayProps> = ({
  totalPositiveDebt,
  totalNegativeCredit,
  debtCompanyCount,
  creditCompanyCount,
  zeroCompanyCount,
  currency = '₺',
  fiscalYear = 2026,
  onFilterClick,
  activeFilter = 'all'
}) => {
  return (
    <div className="flex flex-col items-center justify-center pt-2 sm:pt-3 pb-4 sm:pb-5 px-3 sm:px-4">
      {/* Prominent Center Total Box */}
      <div className="relative group max-w-full">
        <div className="bg-[#f87171] border-[3px] border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] px-5 sm:px-12 py-2 sm:py-3 transition-transform hover:scale-[1.01] rounded-xs text-center">
          <span className="font-mono text-2xl sm:text-4xl md:text-5xl font-black text-black tracking-tight tabular-nums select-all break-all sm:break-normal">
            {formatCurrencyTRY(totalPositiveDebt, currency)}
          </span>
        </div>
      </div>

      {/* Subtitle & Smart Calculation Rule explanation */}
      <div className="mt-2 text-center px-2">
        <p className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-slate-300 flex flex-wrap items-center justify-center gap-1.5">
          <span>TOPLAM BORÇ</span>
          <span className="text-[10px] sm:text-[11px] text-slate-400 font-normal normal-case">
            (Bakiyesi pozitif şirketler · {fiscalYear === 0 ? 'Tüm Yıllar' : `${fiscalYear} Yılı`})
          </span>
        </p>
      </div>

      {/* Quick Status Filter Controls (2x2 Grid on Mobile, Flex Row on Tablet/Desktop) */}
      <div className="mt-2.5 w-full max-w-2xl sm:w-auto grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
        <button
          onClick={() => onFilterClick && onFilterClick('all')}
          className={`min-h-[40px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg sm:rounded-md border transition-colors cursor-pointer truncate ${
            activeFilter === 'all'
              ? 'bg-slate-700 text-white border-slate-500 font-semibold'
              : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
          }`}
        >
          Tümü ({debtCompanyCount + creditCompanyCount + zeroCompanyCount})
        </button>

        <button
          onClick={() => onFilterClick && onFilterClick('debt')}
          className={`min-h-[40px] sm:min-h-0 flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg sm:rounded-md border transition-colors cursor-pointer truncate ${
            activeFilter === 'debt'
              ? 'bg-rose-950/80 text-rose-200 border-rose-500 font-semibold'
              : 'bg-rose-950/40 text-rose-300 border-rose-900/60 hover:bg-rose-950/70'
          }`}
          title="Bakiyesi artı olan ve toplam hesaba dahil edilen şirketler"
        >
          <TrendingUp className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="truncate">Borçlu ({debtCompanyCount})</span>
        </button>

        <button
          onClick={() => onFilterClick && onFilterClick('credit')}
          className={`min-h-[40px] sm:min-h-0 flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg sm:rounded-md border transition-colors cursor-pointer truncate ${
            activeFilter === 'credit'
              ? 'bg-emerald-950/80 text-emerald-200 border-emerald-500 font-semibold'
              : 'bg-emerald-950/40 text-emerald-300 border-emerald-900/60 hover:bg-emerald-950/70'
          }`}
          title="Bakiyesi eksiye düşmüş şirketler (üstteki toplama dahil edilmez)"
        >
          <TrendingDown className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">
            Eksi ({creditCompanyCount}): {formatCurrencyTRY(totalNegativeCredit, currency)}
          </span>
        </button>

        <button
          onClick={() => onFilterClick && onFilterClick('zero')}
          className={`min-h-[40px] sm:min-h-0 flex items-center justify-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-lg sm:rounded-md border transition-colors cursor-pointer truncate ${
            activeFilter === 'zero'
              ? 'bg-slate-700 text-slate-200 border-slate-500 font-semibold'
              : 'bg-slate-800/40 text-slate-400 border-slate-700/60 hover:bg-slate-800'
          }`}
        >
          <MinusCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">Kapalı ({zeroCompanyCount})</span>
        </button>
      </div>
    </div>
  );
};
