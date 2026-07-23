import React, { useEffect, useState } from 'react';

export type TeamMember = {
    id: string;
    isExternal: boolean;
    userId: string | null;
    name: string;
    email: string | null;
    title: string | null;
    createdAt: string;
};

type Candidate = { id: string; displayName: string; email: string };

type TeamMemberModalProps = {
    projectId: string;
    editingMember?: TeamMember | null; // only external members are editable here
    onClose: () => void;
    onSaved: (member: TeamMember) => void;
};

export function TeamMemberModal({ projectId, editingMember, onClose, onSaved }: TeamMemberModalProps) {
    const isEditing = !!editingMember;

    const [mode, setMode] = useState<'existing' | 'external'>('existing');
    const [candidates, setCandidates] = useState<Candidate[]>([]);
    const [loadingCandidates, setLoadingCandidates] = useState(!isEditing);
    const [selectedUserId, setSelectedUserId] = useState('');

    const [name, setName] = useState(editingMember?.name || '');
    const [email, setEmail] = useState(editingMember?.email || '');
    const [title, setTitle] = useState(editingMember?.title || '');

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (isEditing) return;
        fetch(`/api/projects/${projectId}/team/candidates`)
            .then((res) => res.json())
            .then((data) => setCandidates(data.users || []))
            .catch(() => setError('Failed to load users'))
            .finally(() => setLoadingCandidates(false));
    }, [projectId, isEditing]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!isEditing && mode === 'existing' && !selectedUserId) {
            setError('Select a user to add');
            return;
        }
        if ((isEditing || mode === 'external') && !name.trim()) {
            setError('Name is required');
            return;
        }

        setSaving(true);
        try {
            const url = isEditing
                ? `/api/projects/${projectId}/team/${editingMember!.id}`
                : `/api/projects/${projectId}/team`;
            const method = isEditing ? 'PATCH' : 'POST';
            const body = isEditing
                ? { name: name.trim(), email: email.trim() || null, title: title.trim() || null }
                : mode === 'existing'
                    ? { userId: selectedUserId }
                    : { externalName: name.trim(), externalEmail: email.trim() || null, externalTitle: title.trim() || null };

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to save team member');

            onSaved(data.member);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to save team member');
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
                <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                    <h2 className="text-xl font-semibold text-slate-800">
                        {isEditing ? 'Edit External Contact' : 'Add Team Member'}
                    </h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {!isEditing && (
                        <div className="flex gap-4">
                            <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input type="radio" checked={mode === 'existing'} onChange={() => setMode('existing')} />
                                Existing app user
                            </label>
                            <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input type="radio" checked={mode === 'external'} onChange={() => setMode('external')} />
                                External contact
                            </label>
                        </div>
                    )}

                    {!isEditing && mode === 'existing' ? (
                        <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">User</label>
                            {loadingCandidates ? (
                                <p className="text-sm text-slate-400">Loading users…</p>
                            ) : candidates.length === 0 ? (
                                <p className="text-sm text-slate-400">Everyone in your company is already on this team.</p>
                            ) : (
                                <select
                                    value={selectedUserId}
                                    onChange={(e) => setSelectedUserId(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                                >
                                    <option value="" disabled>Select a user</option>
                                    {candidates.map((c) => (
                                        <option key={c.id} value={c.id}>{c.displayName} ({c.email})</option>
                                    ))}
                                </select>
                            )}
                        </div>
                    ) : (
                        <>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
                                <input
                                    autoFocus
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Jane Smith"
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Title / Company (optional)</label>
                                <input
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="e.g. Electrical Subcontractor"
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700 mb-1">Email (optional)</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="jane@example.com"
                                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                                />
                            </div>
                        </>
                    )}

                    {error && (
                        <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm">{error}</div>
                    )}

                    <div className="flex justify-end gap-3 pt-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 text-sm">
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-4 py-2 text-white bg-brand-600 rounded-md hover:bg-brand-700 disabled:opacity-50 text-sm font-medium flex items-center gap-2"
                        >
                            {saving && <span className="animate-spin h-4 w-4 border-b-2 border-white rounded-full"></span>}
                            {isEditing ? 'Save Changes' : 'Add'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
