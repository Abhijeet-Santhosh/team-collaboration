import React, { useRef, useState } from 'react';
import { Download, Upload, FileSpreadsheet } from 'lucide-react';

type ImportResult = { created: number; errors: string[] };

export function TaskImportExport({ projectId, onImported }: { projectId: string; onImported: () => void }) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [importing, setImporting] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);
    const [resultError, setResultError] = useState('');

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setImporting(true);
        setResult(null);
        setResultError('');

        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await fetch(`/api/projects/${projectId}/tasks/import`, { method: 'POST', body: formData });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Import failed');

            setResult({ created: data.created, errors: data.errors || [] });
            onImported();
        } catch (err) {
            setResultError(err instanceof Error ? err.message : 'Import failed');
        } finally {
            setImporting(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    return (
        <div className="flex items-center gap-2">
            <a
                href={`/api/projects/${projectId}/tasks/template`}
                className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition-colors"
                title="Download a blank Excel template with the correct columns"
            >
                <FileSpreadsheet size={15} />
                Template
            </a>
            <a
                href={`/api/projects/${projectId}/tasks/export`}
                className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition-colors"
                title="Export all tasks to Excel"
            >
                <Download size={15} />
                Export
            </a>
            <button
                onClick={() => fileInputRef.current?.click()}
                disabled={importing}
                className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                title="Import tasks from an Excel or CSV file"
            >
                <Upload size={15} />
                {importing ? 'Importing…' : 'Import'}
            </button>
            <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="hidden"
                onChange={handleFileChange}
            />

            {(result || resultError) && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
                        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
                            <h2 className="text-xl font-semibold text-slate-800">Import Results</h2>
                            <button
                                onClick={() => { setResult(null); setResultError(''); }}
                                className="text-slate-400 hover:text-slate-600 transition-colors"
                            >
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            {resultError && (
                                <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm">{resultError}</div>
                            )}
                            {result && (
                                <>
                                    <div className="bg-green-50 text-green-700 p-3 rounded-md text-sm font-medium">
                                        {result.created} task{result.created === 1 ? '' : 's'} imported successfully.
                                    </div>
                                    {result.errors.length > 0 && (
                                        <div>
                                            <p className="text-sm font-medium text-slate-700 mb-2">
                                                {result.errors.length} thing{result.errors.length === 1 ? '' : 's'} to double-check:
                                            </p>
                                            <ul className="bg-amber-50 text-amber-800 text-xs rounded-md p-3 space-y-1 max-h-48 overflow-y-auto">
                                                {result.errors.map((e, i) => <li key={i}>• {e}</li>)}
                                            </ul>
                                        </div>
                                    )}
                                </>
                            )}
                            <div className="flex justify-end pt-2">
                                <button
                                    onClick={() => { setResult(null); setResultError(''); }}
                                    className="px-4 py-2 text-white bg-brand-600 rounded-md hover:bg-brand-700 text-sm font-medium"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
