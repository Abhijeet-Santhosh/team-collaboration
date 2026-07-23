import React from 'react';

type TaskStats = {
    todo: number;
    inProgress: number;
    done: number;
    overdue: number;
};

const SEGMENTS: { key: keyof Omit<TaskStats, 'overdue'>; label: string; colorClass: string }[] = [
    { key: 'todo', label: 'To Do', colorClass: 'bg-slate-300' },
    { key: 'inProgress', label: 'In Progress', colorClass: 'bg-amber-400' },
    { key: 'done', label: 'Done', colorClass: 'bg-green-500' },
];

export function TaskStatusCard({ stats }: { stats: TaskStats }) {
    const total = stats.todo + stats.inProgress + stats.done;
    const completionPercent = total > 0 ? Math.round((stats.done / total) * 100) : 0;

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-slate-900">Task Completion</h3>
                <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-green-700">{completionPercent}%</span>
                    <span className="text-xs text-slate-400">done</span>
                </div>
            </div>

            {total === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">No tasks logged on active projects yet.</div>
            ) : (
                <>
                    <div className="flex w-full h-6 rounded-full overflow-hidden bg-white gap-[2px]">
                        {SEGMENTS.map((seg) => {
                            const value = stats[seg.key];
                            const percent = total > 0 ? (value / total) * 100 : 0;
                            if (value === 0) return null;
                            return (
                                <div
                                    key={seg.key}
                                    className={`group relative h-full transition-opacity hover:opacity-90 ${seg.colorClass}`}
                                    style={{ width: `${percent}%` }}
                                    tabIndex={0}
                                >
                                    <div className="pointer-events-none absolute opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity bg-slate-800 text-white text-xs rounded-md py-1.5 px-2.5 left-1/2 -translate-x-1/2 bottom-full mb-2 whitespace-nowrap z-10">
                                        <span className="font-semibold">{value}</span>
                                        <span className="text-white/60"> · {seg.label} ({Math.round(percent)}%)</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                        <div className="flex flex-wrap gap-x-4 gap-y-2">
                            {SEGMENTS.map((seg) => (
                                <div key={seg.key} className="flex items-center gap-1.5 text-xs">
                                    <span className={`w-2.5 h-2.5 rounded-sm flex-shrink-0 ${seg.colorClass}`}></span>
                                    <span className="text-slate-700 font-medium">{seg.label}</span>
                                    <span className="text-slate-400">{stats[seg.key]}</span>
                                </div>
                            ))}
                        </div>
                        {stats.overdue > 0 && (
                            <span className="text-xs font-semibold text-red-600 bg-red-50 rounded-full px-2.5 py-1 flex-shrink-0">
                                {stats.overdue} overdue
                            </span>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
