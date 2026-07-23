"use client";

import { useState, useEffect } from "react";
import { Role, Permissions, SectionPermissions } from "@/types";
import { usePermissions } from "@/hooks/usePermissions";

const SECTIONS = [
    "dashboard", "projects", "tasks", "invoices", "manhours",
    "revisions", "files", "team", "settings", "admin"
] as const;

const BLANK_PERMISSIONS: Permissions = SECTIONS.reduce((acc, section) => {
    acc[section as keyof Permissions] = { view: false, create: false, edit: false, delete: false };
    return acc;
}, {} as Permissions);

export default function RolesPage() {
    const { companyId } = usePermissions();
    const [roles, setRoles] = useState<Role[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingRole, setEditingRole] = useState<Role | null>(null);
    const [message, setMessage] = useState("");

    async function refreshRoles() {
        if (!companyId) return;
        const res = await fetch("/api/admin/roles");
        if (res.ok) {
            const data = await res.json();
            setRoles(data.roles);
        }
    }

    useEffect(() => {
        async function fetchRoles() {
            if (!companyId) return;
            try {
                await refreshRoles();
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        }
        if (companyId) fetchRoles();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [companyId]);

    const handleEditRole = (role: Role) => {
        setEditingRole(JSON.parse(JSON.stringify(role))); // deep copy
        setMessage("");
    };

    const handleCreateRole = () => {
        setEditingRole({
            id: "",
            name: "",
            permissions: JSON.parse(JSON.stringify(BLANK_PERMISSIONS))
        });
        setMessage("");
    };

    const handleSaveRole = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingRole || !companyId) return;

        try {
            const res = await fetch("/api/admin/roles", {
                method: editingRole.id ? "PUT" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: editingRole.id || undefined,
                    name: editingRole.name,
                    permissions: editingRole.permissions,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error saving role");

            setMessage(editingRole.id ? "Role updated successfully" : "Role created successfully");
            setEditingRole(null);
            refreshRoles();
        } catch (err) {
            console.error(err);
            setMessage(err instanceof Error ? err.message : "Error saving role");
        }
    };

    const handleCheckbox = (section: keyof Permissions, action: keyof SectionPermissions, checked: boolean) => {
        if (!editingRole) return;
        setEditingRole(prev => {
            if (!prev) return prev;
            return {
                ...prev,
                permissions: {
                    ...prev.permissions,
                    [section]: {
                        ...prev.permissions[section],
                        [action]: checked
                    }
                }
            };
        });
    };

    if (!companyId || loading) return <div className="p-8">Loading roles...</div>;

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl font-bold text-gray-900">Role Builder</h1>
                {!editingRole && (
                    <button onClick={handleCreateRole} className="bg-brand-600 text-white px-4 py-2 rounded-md hover:bg-brand-700">
                        Create Role
                    </button>
                )}
            </div>

            {message && <div className="mb-4 p-4 bg-green-50 text-green-700 rounded-md">{message}</div>}

            {editingRole ? (
                <div className="bg-white p-6 rounded-xl border border-gray-200">
                    <h2 className="text-xl font-semibold mb-4 text-gray-900">{editingRole.id ? "Edit Role" : "New Role"}</h2>
                    <form onSubmit={handleSaveRole}>
                        <div className="mb-6">
                            <label className="block text-sm font-medium text-gray-700">Role Name</label>
                            <input
                                type="text"
                                required
                                value={editingRole.name}
                                onChange={e => setEditingRole({ ...editingRole, name: e.target.value })}
                                className="mt-1 block w-full sm:w-1/3 border border-gray-300 rounded-md p-2 text-gray-900 focus:outline-none focus:ring-brand-500 focus:border-brand-500"
                            />
                        </div>

                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Section</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">View</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Create</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Edit</th>
                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Delete</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {SECTIONS.map(section => (
                                        <tr key={section}>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 capitalize">{section}</td>
                                            {(["view", "create", "edit", "delete"] as const).map(action => {
                                                const disabled = (section === "dashboard" && action !== "view") ||
                                                    (section === "settings" && (action === "create" || action === "delete")) ||
                                                    (section === "admin" && (action === "create" || action === "delete"));

                                                return (
                                                    <td key={action} className="px-6 py-4 whitespace-nowrap text-center">
                                                        <input
                                                            type="checkbox"
                                                            disabled={disabled}
                                                            checked={!!editingRole.permissions[section]?.[action]}
                                                            onChange={e => handleCheckbox(section, action, e.target.checked)}
                                                            className="h-4 w-4 text-brand-600 focus:ring-brand-500 border-gray-300 rounded disabled:opacity-30"
                                                        />
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="mt-6 flex gap-4">
                            <button type="submit" className="bg-brand-600 text-white px-6 py-2 rounded-md hover:bg-brand-700">Save Role</button>
                            <button type="button" onClick={() => setEditingRole(null)} className="border border-gray-300 text-gray-700 px-6 py-2 rounded-md hover:bg-gray-50">Cancel</button>
                        </div>
                    </form>
                </div>
            ) : (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden text-gray-900">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role Name</th>
                                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {roles.map(role => (
                                <tr key={role.id}>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{role.name}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                        <button onClick={() => handleEditRole(role)} className="text-brand-600 hover:text-brand-900">Edit</button>
                                    </td>
                                </tr>
                            ))}
                            {roles.length === 0 && (
                                <tr>
                                    <td colSpan={2} className="px-6 py-4 text-center text-sm text-gray-500">No roles defined yet.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
