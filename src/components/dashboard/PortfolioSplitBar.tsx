import React, { useMemo, useState } from 'react';
import { CATEGORICAL_PALETTE, OTHER_SLOT_COLOR } from './chartPalette';

type Project = {
    id: string;
    name: string;
    revenue: number;
    expense: number;
};

type Metric = 'revenue' | 'expense';

const MAX_SLOTS = 6;

export function PortfolioSplitBar({ projects }: { projects: Project[] }) {
    const [metric, setMetric] = useState<Metric>('revenue');

    const formatCurrency = (val: number) =>
        `AED ${Math.round(val).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

    const segments = useMemo(() => {
        const ranked = [...projects]
            .map((p) => ({ id: p.id, name: p.name, value: metric === 'revenue' ? p.revenue : p.expense }))
            .filter((p) => p.value > 0)
            .sort((a, b) => b.value - a.value);

        const top = ranked.slice(0, MAX_SLOTS).map((p, i) => ({ ...p, color: CATEGORICAL_PALETTE[i] }));
        const rest = ranked.slice(MAX_SLOTS);
        const otherValue = rest.reduce((sum, p) => sum + p.value, 0);

        const withOther = otherValue > 0
            ? [...top, { id: '__other__', name: `Other (${rest.length})`, value: otherValue, color: OTHER_SLOT_COLOR }]
            : top;

        const total = withOther.reduce((sum, s) => sum + s.value, 0);
        return withOther.map((s) => ({ ...s, percent: total > 0 ? (s.value / total) * 100 : 0 }));
    }, [projects, metric]);

    const total = segments.reduce((sum, s) => sum + s.value, 0);

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-1">
                <h3 className="text-base font-semibold text-slate-900">Portfolio Split</h3>
                <div className="inline-flex bg-slate-100 rounded-lg p-0.5 text-xs font-medium">
                    <button
                        onClick={() => setMetric('revenue')}
                        className={`px-2.5 py-1 rounded-md transition-colors ${metric === 'revenue' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        By Revenue
                    </button>
                    <button
                        onClick={() => setMetric('expense')}
                        className={`px-2.5 py-1 rounded-md transition-colors ${metric === 'expense' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        By Expense
                    </button>
                </div>
            </div>
            <p className="text-xs text-slate-400 mb-4">
                Active projects by {metric === 'revenue' ? 'contract value' : 'money spent so far'} — {formatCurrency(total)} total
            </p>

            {segments.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">No {metric === 'revenue' ? 'contract value' : 'spend'} recorded yet.</div>
            ) : (
                <>
                    <div className="flex w-full h-6 rounded-full overflow-hidden bg-white gap-[2px]">
                        {segments.map((s) => (
                            <div
                                key={s.id}
                                className="group relative h-full transition-opacity hover:opacity-90"
                                style={{ width: `${s.percent}%`, backgroundColor: s.color, minWidth: s.percent > 0 ? '2px' : 0 }}
                                tabIndex={0}
                            >
                                <div className="pointer-events-none absolute opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity bg-slate-800 text-white text-xs rounded-md py-1.5 px-2.5 left-1/2 -translate-x-1/2 bottom-full mb-2 whitespace-nowrap z-10">
                                    <span className="font-semibold">{formatCurrency(s.value)}</span>
                                    <span className="text-white/60"> · {s.name} ({Math.round(s.percent)}%)</span>
                                </div>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                        {segments.map((s) => (
                            <div key={s.id} className="flex items-center gap-1.5 text-xs">
                                <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ backgroundColor: s.color }}></span>
                                <span className="text-slate-700 font-medium truncate max-w-[140px]">{s.name}</span>
                                <span className="text-slate-400">{Math.round(s.percent)}%</span>
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}
