"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, FolderOpen, Settings, Users, LogOut } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { OrbitMark } from "@/components/brand/OrbitMark";

const navigation = [
    { name: "Dashboard", href: "/", icon: Home },
    { name: "Projects", href: "/projects", icon: FolderOpen },
    { name: "Admin", href: "/admin/users", icon: Users },
    { name: "Settings", href: "/settings", icon: Settings },
];

export default function Sidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const { refresh } = useAuth();

    const handleLogout = async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        await refresh();
        router.push("/login");
    };

    return (
        <div className="brand-surface w-64 flex flex-col h-full shadow-lg">
            <div className="h-16 flex items-center gap-2.5 px-6 border-b border-white/10">
                <OrbitMark className="h-6 w-9 text-brand-400 shrink-0" />
                <span className="text-xl font-bold tracking-tight">
                    DM
                    <span className="ml-1.5 font-medium text-sm text-white/50 align-middle">Projects</span>
                </span>
            </div>

            <nav className="flex-1 py-6 overflow-y-auto">
                <ul className="space-y-2 px-4">
                    {navigation.map((item) => {
                        const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                        return (
                            <li key={item.name}>
                                <Link
                                    href={item.href}
                                    className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all font-medium ${isActive
                                            ? "bg-brand-500/15 text-white shadow-sm ring-1 ring-brand-400/40"
                                            : "text-white/60 hover:bg-white/5 hover:text-white"
                                        }`}
                                >
                                    <item.icon size={20} className={isActive ? "text-brand-400" : "text-white/40"} />
                                    {item.name}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </nav>

            <div className="p-4 border-t border-white/10">
                <button
                    onClick={handleLogout}
                    className="flex items-center gap-3 px-4 py-3 w-full text-left rounded-lg text-white/60 font-medium hover:bg-white/5 hover:text-white transition-all"
                >
                    <LogOut size={20} className="text-white/40" />
                    Sign out
                </button>
            </div>
        </div>
    );
}
