"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';

export default function ProjectLayout({
    children,
    params,
}: {
    children: React.ReactNode;
    params: Promise<{ id: string }>;
}) {
    const { user } = useAuth();
    const { can, loading: permsLoading } = usePermissions();
    const pathname = usePathname();
    const [project, setProject] = useState<any>(null);
    const { id } = React.use(params);

    useEffect(() => {
        if (!user) return;
        const fetchProject = async () => {
            try {
                const res = await fetch(`/api/projects/${id}/summary`);
                if (res.ok) {
                    const data = await res.json();
                    setProject(data.project);
                }
            } catch (err) {
                console.error('Failed to fetch project header', err);
            }
        };
        fetchProject();
    }, [id, user]);

    const tabs = [
        { name: 'Overview', href: `/projects/${id}`, section: 'projects' },
        { name: 'Tasks & Schedule', href: `/projects/${id}/tasks`, section: 'tasks' },
        { name: 'Invoices', href: `/projects/${id}/invoices`, section: 'invoices' },
        { name: 'Man Hours', href: `/projects/${id}/manhours`, section: 'manhours' },
        { name: 'Files', href: `/projects/${id}/files`, section: 'files' },
        { name: 'Team', href: `/projects/${id}/team`, section: 'team' },
        { name: 'Settings', href: `/projects/${id}/settings`, section: 'projects', requireEdit: true },
    ];

    if (permsLoading) {
        return <div className="p-8"><div className="animate-pulse h-8 bg-slate-200 rounded w-1/4 mb-8"></div></div>;
    }

    return (
        <div className="flex-1 flex flex-col min-h-0 bg-slate-50">
            {/* Header section */}
            <div className="bg-white border-b border-slate-200 px-8 pt-8 pb-0">
                <div className="flex items-center space-x-3 mb-6">
                    <Link href="/projects" className="text-slate-400 hover:text-slate-600 transition-colors">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                        </svg>
                    </Link>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900">
                            {project ? project.name : <span className="text-slate-300">Loading...</span>}
                        </h1>
                        <p className="text-slate-500 mt-1 flex items-center">
                            <svg className="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                            </svg>
                            {project ? project.clientName : <span className="text-slate-300">...</span>}
                        </p>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex space-x-8 overflow-x-auto hide-scrollbar">
                    {tabs.map((tab) => {
                        // Check if permission allows viewing this tab
                        if (tab.section !== 'projects' && !can(tab.section as any, 'view')) {
                            return null;
                        }
                        if (tab.requireEdit && !can('projects', 'edit') && !can('projects', 'delete')) {
                            return null;
                        }

                        const isActive = pathname === tab.href;
                        
                        return (
                            <Link
                                key={tab.name}
                                href={tab.href}
                                className={`whitespace-nowrap pb-4 border-b-2 font-medium text-sm transition-colors ${
                                    isActive
                                        ? 'border-brand-600 text-brand-600'
                                        : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                                }`}
                            >
                                {tab.name}
                            </Link>
                        );
                    })}
                </div>
            </div>

            {/* Tab content area */}
            <div className="flex-1 overflow-y-auto p-8 relative">
                {children}
            </div>
        </div>
    );
}
