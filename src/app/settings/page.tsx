"use client";

import { useState, useEffect } from "react";
import { usePermissions } from "@/hooks/usePermissions";

export default function SettingsPage() {
    const { companyId } = usePermissions();
    const [name, setName] = useState("");
    const [logoUrl, setLogoUrl] = useState<string>("");
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [currency, setCurrency] = useState("AED");
    const [costPerHour, setCostPerHour] = useState(0);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");

    useEffect(() => {
        async function loadSettings() {
            if (!companyId) return;
            try {
                const res = await fetch("/api/settings");
                if (res.ok) {
                    const data = await res.json();
                    setName(data.company.name || "");
                    setCurrency(data.company.defaultCurrency || "AED");
                    setCostPerHour(data.company.defaultCostPerHour || 0);
                    setLogoUrl(data.company.logoUrl || "");
                }
            } catch (err) {
                console.error("Error loading settings:", err);
            } finally {
                setLoading(false);
            }
        }

        if (companyId) {
            loadSettings();
        }
    }, [companyId]);

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setLogoFile(file);
            setLogoUrl(URL.createObjectURL(file));
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!companyId) return;
        setSaving(true);
        setMessage("");

        try {
            if (logoFile) {
                const formData = new FormData();
                formData.append("file", logoFile);
                const uploadRes = await fetch("/api/settings/logo", { method: "POST", body: formData });
                const uploadData = await uploadRes.json();
                if (!uploadRes.ok) throw new Error(uploadData.error || "Failed to upload logo");
                setLogoUrl(uploadData.logoUrl);
            }

            const res = await fetch("/api/settings", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name,
                    defaultCurrency: currency,
                    defaultCostPerHour: costPerHour,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to save settings");

            setMessage("Settings saved successfully.");
        } catch (err) {
            console.error("Error saving settings:", err);
            setMessage(err instanceof Error ? err.message : "Failed to save settings.");
        } finally {
            setSaving(false);
        }
    };

    if (!companyId || loading) return <div className="p-8">Loading settings...</div>;

    return (
        <div className="max-w-3xl mx-auto">
            <h1 className="text-3xl font-bold text-gray-900 mb-8">Company Settings</h1>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <form onSubmit={handleSave} className="p-6 space-y-6">

                    <div>
                        <label className="block text-sm font-medium text-gray-700">Company Name</label>
                        <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand-500 focus:border-brand-500 text-gray-900"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700">Company Logo</label>
                        <div className="mt-2 flex items-center gap-6">
                            {logoUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={logoUrl} alt="Company Logo" className="h-16 w-16 object-contain border border-gray-200 rounded-md" />
                            ) : (
                                <div className="h-16 w-16 bg-gray-100 border border-gray-200 rounded-md flex items-center justify-center text-gray-400 text-xs text-center p-2">
                                    No logo
                                </div>
                            )}
                            <input
                                type="file"
                                accept="image/*"
                                onChange={handleImageChange}
                                className="block w-full text-sm text-gray-500
                  file:mr-4 file:py-2 file:px-4
                  file:rounded-md file:border-0
                  file:text-sm file:font-semibold
                  file:bg-brand-50 file:text-brand-700
                  hover:file:bg-brand-100"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Default Currency</label>
                            <select
                                value={currency}
                                onChange={(e) => setCurrency(e.target.value)}
                                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand-500 focus:border-brand-500 text-gray-900"
                            >
                                <option value="AED">AED</option>
                                <option value="USD">USD</option>
                                <option value="EUR">EUR</option>
                                <option value="GBP">GBP</option>
                                <option value="SAR">SAR</option>
                                <option value="INR">INR</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700">Default Cost-Per-Hour Rate</label>
                            <div className="mt-1 relative rounded-md shadow-sm">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <span className="text-gray-500 sm:text-sm">{currency}</span>
                                </div>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    required
                                    value={costPerHour}
                                    onChange={(e) => setCostPerHour(Number(e.target.value))}
                                    className="pl-12 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand-500 focus:border-brand-500 text-gray-900"
                                />
                            </div>
                        </div>
                    </div>

                    {message && (
                        <div className={`p-4 rounded-md ${message.includes("success") ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                            {message}
                        </div>
                    )}

                    <div className="pt-4 flex justify-end">
                        <button
                            type="submit"
                            disabled={saving}
                            className="bg-brand-600 text-white px-6 py-2 rounded-md hover:bg-brand-700 transition-colors disabled:opacity-50"
                        >
                            {saving ? "Saving..." : "Save Settings"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
