import React from 'react';
import Link from 'next/link';
import { StatusBadge } from '@/components/ui/StatusBadge';

type ProjectCardProps = {
    project: any;
};

export function ProjectCard({ project }: ProjectCardProps) {
    const formatCurrency = (val: number | string) => {
        return Number(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    };

    return (
        <Link href={`/projects/${project.id}`} className="block">
            <div className="bg-white rounded-xl shadow-sm hover:shadow-md transition-shadow border border-slate-200 p-6 group cursor-pointer h-full flex flex-col">
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <h3 className="text-lg font-bold text-slate-900 group-hover:text-brand-600 transition-colors">{project.name}</h3>
                        <p className="text-sm font-medium text-slate-500">{project.clientName}</p>
                    </div>
                    <StatusBadge status={project.bgHealthStatus === 'green' ? 'On Track' : project.bgHealthStatus === 'amber' ? 'At Risk' : 'Behind'} />
                </div>

                <div className="mb-6 flex-1 text-sm">
                    <span className="text-slate-500">Contract Value: </span>
                    <span className="font-semibold text-slate-800">
                        AED {formatCurrency(project.revisedContractValue || project.originalContractValue)}
                    </span>
                </div>

                <div className="space-y-4 pt-4 border-t border-slate-100">
                    <div>
                        <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-500">Budget Consumed ({project.budgetSpentPercent}%) vs Timeline ({project.timelinePercent}%)</span>
                        </div>
                        <div className="relative w-full bg-slate-100 rounded-full h-2 overflow-hidden mb-1">
                            <div 
                                className="absolute top-0 bottom-0 left-0 bg-slate-400 opacity-30"
                                style={{ width: `${project.timelinePercent}%` }}
                            ></div>
                            <div 
                                className={`absolute top-0 bottom-0 left-0 ${project.budgetSpentPercent > 100 ? 'bg-red-500' : 'bg-brand-500'}`}
                                style={{ width: `${Math.min(100, project.budgetSpentPercent)}%` }}
                            ></div>
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400">
                            <span>0%</span>
                            <span>Timeline Marker &nbsp;▼</span>
                            <span>100%</span>
                        </div>
                    </div>

                    <div>
                        <div className="flex justify-between text-xs mb-1">
                            <span className="text-slate-500 font-medium">Task Completion</span>
                            <span className="font-semibold text-green-700">{project.taskCompletionPercent}%</span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div 
                                className="h-2 rounded-full bg-green-500"
                                style={{ width: `${Math.min(100, project.taskCompletionPercent)}%` }}
                            ></div>
                        </div>
                    </div>
                </div>
            </div>
        </Link>
    );
}
