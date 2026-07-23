import React from 'react';
import Link from 'next/link';

type AttentionTask = {
    id: string;
    name: string;
    projectId: string;
    projectName: string;
    endDate: string;
    status: 'todo' | 'in_progress' | 'done';
    isOverdue: boolean;
};

const STATUS_LABEL: Record<AttentionTask['status'], string> = {
    todo: 'To Do',
    in_progress: 'In Progress',
    done: 'Done',
};

function formatDueLabel(endDate: string, isOverdue: boolean) {
    const end = new Date(endDate);
    const today = new Date(new Date().toDateString());
    const diffDays = Math.round((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (isOverdue) {
        const daysLate = Math.abs(diffDays);
        return `${daysLate} day${daysLate === 1 ? '' : 's'} overdue`;
    }
    if (diffDays === 0) return 'Due today';
    if (diffDays === 1) return 'Due tomorrow';
    return `Due in ${diffDays} days`;
}

export function AttentionTasksCard({ tasks }: { tasks: AttentionTask[] }) {
    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-1">Needs Attention</h3>
            <p className="text-xs text-slate-400 mb-4">Overdue and upcoming tasks across active projects</p>

            {tasks.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-400">Nothing overdue or due soon. Nice.</div>
            ) : (
                <ul className="divide-y divide-slate-100">
                    {tasks.map((t) => (
                        <li key={t.id} className="py-2.5 first:pt-0 last:pb-0">
                            <Link href={`/projects/${t.projectId}/tasks`} className="flex items-center justify-between gap-3 group">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-800 truncate group-hover:text-brand-700 transition-colors">{t.name}</p>
                                    <p className="text-xs text-slate-400 truncate">{t.projectName} · {STATUS_LABEL[t.status]}</p>
                                </div>
                                <span className={`text-xs font-semibold flex-shrink-0 rounded-full px-2.5 py-1 ${
                                    t.isOverdue ? 'text-red-700 bg-red-50' : 'text-amber-700 bg-amber-50'
                                }`}>
                                    {formatDueLabel(t.endDate, t.isOverdue)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
