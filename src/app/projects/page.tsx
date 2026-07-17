"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ProjectForm } from '@/components/projects/ProjectForm';

type Project = {
    id: string;
    name: string;
    clientName: string;
    status: string;
    revisedContractValue: number;
    budgetSpentPercent: number;
    taskCompletionPercent: number;
    originalStartDate: string;
    revisedEndDate: string;
};

export default function ProjectsPage() {
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showForm, setShowForm] = useState(false);

    const { user } = useAuth();
    const { can, role, loading: permissionsLoading } = usePermissions();
    const router = useRouter();

    const fetchProjects = useCallback(async () => {
        if (!user) return;
        setLoading(true);
        try {
            const res = await fetch('/api/projects');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to fetch projects');
            setProjects(data.projects || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        if (!permissionsLoading) {
            if (!can('projects', 'view') && !role?.permissions?.projects?.viewAll) {
                setError("You don't have permission to view projects");
                setLoading(false);
                return;
            }
            fetchProjects();
        }
    }, [user, permissionsLoading, can, role, fetchProjects]);

    const formatCurrency = (val: number | string | null) => {
        if (val == null) return "0.00";
        return Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const formatDate = (dateStr: string | null) => {
        if (!dateStr) return "-";
        return new Date(dateStr).toLocaleDateString();
    };

    const columns: Column<Project>[] = [
        { key: 'name', header: 'Project Name', render: (p) => <span className="font-medium text-slate-900">{p.name}</span> },
        { key: 'clientName', header: 'Client' },
        { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
        { key: 'revisedContractValue', header: 'Revised Contract Value', render: (p) => formatCurrency(p.revisedContractValue) },
        { key: 'budgetSpentPercent', header: '% Budget Spent', render: (p) => (
            <div className="flex items-center space-x-2 w-full max-w-[120px]">
                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div 
                        className={`h-2 rounded-full ${p.budgetSpentPercent > 100 ? 'bg-red-500' : 'bg-brand-500'}`} 
                        style={{ width: `${Math.min(100, Math.max(0, p.budgetSpentPercent))}%` }}
                    ></div>
                </div>
                <span className="text-xs text-slate-500 min-w-[2.5rem]">{p.budgetSpentPercent}%</span>
            </div>
        ) },
        { key: 'taskCompletionPercent', header: '% Tasks Complete', render: (p) => (
             <div className="flex items-center space-x-2 w-full max-w-[120px]">
                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div 
                        className={`h-2 rounded-full bg-green-500`} 
                        style={{ width: `${Math.min(100, Math.max(0, p.taskCompletionPercent))}%` }}
                    ></div>
                </div>
                <span className="text-xs text-slate-500 min-w-[2.5rem]">{Math.round(p.taskCompletionPercent)}%</span>
            </div>
        ) },
        { key: 'originalStartDate', header: 'Start Date', render: (p) => formatDate(p.originalStartDate) },
        { key: 'revisedEndDate', header: 'End Date', render: (p) => formatDate(p.revisedEndDate) },
    ];

    if (permissionsLoading || (loading && projects.length === 0)) {
        return (
            <div className="p-8 flex justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
            </div>
        );
    }

    if (error) {
        return <div className="p-8 text-red-600 bg-red-50 rounded-lg m-8">{error}</div>;
    }

    return (
        <div className="p-8 max-w-7xl mx-auto">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Projects</h1>
                    <p className="text-slate-500 mt-1">Manage and track all company projects.</p>
                </div>
                {can('projects', 'create') && (
                    <button 
                        onClick={() => setShowForm(true)}
                        className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm"
                    >
                        + Create Project
                    </button>
                )}
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <DataTable 
                    data={projects} 
                    columns={columns} 
                    searchKey="name" 
                    searchPlaceholder="Search projects..."
                    onRowClick={(p) => router.push(`/projects/${p.id}`)}
                />
            </div>

            {showForm && (
                <ProjectForm 
                    onClose={() => setShowForm(false)} 
                    onSuccess={() => {
                        setShowForm(false);
                        fetchProjects();
                    }}
                />
            )}
        </div>
    );
}
