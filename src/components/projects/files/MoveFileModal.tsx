import React, { useMemo, useState } from 'react';
import { Folder, Home, X } from 'lucide-react';

type ProjectFile = {
    id: string;
    parentId: string | null;
    isFolder: boolean;
    name: string;
};

type FolderNode = { id: string; name: string; children: FolderNode[] };

function buildFolderTree(folders: ProjectFile[]): FolderNode[] {
    const map = new Map<string, FolderNode>();
    const roots: FolderNode[] = [];
    folders.forEach(f => map.set(f.id, { id: f.id, name: f.name, children: [] }));
    folders.forEach(f => {
        const node = map.get(f.id)!;
        if (f.parentId && map.has(f.parentId)) {
            map.get(f.parentId)!.children.push(node);
        } else {
            roots.push(node);
        }
    });
    return roots;
}

type MoveFileModalProps = {
    item: ProjectFile;
    allFolders: ProjectFile[];
    onClose: () => void;
    onMove: (destinationId: string | null) => Promise<void>;
};

export function MoveFileModal({ item, allFolders, onClose, onMove }: MoveFileModalProps) {
    const [moving, setMoving] = useState(false);
    const [error, setError] = useState('');

    // A folder can't be moved into itself or one of its own descendants.
    const disabledIds = useMemo(() => {
        if (!item.isFolder) return new Set<string>();
        const ids = new Set<string>([item.id]);
        let grew = true;
        while (grew) {
            grew = false;
            allFolders.forEach(f => {
                if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
                    ids.add(f.id);
                    grew = true;
                }
            });
        }
        return ids;
    }, [item, allFolders]);

    const tree = useMemo(
        () => buildFolderTree(allFolders.filter(f => !disabledIds.has(f.id))),
        [allFolders, disabledIds]
    );

    const handleSelect = async (destinationId: string | null) => {
        if (destinationId === item.parentId) { onClose(); return; }
        setMoving(true);
        setError('');
        try {
            await onMove(destinationId);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to move');
            setMoving(false);
        }
    };

    const renderNode = (node: FolderNode, depth: number) => (
        <React.Fragment key={node.id}>
            <button
                onClick={() => handleSelect(node.id)}
                disabled={moving}
                style={{ paddingLeft: `${12 + depth * 20}px` }}
                className={`w-full flex items-center gap-2 py-2 pr-3 text-sm text-left hover:bg-slate-50 transition-colors disabled:opacity-50 ${
                    node.id === item.parentId ? 'text-brand-600 font-medium' : 'text-slate-700'
                }`}
            >
                <Folder size={15} className="text-amber-500 flex-shrink-0" />
                <span className="truncate">{node.name}</span>
                {node.id === item.parentId && <span className="text-xs text-slate-400 ml-auto flex-shrink-0">Current</span>}
            </button>
            {node.children.map(c => renderNode(c, depth + 1))}
        </React.Fragment>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-sm max-h-[70vh] flex flex-col">
                <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center flex-shrink-0">
                    <h2 className="text-lg font-semibold text-slate-800 truncate">Move &quot;{item.name}&quot;</h2>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 flex-shrink-0 ml-3">
                        <X size={20} />
                    </button>
                </div>
                <div className="overflow-y-auto flex-1 py-1">
                    <button
                        onClick={() => handleSelect(null)}
                        disabled={moving}
                        className={`w-full flex items-center gap-2 py-2 px-3 text-sm text-left hover:bg-slate-50 transition-colors disabled:opacity-50 ${
                            item.parentId === null ? 'text-brand-600 font-medium' : 'text-slate-700'
                        }`}
                    >
                        <Home size={15} className="text-slate-400 flex-shrink-0" />
                        Project Root
                        {item.parentId === null && <span className="text-xs text-slate-400 ml-auto flex-shrink-0">Current</span>}
                    </button>
                    {tree.length === 0 ? (
                        <div className="px-6 py-6 text-center text-sm text-slate-400">No other folders yet.</div>
                    ) : tree.map(n => renderNode(n, 0))}
                </div>
                {error && (
                    <div className="px-6 py-3 text-sm text-red-600 bg-red-50 border-t border-slate-200 flex-shrink-0">{error}</div>
                )}
            </div>
        </div>
    );
}
