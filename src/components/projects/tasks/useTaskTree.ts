import { useMemo } from 'react';
import { Task } from './types';

export type TaskNode = Task & { children: TaskNode[] };

export function buildTaskTree(tasks: Task[]): TaskNode[] {
    const map = new Map<string, TaskNode>();
    const roots: TaskNode[] = [];

    [...tasks].sort((a, b) => a.sortOrder - b.sortOrder).forEach(t => {
        map.set(t.id, { ...t, children: [] });
    });

    tasks.forEach(t => {
        if (t.parentTaskId && map.has(t.parentTaskId)) {
            map.get(t.parentTaskId)!.children.push(map.get(t.id)!);
        } else {
            roots.push(map.get(t.id)!);
        }
    });

    return roots;
}

export function useTaskTree(tasks: Task[]) {
    return useMemo(() => buildTaskTree(tasks), [tasks]);
}
