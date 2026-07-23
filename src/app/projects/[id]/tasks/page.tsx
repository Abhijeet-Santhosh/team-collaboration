"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { GanttView } from '@/components/projects/tasks/GanttView';
import { ListView } from '@/components/projects/tasks/ListView';
import { KanbanView } from '@/components/projects/tasks/KanbanView';
import { CalendarView } from '@/components/projects/tasks/CalendarView';
import { TaskImportExport } from '@/components/projects/tasks/TaskImportExport';
import { Task } from '@/components/projects/tasks/types';

type ViewKey = 'list' | 'kanban' | 'calendar' | 'gantt';

const VIEWS: { key: ViewKey; label: string }[] = [
    { key: 'list', label: 'List' },
    { key: 'kanban', label: 'Kanban' },
    { key: 'calendar', label: 'Calendar' },
    { key: 'gantt', label: 'Gantt' },
];

export default function ProjectTasksPage({ params }: { params: Promise<{ id: string }> }) {
    const { user } = useAuth();
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [view, setView] = useState<ViewKey>('list');
    const { id } = React.use(params);

    const fetchTasks = useCallback(async () => {
        if (!user) return;
        try {
            const res = await fetch(`/api/projects/${id}/tasks`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to fetch tasks');
            setTasks(data.tasks);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoading(false);
        }
    }, [id, user]);

    useEffect(() => {
        fetchTasks();
    }, [fetchTasks]);

    const handleUpdateTask = async (taskId: string, updates: Partial<Task>) => {
        // Optimistic update
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, ...updates } : t));

        try {
            await fetch(`/api/projects/${id}/tasks/${taskId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updates)
            });
        } catch (err) {
            console.error("Failed to update task", err);
            fetchTasks(); // Revert on failure
        }
    };

    // Deletes without a confirm prompt of its own — used by TaskModal, which already confirms.
    const deleteTask = async (taskId: string) => {
        const res = await fetch(`/api/projects/${id}/tasks/${taskId}`, { method: 'DELETE' });
        if (!res.ok) {
            const data = await res.json();
            throw new Error(data.error);
        }
        setTasks(prev => prev.filter(t => t.id !== taskId));
    };

    const handleDeleteTask = async (taskId: string) => {
        const isSubTask = !!tasks.find(t => t.id === taskId)?.parentTaskId;
        const noun = isSubTask ? 'sub task' : 'task';
        if (!confirm(`Are you sure you want to delete this ${noun}?`)) return;
        try {
            await deleteTask(taskId);
        } catch (err) {
            alert(err instanceof Error ? err.message : `Failed to delete ${noun}`);
        }
    };

    // Used by TaskModal (Kanban/Calendar) — throws on failure so the modal can show the error inline.
    const createTask = async (payload: Partial<Task>) => {
        const res = await fetch(`/api/projects/${id}/tasks`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'New Task',
                parentTaskId: null,
                completionPercent: 0,
                status: 'todo',
                sortOrder: tasks.length,
                ...payload,
            })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        setTasks(prev => [...prev, data.task]);
    };

    const handleAddTask = async (parentTaskId: string | null = null) => {
        try {
            await createTask({ parentTaskId, sortOrder: tasks.length });
        } catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to add task');
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center mt-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
            </div>
        );
    }

    if (error) {
        return <div className="text-red-600 bg-red-50 p-4 rounded-lg">{error}</div>;
    }

    return (
        <div className="h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
                <div className="inline-flex bg-slate-100 rounded-lg p-1 self-start">
                    {VIEWS.map(v => (
                        <button
                            key={v.key}
                            onClick={() => setView(v.key)}
                            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                                view === v.key
                                    ? 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-700'
                            }`}
                        >
                            {v.label}
                        </button>
                    ))}
                </div>
                <TaskImportExport projectId={id} onImported={fetchTasks} />
            </div>

            {view === 'list' && (
                <ListView
                    tasks={tasks}
                    onAddTask={handleAddTask}
                    onUpdateTask={handleUpdateTask}
                    onDeleteTask={handleDeleteTask}
                />
            )}

            {view === 'kanban' && (
                <KanbanView
                    tasks={tasks}
                    onCreateTask={createTask}
                    onUpdateTask={handleUpdateTask}
                    onDeleteTask={deleteTask}
                />
            )}

            {view === 'calendar' && (
                <CalendarView
                    tasks={tasks}
                    onCreateTask={createTask}
                    onUpdateTask={handleUpdateTask}
                    onDeleteTask={deleteTask}
                />
            )}

            {view === 'gantt' && (
                <GanttView
                    tasks={tasks}
                    onAddTask={handleAddTask}
                    onUpdateTask={handleUpdateTask}
                    onDeleteTask={handleDeleteTask}
                />
            )}
        </div>
    );
}
