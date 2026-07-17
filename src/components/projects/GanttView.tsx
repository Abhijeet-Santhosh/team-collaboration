import React, { useState, useMemo } from 'react';

export type Task = {
    id: string;
    parentTaskId: string | null;
    name: string;
    assignedUserId: string | null;
    startDate: string | null;
    endDate: string | null;
    completionPercent: number;
    sortOrder: number;
};

type GanttViewProps = {
    tasks: Task[];
    onUpdateTask: (id: string, updates: Partial<Task>) => void;
    onDeleteTask: (id: string) => void;
    onAddTask: (parentTaskId: string | null) => void;
};

export function GanttView({ tasks, onUpdateTask, onDeleteTask, onAddTask }: GanttViewProps) {
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});

    // Build hierarchy
    const taskTree = useMemo(() => {
        const map = new Map<string, Task & { children: any[] }>();
        const roots: any[] = [];
        
        tasks.sort((a, b) => a.sortOrder - b.sortOrder).forEach(t => {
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
    }, [tasks]);

    const toggleExpand = (id: string) => {
        setExpanded(prev => ({ ...prev, [id]: !prev[id] }));
    };

    // Calculate dates for timeline scale
    const { minDate, maxDate, totalDays } = useMemo(() => {
        let min = new Date("2099-01-01").getTime();
        let max = new Date("2000-01-01").getTime();
        let found = false;

        tasks.forEach(t => {
            if (t.startDate) {
                const s = new Date(t.startDate).getTime();
                if (s < min) min = s;
                found = true;
            }
            if (t.endDate) {
                const e = new Date(t.endDate).getTime();
                if (e > max) max = e;
                found = true;
            }
        });

        if (!found) {
            min = Date.now() - 7 * 24 * 60 * 60 * 1000;
            max = Date.now() + 14 * 24 * 60 * 60 * 1000;
        } else {
            // pad 7 days before and after
            min -= 7 * 24 * 60 * 60 * 1000;
            max += 14 * 24 * 60 * 60 * 1000;
        }

        return { minDate: min, maxDate: max, totalDays: Math.ceil((max - min) / (1000 * 60 * 60 * 24)) };
    }, [tasks]);

    const renderTaskRow = (task: any, depth: number) => {
        const isExpanded = expanded[task.id] !== false; // default true
        const hasChildren = task.children.length > 0;

        // Calculate bar position
        let leftPercent = 0;
        let widthPercent = 0;
        let isMilestone = !task.endDate;

        if (task.startDate) {
            const startT = new Date(task.startDate).getTime();
            leftPercent = Math.max(0, ((startT - minDate) / (maxDate - minDate)) * 100);
            
            if (task.endDate) {
                const endT = new Date(task.endDate).getTime();
                widthPercent = Math.max(0.5, ((endT - startT) / (maxDate - minDate)) * 100);
            } else {
                widthPercent = 0.5; // Milestone tick
            }
        }

        // Color logic
        let barColor = "bg-green-500";
        if (task.endDate) {
            const endT = new Date(task.endDate).getTime();
            const today = Date.now();
            if (task.completionPercent < 100 && endT < today) {
                barColor = "bg-red-500"; // Overdue
            } else {
                const totalDur = endT - new Date(task.startDate || task.endDate).getTime();
                const elapsed = today - new Date(task.startDate || task.endDate).getTime();
                if (totalDur > 0) {
                    const expectedPercent = Math.max(0, Math.min(100, (elapsed / totalDur) * 100));
                    if (task.completionPercent < expectedPercent - 10) {
                        barColor = "bg-amber-500"; // At risk
                    }
                }
            }
        }

        return (
            <React.Fragment key={task.id}>
                {/* Fixed Left List row */}
                <div className="flex border-b border-slate-200 bg-white hover:bg-slate-50 transition-colors group">
                    <div className="min-w-[400px] w-[400px] flex-shrink-0 border-r border-slate-200 flex items-center px-4 py-2">
                        <div style={{ paddingLeft: `${depth * 1.5}rem` }} className="flex items-center w-full">
                            {hasChildren ? (
                                <button onClick={() => toggleExpand(task.id)} className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 mr-1">
                                    {isExpanded ? '▼' : '▶'}
                                </button>
                            ) : <span className="w-6"></span>}
                            <input 
                                value={task.name}
                                onChange={(e) => onUpdateTask(task.id, { name: e.target.value })}
                                className="font-medium text-sm text-slate-800 bg-transparent border-none focus:ring-1 focus:ring-brand-500 rounded px-1 flex-1 py-1"
                            />
                            <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                                <button onClick={() => onAddTask(task.id)} className="text-brand-600 hover:text-brand-800 px-1" title="Add Subtask">+</button>
                                <button onClick={() => onDeleteTask(task.id)} className="text-red-500 hover:text-red-700 px-1" title="Delete">×</button>
                            </div>
                        </div>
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
                    <div className="min-w-[100px] w-[100px] flex-shrink-0 border-r border-slate-200 px-3 py-2 flex items-center">
                        <input 
                            type="number" 
                            min="0" max="100"
                            className="text-xs text-slate-800 w-12 text-right bg-slate-100 border-none rounded py-1 focus:ring-1 focus:ring-brand-500 px-1"
                            value={task.completionPercent}
                            onChange={(e) => onUpdateTask(task.id, { completionPercent: parseInt(e.target.value) || 0 })}
                        />
                        <span className="text-xs text-slate-500 ml-1">%</span>
                    </div>

                    {/* Timeline row */}
                    <div className="flex-1 relative min-w-[800px] bg-slate-50/50">
                        {/* Background timeline grid lines (optional, for visibility) */}
                        {task.startDate && (
                            <div 
                                className="absolute top-1.5 bottom-1.5 rounded-sm overflow-hidden shadow-sm hover:ring-1 hover:ring-slate-400 group-hover:opacity-100 transition-all cursor-pointer"
                                style={{ 
                                    left: `${leftPercent}%`, 
                                    width: isMilestone ? '8px' : `${widthPercent}%`,
                                    height: '24px',
                                    transform: isMilestone ? 'rotate(45deg)' : 'none',
                                    borderRadius: isMilestone ? '2px' : '4px',
                                    backgroundColor: isMilestone ? '#3b82f6' : '#e2e8f0'
                                }}
                            >
                                {!isMilestone && (
                                     <div 
                                        className={`h-full ${barColor} opacity-90`}
                                        style={{ width: `${task.completionPercent}%` }}
                                    ></div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {isExpanded && task.children.map((child: any) => renderTaskRow(child, depth + 1))}
            </React.Fragment>
        );
    };

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[calc(100vh-250px)]">
            <div className="flex border-b border-slate-200 bg-slate-50 shadow-sm z-10 sticky top-0 font-medium text-xs text-slate-600 uppercase tracking-wider">
                <div className="min-w-[400px] w-[400px] border-r border-slate-200 px-4 py-3">Task Name</div>
                <div className="min-w-[120px] w-[120px] border-r border-slate-200 px-4 py-3">Start Date</div>
                <div className="min-w-[120px] w-[120px] border-r border-slate-200 px-4 py-3">End Date</div>
                <div className="min-w-[100px] w-[100px] border-r border-slate-200 px-4 py-3">Progress</div>
                <div className="flex-1 min-w-[800px] px-4 py-3 text-slate-400">Timeline</div>
            </div>
            
            <div className="overflow-auto flex-1 hide-scrollbar">
                <div className="min-w-max">
                    {taskTree.length === 0 ? (
                        <div className="p-8 text-center text-slate-500">No tasks found. Click "Add Task" to start.</div>
                    ) : (
                        taskTree.map(task => renderTaskRow(task, 0))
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
