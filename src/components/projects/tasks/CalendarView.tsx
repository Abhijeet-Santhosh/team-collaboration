import React, { useMemo, useState } from 'react';
import { Task } from './types';
import { TaskModal } from './TaskModal';

type CalendarViewProps = {
    tasks: Task[];
    onCreateTask: (payload: Partial<Task>) => Promise<void> | void;
    onUpdateTask: (id: string, updates: Partial<Task>) => void;
    onDeleteTask: (id: string) => void;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toDateKey(d: Date) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const STATUS_DOT: Record<Task['status'], string> = {
    todo: 'bg-slate-400',
    in_progress: 'bg-amber-500',
    done: 'bg-green-500',
};

export function CalendarView({ tasks, onCreateTask, onUpdateTask, onDeleteTask }: CalendarViewProps) {
    const [cursor, setCursor] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });
    const [addingDate, setAddingDate] = useState<string | null>(null);
    const [editingTask, setEditingTask] = useState<Task | null>(null);

    const tasksByDate = useMemo(() => {
        const map = new Map<string, Task[]>();
        tasks.forEach(t => {
            if (!t.startDate) return;
            const list = map.get(t.startDate) || [];
            list.push(t);
            map.set(t.startDate, list);
        });
        return map;
    }, [tasks]);

    const weeks = useMemo(() => {
        const year = cursor.getFullYear();
        const month = cursor.getMonth();
        const firstOfMonth = new Date(year, month, 1);
        const gridStart = new Date(year, month, 1 - firstOfMonth.getDay());

        const days: Date[] = [];
        for (let i = 0; i < 42; i++) {
            days.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
        }

        const rows: Date[][] = [];
        for (let i = 0; i < days.length; i += 7) rows.push(days.slice(i, i + 7));
        return rows;
    }, [cursor]);

    const todayKey = toDateKey(new Date());
    const monthLabel = cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[calc(100vh-250px)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
                <h3 className="text-base font-semibold text-slate-800">{monthLabel}</h3>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth(), 1))}
                        className="text-xs font-medium text-slate-600 hover:text-slate-800 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                    >
                        Today
                    </button>
                    <button
                        onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
                        className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded"
                    >
                        ‹
                    </button>
                    <button
                        onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
                        className="w-7 h-7 flex items-center justify-center text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded"
                    >
                        ›
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-7 border-b border-slate-200 text-xs font-medium text-slate-500 uppercase tracking-wider">
                {WEEKDAYS.map(w => (
                    <div key={w} className="px-2 py-2 text-center">{w}</div>
                ))}
            </div>

            <div className="flex-1 grid grid-rows-6 overflow-y-auto">
                {weeks.map((week, wi) => (
                    <div key={wi} className="grid grid-cols-7 border-b border-slate-100 last:border-b-0">
                        {week.map(day => {
                            const key = toDateKey(day);
                            const inMonth = day.getMonth() === cursor.getMonth();
                            const isToday = key === todayKey;
                            const dayTasks = tasksByDate.get(key) || [];

                            return (
                                <div
                                    key={key}
                                    className={`group min-h-[92px] border-r border-slate-100 last:border-r-0 p-1.5 flex flex-col ${
                                        inMonth ? 'bg-white' : 'bg-slate-50/60'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className={`text-xs w-6 h-6 flex items-center justify-center rounded-full ${
                                            isToday ? 'bg-brand-600 text-white font-semibold' : inMonth ? 'text-slate-700' : 'text-slate-300'
                                        }`}>
                                            {day.getDate()}
                                        </span>
                                        <button
                                            onClick={() => setAddingDate(key)}
                                            className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-brand-600 text-sm leading-none w-5 h-5 flex items-center justify-center"
                                            title="Add task"
                                        >
                                            +
                                        </button>
                                    </div>

                                    <div className="space-y-1 overflow-y-auto hide-scrollbar">
                                        {dayTasks.slice(0, 3).map(task => (
                                            <button
                                                key={task.id}
                                                onClick={() => setEditingTask(task)}
                                                className="w-full flex items-center gap-1 text-left text-[11px] leading-tight bg-slate-100 hover:bg-slate-200 rounded px-1.5 py-1 truncate transition-colors"
                                                title={task.name}
                                            >
                                                <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${STATUS_DOT[task.status]}`}></span>
                                                <span className="truncate text-slate-700">{task.name}</span>
                                            </button>
                                        ))}
                                        {dayTasks.length > 3 && (
                                            <div className="text-[11px] text-slate-400 px-1.5">+{dayTasks.length - 3} more</div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>

            {addingDate && (
                <TaskModal
                    defaultStartDate={addingDate}
                    onClose={() => setAddingDate(null)}
                    onSubmit={async (payload) => onCreateTask(payload)}
                />
            )}

            {editingTask && (
                <TaskModal
                    task={editingTask}
                    onClose={() => setEditingTask(null)}
                    onSubmit={async (payload) => onUpdateTask(editingTask.id, payload)}
                    onDelete={async (taskId) => onDeleteTask(taskId)}
                />
            )}
        </div>
    );
}
