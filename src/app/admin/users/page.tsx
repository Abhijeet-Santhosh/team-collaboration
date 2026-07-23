"use client";

import { useState, useEffect } from "react";
import { Role } from "@/types";
import { usePermissions } from "@/hooks/usePermissions";

type UserRow = {
    id: string;
    email: string;
    displayName: string;
    roleId: string;
    status: "active" | "inactive";
    emailVerified: boolean;
    companyId: string;
};

export default function UsersPage() {
    const { companyId } = usePermissions();
    const [users, setUsers] = useState<UserRow[]>([]);
    const [roles, setRoles] = useState<Role[]>([]);
    const [loading, setLoading] = useState(true);
    const [addingUser, setAddingUser] = useState(false);

    const [email, setEmail] = useState("");
    const [displayName, setDisplayName] = useState("");
    const [roleId, setRoleId] = useState("");
    const [message, setMessage] = useState("");
    const [creating, setCreating] = useState(false);

    async function reloadUsers() {
        if (!companyId) return;
        const res = await fetch("/api/admin/users");
        if (res.ok) {
            const data = await res.json();
            setUsers(data.users);
        }
    }

    useEffect(() => {
        async function loadData() {
            if (!companyId) return;
            try {
                await reloadUsers();
                const rolesRes = await fetch("/api/admin/roles");
                if (rolesRes.ok) {
                    const rolesData = await rolesRes.json();
                    setRoles(rolesData.roles);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        }
        loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [companyId]);

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!companyId) return;
        setCreating(true);
        setMessage("");

        try {
            const res = await fetch("/api/admin/users", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, displayName, roleId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to create user");

            setMessage("User created successfully. They'll receive an email with a verification link and a temporary password.");
            setAddingUser(false);
            setEmail("");
            setDisplayName("");
            setRoleId("");
            reloadUsers();
        } catch (err) {
            console.error(err);
            setMessage(err instanceof Error ? err.message : "Error creating user.");
        } finally {
            setCreating(false);
        }
    };

    const toggleUserStatus = async (user: UserRow) => {
        if (!companyId) return;
        const newStatus = user.status === "active" ? "inactive" : "active";
        await fetch("/api/admin/users", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: user.id, status: newStatus }),
        });
        reloadUsers();
    };

    if (!companyId || loading) return <div className="p-8">Loading users...</div>;

    return (
        <div>
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl font-bold text-gray-900">User Management</h1>
                {!addingUser && (
                    <button onClick={() => setAddingUser(true)} className="bg-brand-600 text-white px-4 py-2 rounded-md hover:bg-brand-700">
                        Add User
                    </button>
                )}
            </div>

            {message && <div className="mb-4 p-4 bg-green-50 text-green-700 rounded-md">{message}</div>}

            {addingUser && (
                <div className="bg-white p-6 rounded-xl border border-gray-200 mb-8 text-gray-900">
                    <h2 className="text-xl font-semibold mb-4 text-gray-900">New User</h2>
                    <form onSubmit={handleCreateUser} className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Name</label>
                                <input
                                    type="text"
                                    required
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand-500 focus:border-brand-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Email</label>
                                <input
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand-500 focus:border-brand-500"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700">Role</label>
                            <select
                                required
                                value={roleId}
                                onChange={(e) => setRoleId(e.target.value)}
                                className="mt-1 block w-full border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-brand-500 focus:border-brand-500"
                            >
                                <option value="" disabled>Select a role</option>
                                {roles.map(r => (
                                    <option key={r.id} value={r.id}>{r.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="flex gap-4 pt-4">
                            <button disabled={creating} type="submit" className="bg-brand-600 text-white px-4 py-2 rounded-md hover:bg-brand-700 disabled:opacity-50">
                                {creating ? "Saving..." : "Save User"}
                            </button>
                            <button disabled={creating} type="button" onClick={() => setAddingUser(false)} className="border border-gray-300 px-4 py-2 rounded-md hover:bg-gray-50 text-gray-700">
                                Cancel
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden text-gray-900">
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Name</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Email</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Role</th>
                            <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {users.map(user => {
                            const roleName = roles.find(r => r.id === user.roleId)?.name || "Unknown";
                            return (
                                <tr key={user.id}>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{user.displayName}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                        {user.email}
                                        {!user.emailVerified && (
                                            <span className="ml-2 text-xs text-amber-600">(unverified)</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{roleName}</td>
                                    <td className="px-6 py-4 whitespace-nowrap text-center text-sm">
                                        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${user.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                            {user.status}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                        <button onClick={() => toggleUserStatus(user)} className="text-brand-600 hover:text-brand-900">
                                            {user.status === "active" ? "Deactivate" : "Activate"}
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                        {users.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-6 py-4 text-center text-sm text-gray-500">No users defined yet.</td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
