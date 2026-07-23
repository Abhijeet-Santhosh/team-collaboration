"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, FolderOpen, Settings, Users, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { OrbitMark } from "@/components/brand/OrbitMark";

const navigation = [
    { name: "Dashboard", href: "/", icon: Home },
    { name: "Projects", href: "/projects", icon: FolderOpen },
    { name: "Admin", href: "/admin/users", icon: Users },
    { name: "Settings", href: "/settings", icon: Settings },
];

const COLLAPSE_STORAGE_KEY = "sidebarCollapsed";

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const { refresh } = useAuth();
    // Sidebar only ever mounts client-side (after AppShell's auth-loading gate clears),
    // so reading localStorage here doesn't risk a server/client hydration mismatch.
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_STORAGE_KEY) === "true");

    const toggleCollapsed = () => {
        setCollapsed((prev) => {
            const next = !prev;
            localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
            return next;
        });
    };

    const handleLogout = async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        await refresh();
        router.push("/login");
    };

    return (
        <div className={`brand-surface flex flex-col h-full shadow-lg transition-[width] duration-200 ${collapsed ? "w-[72px]" : "w-64"}`}>
            <div className={`h-16 flex items-center border-b border-white/10 ${collapsed ? "justify-center px-2" : "justify-between px-6"}`}>
                {!collapsed && (
                    <div className="flex items-center gap-2.5 min-w-0">
                        <OrbitMark className="h-6 w-9 text-brand-400 shrink-0" />
                        <span className="text-xl font-bold tracking-tight truncate">
                            DM
                            <span className="ml-1.5 font-medium text-sm text-white/50 align-middle">Projects</span>
                        </span>
                    </div>
                )}
                <button
                    onClick={toggleCollapsed}
                    title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    className="flex items-center justify-center w-8 h-8 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                >
                    {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
                </button>
            </div>

            <nav className="flex-1 py-6 overflow-y-auto overflow-x-hidden">
                <ul className={`space-y-2 ${collapsed ? "px-3" : "px-4"}`}>
                    {navigation.map((item) => {
                        const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                        return (
                            <li key={item.name}>
                                <Link
                                    href={item.href}
                                    title={collapsed ? item.name : undefined}
                                    className={`flex items-center gap-3 py-3 rounded-lg transition-all font-medium ${
                                        collapsed ? "justify-center px-0" : "px-4"
                                    } ${
                                        isActive
                                            ? "bg-brand-500/15 text-white shadow-sm ring-1 ring-brand-400/40"
                                            : "text-white/60 hover:bg-white/5 hover:text-white"
                                    }`}
                                >
                                    <item.icon size={20} className={`shrink-0 ${isActive ? "text-brand-400" : "text-white/40"}`} />
                                    {!collapsed && <span className="truncate">{item.name}</span>}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </nav>

            <div className={`border-t border-white/10 ${collapsed ? "p-3" : "p-4"}`}>
                <button
                    onClick={handleLogout}
                    title={collapsed ? "Sign out" : undefined}
                    className={`flex items-center gap-3 py-3 w-full rounded-lg text-white/60 font-medium hover:bg-white/5 hover:text-white transition-all ${
                        collapsed ? "justify-center px-0" : "text-left px-4"
                    }`}
                >
                    <LogOut size={20} className="text-white/40 shrink-0" />
                    {!collapsed && "Sign out"}
                </button>
            </div>
        </div>
    );
}
