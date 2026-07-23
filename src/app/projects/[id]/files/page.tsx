"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { Folder, FileText, Upload, FolderPlus, Trash2, Pencil, ChevronRight, Home, FolderInput } from 'lucide-react';
import { MoveFileModal } from '@/components/projects/files/MoveFileModal';

type ProjectFile = {
    id: string;
    parentId: string | null;
    isFolder: boolean;
    name: string;
    fileUrl: string | null;
    fileType: string | null;
    fileSize: number | null;
    createdAt: string;
    uploadedByName: string | null;
};

function formatSize(bytes: number | null) {
    if (bytes == null) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ProjectFilesPage({ params }: { params: Promise<{ id: string }> }) {
    const { user } = useAuth();
    const { can } = usePermissions();
    const { id } = React.use(params);

    const [files, setFiles] = useState<ProjectFile[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [breadcrumbs, setBreadcrumbs] = useState<{ id: string; name: string }[]>([]);
    const currentFolderId = breadcrumbs.length ? breadcrumbs[breadcrumbs.length - 1].id : null;

    const [creatingFolder, setCreatingFolder] = useState(false);
    const [newFolderName, setNewFolderName] = useState('');
    const [uploading, setUploading] = useState(false);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [renameValue, setRenameValue] = useState('');
    const [actionError, setActionError] = useState('');
    const [movingItem, setMovingItem] = useState<ProjectFile | null>(null);
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dragOverId, setDragOverId] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const fetchFiles = useCallback(async () => {
        if (!user) return;
        try {
            const res = await fetch(`/api/projects/${id}/files`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to fetch files');
            setFiles(data.files || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoading(false);
        }
    }, [id, user]);

    useEffect(() => { fetchFiles(); }, [fetchFiles]);

    const visibleItems = files.filter(f => f.parentId === currentFolderId);

    const openFolder = (folder: ProjectFile) => {
        setBreadcrumbs(prev => [...prev, { id: folder.id, name: folder.name }]);
    };

    const goToBreadcrumb = (index: number) => {
        // index -1 means root
        setBreadcrumbs(prev => prev.slice(0, index + 1));
    };

    const handleCreateFolder = async () => {
        const name = newFolderName.trim();
        if (!name) { setCreatingFolder(false); return; }
        setActionError('');
        try {
            const res = await fetch(`/api/projects/${id}/files/folders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, parentId: currentFolderId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to create folder');
            setFiles(prev => [...prev, data.file]);
            setNewFolderName('');
            setCreatingFolder(false);
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to create folder');
        }
    };

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploading(true);
        setActionError('');
        try {
            const formData = new FormData();
            formData.append('file', file);
            if (currentFolderId) formData.append('parentId', currentFolderId);
            const res = await fetch(`/api/projects/${id}/files`, { method: 'POST', body: formData });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to upload file');
            setFiles(prev => [...prev, data.file]);
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to upload file');
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const startRename = (item: ProjectFile) => {
        setRenamingId(item.id);
        setRenameValue(item.name);
    };

    const submitRename = async (itemId: string) => {
        const name = renameValue.trim();
        setRenamingId(null);
        if (!name) return;
        const prevFiles = files;
        setFiles(prev => prev.map(f => f.id === itemId ? { ...f, name } : f));
        try {
            const res = await fetch(`/api/projects/${id}/files/${itemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name }),
            });
            if (!res.ok) throw new Error('Failed to rename');
        } catch (err) {
            setFiles(prevFiles);
            setActionError(err instanceof Error ? err.message : 'Failed to rename');
        }
    };

    // Throws on failure so MoveFileModal can show the error inline.
    const moveItem = async (itemId: string, destinationId: string | null) => {
        const prevFiles = files;
        setFiles(prev => prev.map(f => f.id === itemId ? { ...f, parentId: destinationId } : f));
        try {
            const res = await fetch(`/api/projects/${id}/files/${itemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ parentId: destinationId }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Failed to move');
            }
        } catch (err) {
            setFiles(prevFiles);
            throw err;
        }
    };

    const handleDrop = async (itemId: string, destinationId: string | null) => {
        if (itemId === destinationId) return;
        const item = files.find(f => f.id === itemId);
        if (item && item.parentId === destinationId) return; // already there
        try {
            await moveItem(itemId, destinationId);
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to move');
        }
    };

    const handleDelete = async (item: ProjectFile) => {
        const warning = item.isFolder
            ? `Delete "${item.name}" and everything inside it? This cannot be undone.`
            : `Delete "${item.name}"? This cannot be undone.`;
        if (!confirm(warning)) return;

        try {
            const res = await fetch(`/api/projects/${id}/files/${item.id}`, { method: 'DELETE' });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Failed to delete');
            }
            // Remove the item and (if a folder) any descendants from local state.
            const idsToRemove = new Set([item.id]);
            let grew = true;
            while (grew) {
                grew = false;
                files.forEach(f => {
                    if (f.parentId && idsToRemove.has(f.parentId) && !idsToRemove.has(f.id)) {
                        idsToRemove.add(f.id);
                        grew = true;
                    }
                });
            }
            setFiles(prev => prev.filter(f => !idsToRemove.has(f.id)));
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Failed to delete');
        }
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

    const canCreate = can('files', 'create');
    const canEdit = can('files', 'edit');
    const canDelete = can('files', 'delete');

    return (
        <div className="max-w-5xl">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-1.5 text-sm text-slate-500 min-w-0">
                    <button
                        onClick={() => goToBreadcrumb(-1)}
                        onDragOver={(e) => { if (draggingId) { e.preventDefault(); setDragOverId('root'); } }}
                        onDragLeave={() => setDragOverId(prev => prev === 'root' ? null : prev)}
                        onDrop={(e) => { e.preventDefault(); setDragOverId(null); if (draggingId) handleDrop(draggingId, null); }}
                        className={`flex items-center gap-1 hover:text-slate-800 transition-colors rounded px-1 -mx-1 ${
                            breadcrumbs.length === 0 ? 'font-semibold text-slate-800' : ''
                        } ${dragOverId === 'root' ? 'bg-brand-50 ring-1 ring-brand-300' : ''}`}
                    >
                        <Home size={14} /> Files
                    </button>
                    {breadcrumbs.map((b, i) => (
                        <React.Fragment key={b.id}>
                            <ChevronRight size={14} className="text-slate-300 flex-shrink-0" />
                            <button
                                onClick={() => goToBreadcrumb(i)}
                                onDragOver={(e) => { if (draggingId) { e.preventDefault(); setDragOverId(b.id); } }}
                                onDragLeave={() => setDragOverId(prev => prev === b.id ? null : prev)}
                                onDrop={(e) => { e.preventDefault(); setDragOverId(null); if (draggingId) handleDrop(draggingId, b.id); }}
                                className={`truncate hover:text-slate-800 transition-colors rounded px-1 -mx-1 ${
                                    i === breadcrumbs.length - 1 ? 'font-semibold text-slate-800' : ''
                                } ${dragOverId === b.id ? 'bg-brand-50 ring-1 ring-brand-300' : ''}`}
                            >
                                {b.name}
                            </button>
                        </React.Fragment>
                    ))}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                    {canCreate && (
                        <button
                            onClick={() => setCreatingFolder(true)}
                            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition-colors"
                        >
                            <FolderPlus size={15} /> New Folder
                        </button>
                    )}
                    {canCreate && (
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            disabled={uploading}
                            className="flex items-center gap-1.5 text-sm font-medium text-white bg-brand-600 hover:bg-brand-700 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                            <Upload size={15} /> {uploading ? 'Uploading…' : 'Upload PDF'}
                        </button>
                    )}
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        onChange={handleUpload}
                    />
                </div>
            </div>

            {actionError && (
                <div className="text-red-600 bg-red-50 p-3 rounded-lg text-sm mb-4">{actionError}</div>
            )}

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="flex border-b border-slate-200 bg-slate-50 font-medium text-xs text-slate-600 uppercase tracking-wider">
                    <div className="flex-1 px-4 py-3">Name</div>
                    <div className="w-32 px-4 py-3">Size</div>
                    <div className="w-40 px-4 py-3">Uploaded By</div>
                    <div className="w-28 px-4 py-3">Date</div>
                    <div className="w-28 px-4 py-3"></div>
                </div>

                {creatingFolder && (
                    <div className="flex items-center border-b border-slate-100 px-4 py-2.5 bg-brand-50/50">
                        <Folder size={18} className="text-amber-500 mr-2.5 flex-shrink-0" />
                        <input
                            autoFocus
                            value={newFolderName}
                            onChange={(e) => setNewFolderName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCreateFolder();
                                if (e.key === 'Escape') { setCreatingFolder(false); setNewFolderName(''); }
                            }}
                            onBlur={handleCreateFolder}
                            placeholder="Folder name"
                            className="text-sm font-medium text-slate-800 bg-white border border-brand-300 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        />
                    </div>
                )}

                {visibleItems.length === 0 && !creatingFolder ? (
                    <div className="p-10 text-center text-slate-400 text-sm">
                        This folder is empty. {canCreate ? 'Upload a PDF or create a folder to get started.' : ''}
                    </div>
                ) : (
                    visibleItems.map(item => (
                        <div
                            key={item.id}
                            draggable={canEdit && renamingId !== item.id}
                            onDragStart={() => setDraggingId(item.id)}
                            onDragEnd={() => { setDraggingId(null); setDragOverId(null); }}
                            onDragOver={(e) => {
                                if (item.isFolder && draggingId && draggingId !== item.id) {
                                    e.preventDefault();
                                    setDragOverId(item.id);
                                }
                            }}
                            onDragLeave={() => setDragOverId(prev => prev === item.id ? null : prev)}
                            onDrop={(e) => {
                                if (!item.isFolder) return;
                                e.preventDefault();
                                setDragOverId(null);
                                if (draggingId && draggingId !== item.id) handleDrop(draggingId, item.id);
                            }}
                            className={`flex items-center border-b border-slate-100 last:border-b-0 px-4 py-2.5 hover:bg-slate-50 transition-colors group ${
                                draggingId === item.id ? 'opacity-40' : ''
                            } ${dragOverId === item.id ? 'bg-brand-50 ring-1 ring-inset ring-brand-300' : ''}`}
                        >
                            <div className="flex-1 flex items-center min-w-0">
                                {item.isFolder
                                    ? <Folder size={18} className="text-amber-500 mr-2.5 flex-shrink-0" />
                                    : <FileText size={18} className="text-red-400 mr-2.5 flex-shrink-0" />
                                }
                                {renamingId === item.id ? (
                                    <input
                                        autoFocus
                                        value={renameValue}
                                        onChange={(e) => setRenameValue(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') submitRename(item.id);
                                            if (e.key === 'Escape') setRenamingId(null);
                                        }}
                                        onBlur={() => submitRename(item.id)}
                                        className="text-sm font-medium text-slate-800 bg-white border border-brand-300 rounded px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-brand-500 min-w-0"
                                    />
                                ) : item.isFolder ? (
                                    <button onClick={() => openFolder(item)} className="text-sm font-medium text-slate-800 hover:text-brand-700 truncate text-left">
                                        {item.name}
                                    </button>
                                ) : (
                                    <a href={item.fileUrl || '#'} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-slate-800 hover:text-brand-700 truncate">
                                        {item.name}
                                    </a>
                                )}
                            </div>
                            <div className="w-32 px-4 text-xs text-slate-500">{formatSize(item.fileSize)}</div>
                            <div className="w-40 px-4 text-xs text-slate-500 truncate">{item.uploadedByName || '—'}</div>
                            <div className="w-28 px-4 text-xs text-slate-500">{new Date(item.createdAt).toLocaleDateString()}</div>
                            <div className="w-28 px-4 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                {canEdit && (
                                    <button onClick={() => startRename(item)} title="Rename" className="text-slate-400 hover:text-slate-700">
                                        <Pencil size={14} />
                                    </button>
                                )}
                                {canEdit && (
                                    <button onClick={() => setMovingItem(item)} title="Move to folder" className="text-slate-400 hover:text-slate-700">
                                        <FolderInput size={14} />
                                    </button>
                                )}
                                {canDelete && (
                                    <button onClick={() => handleDelete(item)} title="Delete" className="text-slate-400 hover:text-red-600">
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>

            {movingItem && (
                <MoveFileModal
                    item={movingItem}
                    allFolders={files.filter(f => f.isFolder)}
                    onClose={() => setMovingItem(null)}
                    onMove={(destinationId) => moveItem(movingItem.id, destinationId)}
                />
            )}
        </div>
    );
}
