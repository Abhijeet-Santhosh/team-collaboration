export type TaskStatus = 'todo' | 'in_progress' | 'done';

export type Task = {
    id: string;
    parentTaskId: string | null;
    name: string;
    assignedUserId: string | null;
    startDate: string | null;
    endDate: string | null;
    completionPercent: number;
    status: TaskStatus;
    sortOrder: number;
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
    todo: 'To Do',
    in_progress: 'In Progress',
    done: 'Done',
};
