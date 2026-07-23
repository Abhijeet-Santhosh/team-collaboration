import React, { useState } from 'react';
import { Task, TaskStatus, STATUS_LABELS } from './types';
import { useTaskTree, TaskNode } from './useTaskTree';

type ListViewProps = {
    tasks: Task[];
    onUpdateTask: (id: string, updates: Partial<Task>) => void;
    onDeleteTask: (id: string) => void;
    onAddTask: (parentTaskId: string | null) => void;
};

const STATUS_SELECT_CLASSES: Record<TaskStatus, string> = {
    todo: 'bg-slate-100 text-slate-700',
    in_progress: 'bg-amber-100 text-amber-800',
    done: 'bg-green-100 text-green-800',
};

export function ListView({ tasks, onUpdateTask, onDeleteTask, onAddTask }: ListViewProps) {
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const taskTree = useTaskTree(tasks);

    const toggleExpand = (id: string) => {
        setExpanded(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const renderRow = (task: TaskNode, depth: number) => {
        const isExpanded = expanded[task.id] !== false;
        const hasChildren = task.children.length > 0;

        return (
            <React.Fragment key={task.id}>
                <div className="flex border-b border-slate-200 bg-white hover:bg-slate-50 transition-colors group">
                    <div className="flex-1 min-w-[280px] flex items-center px-4 py-2 border-r border-slate-200">
                        <div style={{ paddingLeft: `${depth * 1.5}rem` }} className="flex items-center w-full">
                            {hasChildren ? (
                                <button onClick={() => toggleExpand(task.id)} className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 mr-1">
                                    {isExpanded ? '▼' : '▶'}
                                </button>
                            ) : <span className="w-6"></span>}
                            {depth > 0 && (
                                <span className="text-[10px] font-medium text-slate-400 bg-slate-100 rounded px-1.5 py-0.5 mr-2 flex-shrink-0">Sub Task</span>
                            )}
                            <input
                                value={task.name}
                                onChange={(e) => onUpdateTask(task.id, { name: e.target.value })}
                                className="font-medium text-sm text-slate-800 bg-transparent border-none focus:ring-1 focus:ring-brand-500 rounded px-1 flex-1 py-1"
                            />
                            <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                                <button onClick={() => onAddTask(task.id)} className="text-brand-600 hover:text-brand-800 px-1" title="Add Sub Task">+</button>
                                <button onClick={() => onDeleteTask(task.id)} className="text-red-500 hover:text-red-700 px-1" title="Delete">×</button>
                            </div>
                        </div>
                    </div>
                    <div className="min-w-[140px] w-[140px] flex-shrink-0 border-r border-slate-200 px-3 py-2 flex items-center">
                        <select
                            value={task.status}
                            onChange={(e) => onUpdateTask(task.id, {
                                status: e.target.value as TaskStatus,
                                ...(e.target.value === 'done' ? { completionPercent: 100 } : {})
                            })}
                            className={`text-xs font-medium rounded px-2 py-1 border-none focus:ring-1 focus:ring-brand-500 w-full ${STATUS_SELECT_CLASSES[task.status]}`}
                        >
                            {(Object.keys(STATUS_LABELS) as TaskStatus[]).map(s => (
                                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                            ))}
                        </select>
                    </div>
                    <div className="min-w-[120px] w-[120px] flex-shrink-0 border-r border-slate-200 px-4 py-2 flex items-center">
                        <input
                            type="date"
                            className="text-xs text-slate-600 bg-transparent w-full cursor-pointer focus:outline-none"
                            value={task.startDate || ''}
                            onChange={(e) => onUpdateTask(task.id, { startDate: e.target.value })}
                        />
                    </div>
                    <div className="min-w-[120px] w-[120px] flex-shrink-0 border-r border-slate-200 px-4 py-2 flex items-center">
                        <input
                            type="date"
                            className="text-xs text-slate-600 bg-transparent w-full cursor-pointer focus:outline-none"
                            value={task.endDate || ''}
                            onChange={(e) => onUpdateTask(task.id, { endDate: e.target.value })}
                        />
                    </div>
                    <div className="min-w-[100px] w-[100px] flex-shrink-0 px-3 py-2 flex items-center">
                        <input
                            type="number"
                            min="0" max="100"
                            className="text-xs text-slate-800 w-12 text-right bg-slate-100 border-none rounded py-1 focus:ring-1 focus:ring-brand-500 px-1"
                            value={task.completionPercent}
                            onChange={(e) => onUpdateTask(task.id, { completionPercent: parseInt(e.target.value) || 0 })}
                        />
                        <span className="text-xs text-slate-500 ml-1">%</span>
                    </div>
                </div>

                {isExpanded && task.children.map((child) => renderRow(child, depth + 1))}
            </React.Fragment>
        );
    };

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[calc(100vh-250px)]">
            <div className="flex border-b border-slate-200 bg-slate-50 shadow-sm z-10 sticky top-0 font-medium text-xs text-slate-600 uppercase tracking-wider">
                <div className="flex-1 min-w-[280px] border-r border-slate-200 px-4 py-3">Task Name</div>
                <div className="min-w-[140px] w-[140px] border-r border-slate-200 px-3 py-3">Status</div>
                <div className="min-w-[120px] w-[120px] border-r border-slate-200 px-4 py-3">Start Date</div>
                <div className="min-w-[120px] w-[120px] border-r border-slate-200 px-4 py-3">End Date</div>
                <div className="min-w-[100px] w-[100px] px-3 py-3">Progress</div>
            </div>

            <div className="overflow-auto flex-1 hide-scrollbar">
                <div className="min-w-max">
                    {taskTree.length === 0 ? (
                        <div className="p-8 text-center text-slate-500">No tasks found. Click &quot;Add New Task&quot; to start.</div>
                    ) : (
                        taskTree.map(task => renderRow(task, 0))
                    )}
                </div>
            </div>
            <div className="p-3 border-t border-slate-200 bg-slate-50">
                <button
                    onClick={() => onAddTask(null)}
                    className="text-sm font-medium text-brand-600 hover:text-brand-700 bg-brand-50 px-3 py-1.5 rounded transition-colors border border-brand-100"
                >
                    + Add New Task
                </button>
            </div>
        </div>
    );
}
