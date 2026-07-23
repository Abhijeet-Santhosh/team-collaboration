"use client";

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';

export default function ProjectOverviewPage({ params }: { params: Promise<{ id: string }> }) {
    const { user } = useAuth();
    const [project, setProject] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const { id } = React.use(params);

    useEffect(() => {
        if (!user) return;
        const fetchSummary = async () => {
            try {
                const res = await fetch(`/api/projects/${id}/summary`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to fetch project summary');
                setProject(data.project);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Unknown error');
            } finally {
                setLoading(false);
            }
        };
        fetchSummary();
    }, [id, user]);

    if (loading) {
        return (
            <div className="flex justify-center items-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
            </div>
        );
    }

    if (error) {
        return <div className="text-red-600 bg-red-50 p-4 rounded-lg">{error}</div>;
    }

    if (!project) return null;

    const formatCurrency = (val: number | string) => {
        return Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const formatDate = (dateStr: string | null) => {
        return dateStr ? new Date(dateStr).toLocaleDateString() : "-";
    };

    const statusColors: Record<string, string> = {
        green: 'text-green-700 bg-green-100',
        amber: 'text-amber-700 bg-amber-100',
        red: 'text-red-700 bg-red-100',
    };

    const statusText: Record<string, string> = {
        green: 'On Track',
        amber: 'At Risk',
        red: 'Behind',
    };

    const totalCost = project.invoiceCosts + project.laborCosts;
    const invoicePercent = totalCost > 0 ? (project.invoiceCosts / totalCost) * 100 : 0;
    const laborPercent = totalCost > 0 ? (project.laborCosts / totalCost) * 100 : 0;

    return (
        <div className="space-y-6 max-w-5xl">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Budget Summary Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-6">
                        <svg className="w-8 h-8 text-slate-100" fill="currentColor" viewBox="0 0 24 24"><path d="M11.8 10.9c-2.27-.59-3-1.2-3-2.15 0-1.09.95-1.85 2.5-1.85 1.78 0 2.44.85 2.5 2.1h2.21c-.07-1.72-1.12-3.3-3.21-3.81V3h-3v2.16c-1.94.42-3.5 1.68-3.5 3.61 0 2.31 1.91 3.46 4.7 4.13 2.5.6 3 1.48 3 2.41 0 .69-.49 1.79-2.7 1.79-2.06 0-2.87-.92-2.98-2.1h-2.2c.12 2.19 1.76 3.42 3.68 3.83V21h3v-2.15c1.95-.37 3.5-1.5 3.5-3.55 0-2.84-2.43-3.81-4.7-4.4z"/></svg>
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 mb-4 z-10">Budget Summary</h2>
                    
                    <div className="space-y-4 flex-1 z-10">
                        <div className="flex justify-between items-end border-b border-slate-100 pb-3">
                            <span className="text-slate-500 text-sm">Revised Contract Value</span>
                            <span className="font-semibold text-slate-900">{formatCurrency(project.revisedContractValue || project.originalContractValue)}</span>
                        </div>
                        <div className="flex justify-between items-end border-b border-slate-100 pb-3">
                            <span className="text-slate-500 text-sm">Total Expenses</span>
                            <span className="font-semibold text-slate-900">{formatCurrency(project.totalExpenses)}</span>
                        </div>
                        <div className="flex justify-between items-end pb-1 mt-auto">
                            <span className="text-slate-500 text-sm font-medium">Remaining Budget</span>
                            <span className={`font-bold ${project.remainingBudget < 0 ? 'text-red-600' : 'text-green-600'}`}>
                                {formatCurrency(project.remainingBudget)}
                            </span>
                        </div>
                        
                        <div className="mt-4 pt-4">
                            <div className="flex justify-between text-xs mb-1">
                                <span className="text-slate-500">Budget Consumed</span>
                                <span className="font-medium text-slate-700">{Math.round(project.budgetSpentPercent)}%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                                <div 
                                    className={`h-2.5 rounded-full ${project.budgetSpentPercent > 100 ? 'bg-red-500' : 'bg-brand-600'}`}
                                    style={{ width: `${Math.min(100, Math.max(0, project.budgetSpentPercent))}%` }}
                                ></div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Timeline Summary Card */}
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-6">
                        <svg className="w-8 h-8 text-slate-100" fill="currentColor" viewBox="0 0 24 24"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>
                    </div>
                    <div className="flex justify-between items-start mb-4 z-10">
                        <h2 className="text-lg font-semibold text-slate-900">Timeline & Progress</h2>
                        <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${statusColors[project.bgHealthStatus]}`}>
                            {statusText[project.bgHealthStatus]}
                        </span>
                    </div>

                    <div className="space-y-4 flex-1 z-10">
                         <div className="flex justify-between items-end border-b border-slate-100 pb-3">
                            <span className="text-slate-500 text-sm">Start Date</span>
                            <span className="font-medium text-slate-900">{formatDate(project.originalStartDate)}</span>
                        </div>
                        <div className="flex justify-between items-end border-b border-slate-100 pb-3">
                            <span className="text-slate-500 text-sm">Revised End Date</span>
                            <span className="font-medium text-slate-900">{formatDate(project.revisedEndDate)}</span>
                        </div>

                        <div className="mt-6 pt-2">
                             <div className="flex justify-between text-xs mb-1">
                                <span className="text-slate-500">Timeline Elapsed</span>
                                <span className="font-medium text-slate-700">{Math.round(project.timelinePercent)}%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden mb-5">
                                <div 
                                    className="h-1.5 rounded-full bg-slate-400"
                                    style={{ width: `${Math.min(100, Math.max(0, project.timelinePercent))}%` }}
                                ></div>
                            </div>

                            <div className="flex justify-between text-xs mb-1">
                                <span className="text-slate-500 font-medium">Est. Overall Task Completion</span>
                                <span className="font-medium text-green-700">{project.taskCompletionPercent}%</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                                <div 
                                    className="h-2.5 rounded-full bg-green-500"
                                    style={{ width: `${Math.min(100, Math.max(0, project.taskCompletionPercent))}%` }}
                                ></div>
                            </div>
                        </div>
                    </div>
                </div>

            </div>

            {/* Cost Breakdown Visual */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-6">Cost Breakdown</h2>
                
                {totalCost === 0 ? (
                    <div className="py-8 text-center text-slate-500 text-sm">No expenses recorded yet.</div>
                ) : (
                    <div>
                        <div className="flex h-12 w-full rounded-lg overflow-hidden shadow-sm">
                            <div 
                                className="bg-indigo-500 flex items-center justify-center transition-all duration-500 ease-in-out" 
                                style={{ width: `${invoicePercent}%` }}
                                title={`Invoices: ${formatCurrency(project.invoiceCosts)}`}
                            ></div>
                            <div 
                                className="bg-orange-400 flex items-center justify-center transition-all duration-500 ease-in-out" 
                                style={{ width: `${laborPercent}%` }}
                                title={`Labor: ${formatCurrency(project.laborCosts)}`}
                            ></div>
                        </div>
                        <div className="flex items-center justify-between mt-4">
                            <div className="flex items-center space-x-2">
                                <div className="w-3 h-3 rounded-full bg-indigo-500"></div>
                                <span className="text-sm font-medium text-slate-700">Invoices ({Math.round(invoicePercent)}%)</span>
                                <span className="text-sm text-slate-500 ml-2">{formatCurrency(project.invoiceCosts)}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                                <span className="text-sm text-slate-500 mr-2">{formatCurrency(project.laborCosts)}</span>
                                <span className="text-sm font-medium text-slate-700">Man Hours ({Math.round(laborPercent)}%)</span>
                                <div className="w-3 h-3 rounded-full bg-orange-400"></div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
