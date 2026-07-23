import React from 'react';

type StatusBadgeProps = {
    status: string;
};

export function StatusBadge({ status }: StatusBadgeProps) {
    let bgColor = "bg-slate-100";
    let textColor = "text-slate-800";
    let dotColor = "bg-slate-500";

    const normalizedStatus = status.toLowerCase().replace('_', ' ');

    if (normalizedStatus === 'active' || normalizedStatus === 'on track') {
        bgColor = "bg-green-100";
        textColor = "text-green-800";
        dotColor = "bg-green-500";
    } else if (normalizedStatus === 'on hold' || normalizedStatus === 'at risk') {
        bgColor = "bg-amber-100";
        textColor = "text-amber-800";
        dotColor = "bg-amber-500";
    } else if (normalizedStatus === 'completed') {
        bgColor = "bg-brand-100";
        textColor = "text-brand-800";
        dotColor = "bg-brand-500";
    } else if (normalizedStatus === 'behind' || normalizedStatus === 'overdue') {
        bgColor = "bg-red-100";
        textColor = "text-red-800";
        dotColor = "bg-red-500";
    }

    return (
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${bgColor} ${textColor} capitalize`}>
            <svg className={`mr-1.5 h-2 w-2 ${dotColor} rounded-full`} fill="currentColor" viewBox="0 0 8 8">
                <circle cx="4" cy="4" r="3" />
            </svg>
            {normalizedStatus}
        </span>
    );
}
