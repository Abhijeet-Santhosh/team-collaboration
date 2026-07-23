"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { DataTable, Column } from '@/components/ui/DataTable';
import { usePermissions } from '@/hooks/usePermissions';

type LineItem = { description: string; amount: number | string };

type Invoice = {
    id: string;
    type: "incoming" | "outgoing";
    invoiceNumber: string | null;
    date: string | null;
    vendorOrClientName: string;
    lineItems: LineItem[];
    subtotal: number | string | null;
    vatPercent: number | string | null;
    vatAmount: number | string | null;
    totalAmount: number | string;
    paymentTerms: string | null;
    isPaid: boolean;
    fileUrl: string | null;
    extractedByAi: boolean;
};

const BLANK_FORM = {
    vendorOrClientName: "",
    invoiceNumber: "",
    date: "",
    lineItems: [{ description: "", amount: "" }] as LineItem[],
    subtotal: "",
    vatPercent: "",
    vatAmount: "",
    totalAmount: "",
    paymentTerms: "",
};

export default function ProjectInvoicesPage({ params }: { params: Promise<{ id: string }> }) {
    const { can } = usePermissions();
    const { id } = React.use(params);

    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [showModal, setShowModal] = useState(false);
    const [step, setStep] = useState<'upload' | 'review'>('upload');
    const [file, setFile] = useState<File | null>(null);
    const [invoiceType, setInvoiceType] = useState<"incoming" | "outgoing">("incoming");
    const [parsing, setParsing] = useState(false);
    const [parseError, setParseError] = useState('');
    const [extractedByAi, setExtractedByAi] = useState(false);
    const [form, setForm] = useState(BLANK_FORM);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');

    const fetchInvoices = useCallback(async () => {
        try {
            const res = await fetch(`/api/projects/${id}/invoices`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to fetch invoices');
            setInvoices(data.invoices || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error');
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        fetchInvoices();
    }, [fetchInvoices]);

    const resetModal = () => {
        setShowModal(false);
        setStep('upload');
        setFile(null);
        setInvoiceType("incoming");
        setParseError('');
        setExtractedByAi(false);
        setForm(BLANK_FORM);
        setSaveError('');
    };

    const handleParse = async () => {
        if (!file) return;
        setParsing(true);
        setParseError('');
        try {
            const formData = new FormData();
            formData.append('file', file);
            const res = await fetch(`/api/projects/${id}/invoices/parse`, { method: 'POST', body: formData });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to parse invoice');

            const inv = data.invoice;
            setForm({
                vendorOrClientName: inv.vendorOrClientName || "",
                invoiceNumber: inv.invoiceNumber || "",
                date: inv.date || "",
                lineItems: inv.lineItems?.length ? inv.lineItems : [{ description: "", amount: "" }],
                subtotal: inv.subtotal ?? "",
                vatPercent: inv.vatPercent ?? "",
                vatAmount: inv.vatAmount ?? "",
                totalAmount: inv.totalAmount ?? "",
                paymentTerms: inv.paymentTerms || "",
            });
            setExtractedByAi(true);
            setStep('review');
        } catch (err) {
            setParseError(err instanceof Error ? err.message : 'Failed to parse invoice');
        } finally {
            setParsing(false);
        }
    };

    const skipToManual = () => {
        setForm(BLANK_FORM);
        setExtractedByAi(false);
        setStep('review');
    };

    const handleLineItemChange = (idx: number, field: 'description' | 'amount', value: string) => {
        setForm(prev => ({
            ...prev,
            lineItems: prev.lineItems.map((li, i) => i === idx ? { ...li, [field]: value } : li),
        }));
    };

    const addLineItem = () => {
        setForm(prev => ({ ...prev, lineItems: [...prev.lineItems, { description: "", amount: "" }] }));
    };

    const removeLineItem = (idx: number) => {
        setForm(prev => ({ ...prev, lineItems: prev.lineItems.filter((_, i) => i !== idx) }));
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setSaveError('');
        try {
            const formData = new FormData();
            if (file) formData.append('file', file);
            formData.append('type', invoiceType);
            formData.append('vendorOrClientName', form.vendorOrClientName);
            formData.append('invoiceNumber', form.invoiceNumber);
            formData.append('date', form.date);
            formData.append('lineItems', JSON.stringify(
                form.lineItems.filter(li => li.description || li.amount)
                    .map(li => ({ description: li.description, amount: parseFloat(String(li.amount)) || 0 }))
            ));
            formData.append('subtotal', String(form.subtotal ?? ''));
            formData.append('vatPercent', String(form.vatPercent ?? ''));
            formData.append('vatAmount', String(form.vatAmount ?? ''));
            formData.append('totalAmount', String(form.totalAmount ?? ''));
            formData.append('paymentTerms', form.paymentTerms);
            formData.append('extractedByAi', String(extractedByAi));

            const res = await fetch(`/api/projects/${id}/invoices`, { method: 'POST', body: formData });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to save invoice');

            resetModal();
            fetchInvoices();
        } catch (err) {
            setSaveError(err instanceof Error ? err.message : 'Failed to save invoice');
        } finally {
            setSaving(false);
        }
    };

    const formatCurrency = (val: number | string | null) => {
        if (val == null || val === '') return "-";
        return Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const formatDate = (dateStr: string | null) => dateStr ? new Date(dateStr).toLocaleDateString() : "-";

    const columns: Column<Invoice>[] = [
        { key: 'type', header: 'Type', render: (inv) => (
            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${inv.type === 'incoming' ? 'bg-brand-100 text-brand-700' : 'bg-amber-100 text-amber-700'}`}>
                {inv.type === 'incoming' ? 'Incoming' : 'Outgoing'}
            </span>
        ) },
        { key: 'vendorOrClientName', header: 'Vendor / Client', render: (inv) => (
            <span className="font-medium text-slate-900">
                {inv.vendorOrClientName}
                {inv.extractedByAi && <span className="ml-2 text-xs text-brand-600 align-middle" title="Parsed with AI">✦ AI</span>}
            </span>
        ) },
        { key: 'invoiceNumber', header: 'Invoice #', render: (inv) => inv.invoiceNumber || '-' },
        { key: 'date', header: 'Date', render: (inv) => formatDate(inv.date) },
        { key: 'totalAmount', header: 'Total', render: (inv) => formatCurrency(inv.totalAmount) },
        { key: 'isPaid', header: 'Paid', render: (inv) => (
            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${inv.isPaid ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                {inv.isPaid ? 'Paid' : 'Unpaid'}
            </span>
        ) },
        { key: 'fileUrl', header: 'File', render: (inv) => inv.fileUrl ? (
            <a href={inv.fileUrl} target="_blank" rel="noopener noreferrer" className="text-brand-600 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
                View File
            </a>
        ) : '-' },
    ];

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

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <div>
                    <h2 className="text-lg font-semibold text-slate-800">Invoices</h2>
                    <p className="text-slate-500 text-sm mt-1">Upload a PDF, JPG, or PNG and let AI extract the details, or enter them manually.</p>
                </div>
                {can('invoices', 'create') && (
                    <button
                        onClick={() => setShowModal(true)}
                        className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-sm"
                    >
                        + Upload Invoice
                    </button>
                )}
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <DataTable
                    data={invoices}
                    columns={columns}
                    searchKey="vendorOrClientName"
                    searchPlaceholder="Search invoices..."
                />
            </div>

            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
                        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 sticky top-0">
                            <h2 className="text-xl font-semibold text-slate-800">
                                {step === 'upload' ? 'Upload Invoice' : 'Review Extracted Details'}
                            </h2>
                            <button onClick={resetModal} className="text-slate-400 hover:text-slate-600 transition-colors">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        {step === 'upload' ? (
                            <div className="p-6 space-y-6">
                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Invoice Type</label>
                                    <div className="flex gap-4">
                                        <label className="flex items-center gap-2">
                                            <input type="radio" checked={invoiceType === 'incoming'} onChange={() => setInvoiceType('incoming')} />
                                            <span className="text-sm text-slate-700">Incoming (bill you received)</span>
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <input type="radio" checked={invoiceType === 'outgoing'} onChange={() => setInvoiceType('outgoing')} />
                                            <span className="text-sm text-slate-700">Outgoing (invoice you sent)</span>
                                        </label>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Invoice File (PDF, JPG, or PNG)</label>
                                    <input
                                        type="file"
                                        accept="application/pdf,image/jpeg,image/png"
                                        onChange={(e) => setFile(e.target.files?.[0] || null)}
                                        className="block w-full text-sm text-slate-500
                                          file:mr-4 file:py-2 file:px-4
                                          file:rounded-md file:border-0
                                          file:text-sm file:font-semibold
                                          file:bg-brand-50 file:text-brand-700
                                          hover:file:bg-brand-100"
                                    />
                                </div>

                                {parseError && (
                                    <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm">{parseError}</div>
                                )}

                                <div className="flex justify-between items-center pt-2">
                                    <button type="button" onClick={skipToManual} className="text-sm text-slate-500 hover:text-slate-700 underline">
                                        Skip AI, enter manually
                                    </button>
                                    <div className="flex gap-3">
                                        <button type="button" onClick={resetModal} className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50">
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            disabled={!file || parsing}
                                            onClick={handleParse}
                                            className="px-4 py-2 text-white bg-brand-600 rounded-md hover:bg-brand-700 disabled:opacity-50 flex items-center gap-2"
                                        >
                                            {parsing && <span className="animate-spin h-4 w-4 border-b-2 border-white rounded-full"></span>}
                                            {parsing ? 'Parsing with AI...' : 'Parse with AI'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSave} className="p-6 space-y-4">
                                {extractedByAi && (
                                    <div className="bg-brand-50 text-brand-700 p-3 rounded-md text-sm">
                                        ✦ Fields below were extracted by AI — review and correct anything before saving.
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Vendor / Client Name *</label>
                                        <input required value={form.vendorOrClientName} onChange={e => setForm({ ...form, vendorOrClientName: e.target.value })}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Invoice Number</label>
                                        <input value={form.invoiceNumber} onChange={e => setForm({ ...form, invoiceNumber: e.target.value })}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Date</label>
                                        <input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-800" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Payment Terms</label>
                                        <input value={form.paymentTerms} onChange={e => setForm({ ...form, paymentTerms: e.target.value })}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-slate-700 mb-2">Line Items</label>
                                    <div className="space-y-2">
                                        {form.lineItems.map((li, idx) => (
                                            <div key={idx} className="flex gap-2">
                                                <input placeholder="Description" value={li.description}
                                                    onChange={e => handleLineItemChange(idx, 'description', e.target.value)}
                                                    className="flex-1 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                                <input placeholder="Amount" type="number" step="0.01" value={li.amount}
                                                    onChange={e => handleLineItemChange(idx, 'amount', e.target.value)}
                                                    className="w-32 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                                <button type="button" onClick={() => removeLineItem(idx)} className="text-slate-400 hover:text-red-600 px-2">✕</button>
                                            </div>
                                        ))}
                                    </div>
                                    <button type="button" onClick={addLineItem} className="mt-2 text-sm text-brand-600 hover:text-brand-700">+ Add line item</button>
                                </div>

                                <div className="grid grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">Subtotal</label>
                                        <input type="number" step="0.01" value={form.subtotal} onChange={e => setForm({ ...form, subtotal: e.target.value })}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">VAT %</label>
                                        <input type="number" step="0.01" value={form.vatPercent} onChange={e => setForm({ ...form, vatPercent: e.target.value })}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-700 mb-1">VAT Amount</label>
                                        <input type="number" step="0.01" value={form.vatAmount} onChange={e => setForm({ ...form, vatAmount: e.target.value })}
                                            className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500" />
                                    </div>
                                </div>

                                <div className="w-1/3">
                                    <label className="block text-sm font-medium text-slate-700 mb-1">Total Amount *</label>
                                    <input required type="number" step="0.01" value={form.totalAmount} onChange={e => setForm({ ...form, totalAmount: e.target.value })}
                                        className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 font-semibold" />
                                </div>

                                {saveError && (
                                    <div className="bg-red-50 text-red-700 p-3 rounded-md text-sm">{saveError}</div>
                                )}

                                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                                    <button type="button" onClick={() => setStep('upload')} className="px-4 py-2 text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50">
                                        Back
                                    </button>
                                    <button type="submit" disabled={saving} className="px-4 py-2 text-white bg-brand-600 rounded-md hover:bg-brand-700 disabled:opacity-50">
                                        {saving ? 'Saving...' : 'Save Invoice'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
