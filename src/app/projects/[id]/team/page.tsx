"use client";

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { UserPlus, Trash2, Pencil, Mail } from 'lucide-react';
import { TeamMemberModal, TeamMember } from '@/components/projects/team/TeamMemberModal';

export default function ProjectTeamPage({ params }: { params: Promise<{ id: string }> }) {
    const { user } = useAuth();
    const { can } = usePermissions();
    const { id } = React.use(params);

    const [team, setTeam] = useState<TeamMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [actionError, setActionError] = useState('');

    const [showAddModal, setShowAddModal] = useState(false);
    const [editingMember, setEditingMember] = useState<TeamMember | null>(null);

    const fetchTeam = useCallback(async () => {
        if (!user) return;
        try {
            const res = await fetch(`/api/projects/${id}/team`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to fetch team');
            setTeam(data.team || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoading(false);
        }
    }, [id, user]);

    useEffect(() => { fetchTeam(); }, [fetchTeam]);

    const handleRemove = async (member: TeamMember) => {
        if (!confirm(`Remove ${member.name} from this project's team?`)) return;
        const prevTeam = team;
        setTeam((prev) => prev.filter((m) => m.id !== member.id));
        try {
            const res = await fetch(`/api/projects/${id}/team/${member.id}`, { method: 'DELETE' });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Failed to remove team member');
            }
        } catch (err) {
            setTeam(prevTeam);
            setActionError(err instanceof Error ? err.message : 'Failed to remove team member');
        }
    };

    const handleSaved = (member: TeamMember) => {
        setTeam((prev) => {
            const exists = prev.some((m) => m.id === member.id);
            return exists ? prev.map((m) => (m.id === member.id ? member : m)) : [...prev, member];
        });
    };

    if (loading) {
        return (
            <div className="flex justify-center mt-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600"></div>
            </div>
        );
    }

    if (error) {
        return <div className="text-red-600 bg-red-50 p-4 rounded-lg">{error}</div>;
    }

    const canCreate = can('team', 'create');
    const canEdit = can('team', 'edit');
    const canDelete = can('team', 'delete');

    return (
        <div className="max-w-4xl">
            <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-slate-500">
                    {team.length} {team.length === 1 ? 'person' : 'people'} on this project
                </p>
                {canCreate && (
                    <button
                        onClick={() => setShowAddModal(true)}
                        className="flex items-center gap-1.5 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 px-3 py-1.5 rounded-lg transition-colors"
                    >
                        <UserPlus size={15} /> Add Team Member
                    </button>
                )}
            </div>

            {actionError && (
                <div className="text-red-600 bg-red-50 p-3 rounded-lg text-sm mb-4">{actionError}</div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                {team.length === 0 ? (
                    <div className="p-10 text-center text-slate-400 text-sm">
                        No one has been added to this project yet.
                    </div>
                ) : (
                    team.map((member) => (
                        <div key={member.id} className="flex items-center border-b border-slate-100 last:border-b-0 px-5 py-3.5 hover:bg-slate-50 transition-colors group">
                            <div className="h-9 w-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center font-semibold text-sm flex-shrink-0">
                                {member.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="ml-3.5 flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-medium text-slate-800 truncate">{member.name}</span>
                                    {member.isExternal && (
                                        <span className="text-[10px] font-medium text-amber-700 bg-amber-100 rounded px-1.5 py-0.5 flex-shrink-0">
                                            External
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                                    {member.title && <span>{member.title}</span>}
                                    {member.email && (
                                        <span className="flex items-center gap-1">
                                            <Mail size={11} /> {member.email}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                {canEdit && member.isExternal && (
                                    <button onClick={() => setEditingMember(member)} title="Edit" className="text-slate-400 hover:text-slate-700">
                                        <Pencil size={14} />
                                    </button>
                                )}
                                {canDelete && (
                                    <button onClick={() => handleRemove(member)} title="Remove" className="text-slate-400 hover:text-red-600">
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {showAddModal && (
                <TeamMemberModal
                    projectId={id}
                    onClose={() => setShowAddModal(false)}
                    onSaved={handleSaved}
                />
            )}
            {editingMember && (
                <TeamMemberModal
                    projectId={id}
                    editingMember={editingMember}
                    onClose={() => setEditingMember(null)}
                    onSaved={handleSaved}
                />
            )}
        </div>
    );
}
