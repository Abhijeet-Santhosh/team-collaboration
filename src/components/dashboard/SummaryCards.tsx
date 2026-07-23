import React from 'react';

type SummaryCardsProps = {
    totalProjects: number;
    totalBudget: number;
    totalSpent: number;
    cashPosition: number;
};

export function SummaryCards({ totalProjects, totalBudget, totalSpent, cashPosition }: SummaryCardsProps) {
    const formatCurrency = (val: number) => {
        return Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    };

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col justify-center">
                <span className="text-sm font-medium text-slate-500 mb-1">Total Active Projects</span>
                <span className="text-3xl font-bold text-slate-900">{totalProjects}</span>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col justify-center">
                <span className="text-sm font-medium text-slate-500 mb-1">Total Budget (Active)</span>
                <span className="text-3xl font-bold text-slate-900 text-brand-600">
                    <span className="text-xl font-medium mr-1 text-slate-400">AED</span>
                    {formatCurrency(totalBudget)}
                </span>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col justify-center">
                <span className="text-sm font-medium text-slate-500 mb-1">Total Spent So Far</span>
                <span className="text-3xl font-bold text-slate-900 text-orange-500">
                     <span className="text-xl font-medium mr-1 text-slate-400">AED</span>
                    {formatCurrency(totalSpent)}
                </span>
            </div>

             <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col justify-center">
                <div className="flex justify-between items-center mb-1">
                     <span className="text-sm font-medium text-slate-500">Cash Position</span>
                     <div className="group relative">
                        <svg className="w-4 h-4 text-slate-400 cursor-help" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <div className="absolute opacity-0 group-hover:opacity-100 transition-opacity bg-slate-800 text-white text-xs rounded p-2 right-0 bottom-full mb-2 whitespace-nowrap z-10 pointer-events-none">
                            Unpaid Outgoing Invoices - Unpaid Incoming Invoices
                        </div>
                     </div>
                </div>
                <span className={`text-3xl font-bold ${cashPosition < 0 ? 'text-red-600' : 'text-green-600'}`}>
                    <span className="text-xl font-medium mr-1 text-slate-400">AED</span>
                    {formatCurrency(cashPosition)}
                </span>
            </div>
        </div>
    );
}
