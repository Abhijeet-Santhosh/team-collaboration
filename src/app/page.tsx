"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { ProjectCard } from '@/components/dashboard/ProjectCard';
import { PortfolioSplitBar } from '@/components/dashboard/PortfolioSplitBar';
import { TaskStatusCard } from '@/components/dashboard/TaskStatusCard';
import { ManHoursCard } from '@/components/dashboard/ManHoursCard';
import { AttentionTasksCard } from '@/components/dashboard/AttentionTasksCard';
import Link from 'next/link';

type DashboardProject = {
    id: string;
    name: string;
    clientName: string;
    status: string;
    originalContractValue: string | number;
    revisedContractValue: string | number | null;
    originalStartDate: string | null;
    originalEndDate: string | null;
    revisedEndDate: string | null;
    invoiceCosts: number;
    laborCosts: number;
    totalSpent: number;
    taskCompletionPercent: number;
    budgetSpentPercent: number;
    timelinePercent: number;
    bgHealthStatus: 'green' | 'amber' | 'red';
};

type DashboardData = {
    totalActiveProjects: number;
    totalBudget: number;
    totalSpent: number;
    totalInvoiceCosts: number;
    totalLaborCosts: number;
    cashPosition: number;
    activeProjects: DashboardProject[];
    taskStats: { todo: number; inProgress: number; done: number; overdue: number };
    manHours: { totalHours: number; totalCost: number; byProject: { projectId: string; projectName: string; hours: number; cost: number }[] };
    attentionTasks: {
        id: string; name: string; projectId: string; projectName: string;
        endDate: string; status: 'todo' | 'in_progress' | 'done'; isOverdue: boolean;
    }[];
};

export default function DashboardPage() {
    const { user } = useAuth();
    const { can, loading: permsLoading } = usePermissions();
    const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchDashboard = useCallback(async () => {
        if (!user) return;
        try {
            const res = await fetch('/api/dashboard');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to fetch dashboard');
            setDashboardData(data.dashboard);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        if (!permsLoading) {
            if (!can('dashboard', 'view')) {
                setError("You don't have permission to view the dashboard");
                setLoading(false);
                return;
            }
            fetchDashboard();
        }
    }, [user, permsLoading, can, fetchDashboard]);

    if (permsLoading || loading) {
        return (
            <div className="p-8 max-w-7xl mx-auto space-y-8 animate-pulse">
                <div className="h-8 bg-slate-200 rounded w-1/4"></div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    {[1,2,3,4].map(i => <div key={i} className="h-32 bg-slate-200 rounded-xl"></div>)}
                </div>
                <div className="h-6 bg-slate-200 rounded w-1/6 mt-8"></div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-4">
                    {[1,2,3].map(i => <div key={i} className="h-64 bg-slate-200 rounded-xl"></div>)}
                </div>
            </div>
        );
    }

    if (error) {
        return <div className="p-8 text-red-600 bg-red-50 m-8 rounded-lg">{error}</div>;
    }

    if (!dashboardData) return null;

    return (
        <div className="p-8 max-w-7xl mx-auto">
            <div className="mb-8 flex justify-between items-end">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
                    <p className="text-slate-500 mt-1">Here's your company overview at a glance.</p>
                </div>
                {can('projects', 'create') && (
                    <Link href="/projects" className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg font-medium transition-colors text-sm shadow-sm">
                        Go to Projects
                    </Link>
                )}
            </div>

            <SummaryCards
                totalProjects={dashboardData.totalActiveProjects}
                totalBudget={dashboardData.totalBudget}
                totalSpent={dashboardData.totalSpent}
                cashPosition={dashboardData.cashPosition}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                <PortfolioSplitBar
                    projects={dashboardData.activeProjects.map((p) => ({
                        id: p.id,
                        name: p.name,
                        revenue: parseFloat(String(p.revisedContractValue)) || parseFloat(String(p.originalContractValue)) || 0,
                        expense: p.totalSpent,
                    }))}
                />
                <TaskStatusCard stats={dashboardData.taskStats} />
                <ManHoursCard manHours={dashboardData.manHours} />
                <AttentionTasksCard tasks={dashboardData.attentionTasks} />
            </div>

            <div className="mt-12">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-bold text-slate-900">Active Projects Watchlist</h2>
                    <Link href="/projects" className="text-sm font-medium text-brand-600 hover:text-brand-800 transition-colors">
                        View all projects →
                    </Link>
                </div>
                
                {dashboardData.activeProjects.length === 0 ? (
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-12 text-center">
                        <svg className="w-12 h-12 text-slate-300 mx-auto mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                        </svg>
                        <h3 className="text-lg font-medium text-slate-900 mb-1">No active projects</h3>
                        <p className="text-slate-500 mb-4">You don't have any active projects assigned to you.</p>
                        {can('projects', 'create') && (
                            <Link href="/projects" className="inline-flex items-center px-4 py-2 bg-brand-50 text-brand-700 font-medium rounded-lg hover:bg-brand-100 transition-colors">
                                Create your first project
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {dashboardData.activeProjects.map((p) => (
                            <ProjectCard key={p.id} project={p} />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
