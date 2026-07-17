"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { GanttView, Task } from '@/components/projects/GanttView';

export default function ProjectTasksPage({ params }: { params: Promise<{ id: string }> }) {
    const { user } = useAuth();
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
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

    const handleDeleteTask = async (taskId: string) => {
        if (!confirm('Are you sure you want to delete this task?')) return;

        try {
            const res = await fetch(`/api/projects/${id}/tasks/${taskId}`, {
                method: 'DELETE'
            });

            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error);
            }

            setTasks(prev => prev.filter(t => t.id !== taskId));
        } catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to delete task');
        }
    };

    const handleAddTask = async (parentTaskId: string | null = null) => {
        try {
            const res = await fetch(`/api/projects/${id}/tasks`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: 'New Task',
                    parentTaskId,
                    completionPercent: 0,
                    sortOrder: tasks.length
                })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            setTasks(prev => [...prev, data.task]);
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
            <h2 className="text-lg font-semibold text-slate-800 mb-4 hidden">Tasks & Schedule</h2>
            <GanttView
                tasks={tasks}
                onAddTask={handleAddTask}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
            />
        </div>
    );
}
