import React, { useState } from 'react';
import { Task, TaskStatus, STATUS_LABELS } from './types';

type TaskModalProps = {
    task?: Task | null;
    defaultStatus?: TaskStatus;
    defaultStartDate?: string;
    onClose: () => void;
    onSubmit: (payload: Partial<Task>) => Promise<void> | void;
    onDelete?: (taskId: string) => Promise<void> | void;
};

export function TaskModal({ task, defaultStatus, defaultStartDate, onClose, onSubmit, onDelete }: TaskModalProps) {
    const isEditing = !!task;
    const isSubTask = !!task?.parentTaskId;
    const taskNoun = isSubTask ? 'Sub Task' : 'Task';

    const [name, setName] = useState(task?.name || '');
    const [status, setStatus] = useState<TaskStatus>(task?.status || defaultStatus || 'todo');
    const [startDate, setStartDate] = useState(task?.startDate || defaultStartDate || '');
    const [endDate, setEndDate] = useState(task?.endDate || '');
    const [completionPercent, setCompletionPercent] = useState(task?.completionPercent ?? 0);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) {
            setError(`${taskNoun} name is required`);
            return;
        }
        setSaving(true);
        setError('');
        try {
            await onSubmit({
                name: name.trim(),
                status,
                startDate: startDate || null,
                endDate: endDate || null,
                completionPercent,
            });
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to save task');
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!task || !onDelete) return;
        if (!confirm(`Are you sure you want to delete this ${taskNoun.toLowerCase()}?`)) return;
        setDeleting(true);
        try {
            await onDelete(task.id);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : `Failed to delete ${taskNoun.toLowerCase()}`);
            setDeleting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
                <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                    <h2 className="text-xl font-semibold text-slate-800">{isEditing ? `Edit ${taskNoun}` : 'New Task'}</h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">{taskNoun} Name</label>
                        <input
                            autoFocus
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                            placeholder="e.g. Pour foundation slab"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                        <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value as TaskStatus)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                        >
                            {(Object.keys(STATUS_LABELS) as TaskStatus[]).map(s => (
                                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Start Date</label>
                            <input
                                type="date"
                                value={startDate || ''}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">End Date</label>
                            <input
                                type="date"
                                value={endDate || ''}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Progress ({completionPercent}%)</label>
                        <input
                            type="range"
                            min="0" max="100"
                            value={completionPercent}
                            onChange={(e) => setCompletionPercent(parseInt(e.target.value))}
                            className="w-full accent-brand-600"
                        />
                    </div>

                    {error && (
                        <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm">{error}</div>
                    )}

                    <div className="flex justify-between items-center pt-2">
                        <div>
                            {isEditing && onDelete && (
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={deleting || saving}
                                    className="text-sm text-red-600 hover:text-red-700 disabled:opacity-50"
                                >
                                    {deleting ? 'Deleting...' : `Delete ${taskNoun}`}
                                </button>
                            )}
                        </div>
                        <div className="flex gap-3">
                            <button type="button" onClick={onClose} className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 text-sm">
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={saving || deleting}
                                className="px-4 py-2 text-white bg-brand-600 rounded-md hover:bg-brand-700 disabled:opacity-50 text-sm font-medium flex items-center gap-2"
                            >
                                {saving && <span className="animate-spin h-4 w-4 border-b-2 border-white rounded-full"></span>}
                                {isEditing ? 'Save Changes' : 'Add Task'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}
