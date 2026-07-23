"use client";

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePermissions } from '@/hooks/usePermissions';

export default function ProjectSettingsPage({ params }: { params: Promise<{ id: string }> }) {
    const { can } = usePermissions();
    const router = useRouter();
    const { id } = React.use(params);

    const [status, setStatus] = useState<string>('active');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [updatingStatus, setUpdatingStatus] = useState(false);

    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [deleteError, setDeleteError] = useState('');

    useEffect(() => {
        const fetchProject = async () => {
            try {
                const res = await fetch(`/api/projects/${id}/summary`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'Failed to fetch project');
                setStatus(data.project.status === 'inactive' ? 'inactive' : 'active');
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Unknown error');
            } finally {
                setLoading(false);
            }
        };
        fetchProject();
    }, [id]);

    const handleToggleStatus = async () => {
        const nextStatus = status === 'active' ? 'inactive' : 'active';
        setUpdatingStatus(true);
        setError('');
        try {
            const res = await fetch(`/api/projects/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: nextStatus }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to update status');
            setStatus(nextStatus);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setUpdatingStatus(false);
        }
    };

    const handleDeleteProject = async () => {
        setDeleting(true);
        setDeleteError('');
        try {
            const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Failed to delete project');
            }
            router.push('/projects');
        } catch (err) {
            setDeleteError(err instanceof Error ? err.message : 'Unknown error');
            setDeleting(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-64">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
            </div>
        );
    }

    const canEdit = can('projects', 'edit');
    const canDelete = can('projects', 'delete');

    return (
        <div className="space-y-6 max-w-3xl">
            {error && (
                <div className="text-red-600 bg-red-50 p-4 rounded-lg text-sm">{error}</div>
            )}

            {/* Project Status */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-1">Project Status</h2>
                <p className="text-slate-500 text-sm mb-4">
                    Mark this project as inactive to hide it from active workflows without deleting it.
                </p>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                            status === 'active' ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-800'
                        }`}>
                            <svg className={`mr-1.5 h-2 w-2 rounded-full ${status === 'active' ? 'bg-green-500' : 'bg-slate-500'}`} fill="currentColor" viewBox="0 0 8 8">
                                <circle cx="4" cy="4" r="3" />
                            </svg>
                            {status}
                        </span>
                    </div>
                    <button
                        onClick={handleToggleStatus}
                        disabled={!canEdit || updatingStatus}
                        className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
                    >
                        {updatingStatus ? 'Updating...' : `Mark as ${status === 'active' ? 'Inactive' : 'Active'}`}
                    </button>
                </div>
            </div>

            {/* Delete Project */}
            <div className="bg-white rounded-xl shadow-sm border border-red-200 p-6">
                <h2 className="text-lg font-semibold text-red-700 mb-1">Delete Project</h2>
                <p className="text-slate-500 text-sm mb-4">
                    Permanently delete this project and all of its associated data. This cannot be undone.
                </p>
                <button
                    onClick={() => setShowDeleteModal(true)}
                    disabled={!canDelete}
                    className="px-4 py-2 text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
                >
                    Delete Project
                </button>
            </div>

            {showDeleteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
                        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                            <h2 className="text-xl font-semibold text-slate-800">Delete Project</h2>
                            <button
                                onClick={() => !deleting && setShowDeleteModal(false)}
                                className="text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <div className="p-6 space-y-4">
                            <p className="text-slate-700 text-sm">
                                This will permanently delete the project along with all of its tasks, invoices,
                                man hours, revisions, and team assignments. This action cannot be undone.
                            </p>

                            {deleteError && (
                                <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm">{deleteError}</div>
                            )}

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setShowDeleteModal(false)}
                                    disabled={deleting}
                                    className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDeleteProject}
                                    disabled={deleting}
                                    className="px-4 py-2 text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50 flex items-center gap-2"
                                >
                                    {deleting && <span className="animate-spin h-4 w-4 border-b-2 border-white rounded-full"></span>}
                                    {deleting ? 'Deleting...' : 'Delete Project'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
