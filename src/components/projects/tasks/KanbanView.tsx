import React, { useMemo, useState } from 'react';
import { Task, TaskStatus, STATUS_LABELS } from './types';
import { TaskModal } from './TaskModal';

type KanbanViewProps = {
    tasks: Task[];
    onCreateTask: (payload: Partial<Task>) => Promise<void> | void;
    onUpdateTask: (id: string, updates: Partial<Task>) => void;
    onDeleteTask: (id: string) => void;
};

const COLUMNS: TaskStatus[] = ['todo', 'in_progress', 'done'];

const COLUMN_ACCENT: Record<TaskStatus, string> = {
    todo: 'border-t-slate-400',
    in_progress: 'border-t-amber-400',
    done: 'border-t-green-500',
};

function formatDateRange(startDate: string | null, endDate: string | null) {
    if (!startDate && !endDate) return null;
    const fmt = (d: string) => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    if (startDate && endDate) return `${fmt(startDate)} – ${fmt(endDate)}`;
    return fmt(startDate || endDate!);
}

export function KanbanView({ tasks, onCreateTask, onUpdateTask, onDeleteTask }: KanbanViewProps) {
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
    const [addingColumn, setAddingColumn] = useState<TaskStatus | null>(null);
    const [editingTask, setEditingTask] = useState<Task | null>(null);

    const tasksByStatus = useMemo(() => {
        const grouped: Record<TaskStatus, Task[]> = { todo: [], in_progress: [], done: [] };
        tasks.forEach(t => grouped[t.status]?.push(t));
        return grouped;
    }, [tasks]);

    const taskNameById = useMemo(() => {
        const map = new Map<string, string>();
        tasks.forEach(t => map.set(t.id, t.name));
        return map;
    }, [tasks]);

    const handleDrop = (column: TaskStatus) => {
        setDragOverColumn(null);
        if (!draggingId) return;
        const task = tasks.find(t => t.id === draggingId);
        setDraggingId(null);
        if (!task || task.status === column) return;

        onUpdateTask(task.id, {
            status: column,
            ...(column === 'done' && task.completionPercent < 100 ? { completionPercent: 100 } : {}),
        });
    };

    return (
        <div className="flex gap-4 h-[calc(100vh-250px)] overflow-x-auto pb-2">
            {COLUMNS.map(column => (
                <div
                    key={column}
                    onDragOver={(e) => { e.preventDefault(); setDragOverColumn(column); }}
                    onDragLeave={() => setDragOverColumn(prev => (prev === column ? null : prev))}
                    onDrop={(e) => { e.preventDefault(); handleDrop(column); }}
                    className={`flex flex-col w-80 flex-shrink-0 bg-slate-50 rounded-xl border border-slate-200 border-t-4 ${COLUMN_ACCENT[column]} transition-colors ${
                        dragOverColumn === column ? 'ring-2 ring-brand-400' : ''
                    }`}
                >
                    <div className="px-4 py-3 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-slate-700">{STATUS_LABELS[column]}</h3>
                        <span className="text-xs font-medium text-slate-400 bg-slate-200 rounded-full px-2 py-0.5">
                            {tasksByStatus[column].length}
                        </span>
                    </div>

                    <div className="flex-1 overflow-y-auto px-3 space-y-2 hide-scrollbar">
                        {tasksByStatus[column].map(task => {
                            const dateRange = formatDateRange(task.startDate, task.endDate);
                            const parentName = task.parentTaskId ? taskNameById.get(task.parentTaskId) : null;

                            return (
                                <div
                                    key={task.id}
                                    draggable
                                    onDragStart={() => setDraggingId(task.id)}
                                    onDragEnd={() => setDraggingId(null)}
                                    onClick={() => setEditingTask(task)}
                                    className={`bg-white rounded-lg border border-slate-200 shadow-sm p-3 cursor-pointer hover:shadow-md hover:border-brand-300 transition-all ${
                                        draggingId === task.id ? 'opacity-40' : ''
                                    }`}
                                >
                                    {parentName && (
                                        <div className="text-[11px] text-slate-400 mb-1 truncate">Sub Task of {parentName}</div>
                                    )}
                                    <div className="text-sm font-medium text-slate-800 mb-2">{task.name}</div>

                                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden mb-2">
                                        <div
                                            className={`h-1.5 rounded-full ${task.completionPercent === 100 ? 'bg-green-500' : 'bg-brand-500'}`}
                                            style={{ width: `${task.completionPercent}%` }}
                                        ></div>
                                    </div>

                                    <div className="flex items-center justify-between text-xs text-slate-400">
                                        <span>{dateRange || 'No dates set'}</span>
                                        <span>{task.completionPercent}%</span>
                                    </div>
                                </div>
                            );
                        })}

                        {addingColumn === column && (
                            <QuickAddCard
                                onCancel={() => setAddingColumn(null)}
                                onCreate={async (name) => {
                                    await onCreateTask({ name, status: column });
                                    setAddingColumn(null);
                                }}
                            />
                        )}
                    </div>

                    <div className="p-3">
                        <button
                            onClick={() => setAddingColumn(column)}
                            className="w-full text-sm font-medium text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 px-3 py-1.5 rounded transition-colors border border-brand-100"
                        >
                            + Add task
                        </button>
                    </div>
                </div>
            ))}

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

function QuickAddCard({ onCancel, onCreate }: { onCancel: () => void; onCreate: (name: string) => Promise<void> }) {
    const [name, setName] = useState('');
    const [saving, setSaving] = useState(false);

    const submit = async () => {
        if (!name.trim()) { onCancel(); return; }
        setSaving(true);
        await onCreate(name.trim());
    };

    return (
        <div className="bg-white rounded-lg border border-brand-300 shadow-sm p-2">
            <textarea
                autoFocus
                rows={2}
                value={name}
                placeholder="Task name..."
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
                    if (e.key === 'Escape') onCancel();
                }}
                className="w-full text-sm border-none focus:ring-0 resize-none p-1"
            />
            <div className="flex justify-end gap-2 mt-1">
                <button onClick={onCancel} className="text-xs text-slate-500 hover:text-slate-700 px-2 py-1">Cancel</button>
                <button
                    onClick={submit}
                    disabled={saving}
                    className="text-xs font-medium text-white bg-brand-600 hover:bg-brand-700 rounded px-2 py-1 disabled:opacity-50"
                >
                    Add
                </button>
            </div>
        </div>
    );
}
