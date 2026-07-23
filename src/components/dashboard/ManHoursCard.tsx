import React from 'react';

type ManHoursProject = {
    projectId: string;
    projectName: string;
    hours: number;
    cost: number;
};

type ManHours = {
    totalHours: number;
    totalCost: number;
    byProject: ManHoursProject[];
};

export function ManHoursCard({ manHours }: { manHours: ManHours }) {
    const formatCurrency = (val: number) => `AED ${Math.round(val).toLocaleString()}`;
    const maxHours = Math.max(1, ...manHours.byProject.map((p) => p.hours));
    const topProjects = manHours.byProject.slice(0, 6);

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-1">
                <h3 className="text-base font-semibold text-slate-900">Man Hours</h3>
                <div className="text-right">
                    <div className="text-2xl font-bold text-slate-900">{manHours.totalHours.toLocaleString()}<span className="text-sm font-medium text-slate-400 ml-1">hrs</span></div>
                </div>
            </div>
            <p className="text-xs text-slate-400 mb-4">{formatCurrency(manHours.totalCost)} in labor cost across active projects</p>

            {topProjects.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">No man hours logged on active projects yet.</div>
            ) : (
                <div className="space-y-3">
                    {topProjects.map((p) => (
                        <div key={p.projectId} className="group">
                            <div className="flex items-center justify-between text-xs mb-1">
                                <span className="text-slate-700 font-medium truncate max-w-[180px]">{p.projectName}</span>
                                <span className="text-slate-500 flex-shrink-0">{p.hours.toLocaleString()} hrs</span>
                            </div>
                            <div className="relative w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                                <div
                                    className="h-2.5 rounded-full bg-brand-500 transition-all"
                                    style={{ width: `${(p.hours / maxHours) * 100}%` }}
                                ></div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
