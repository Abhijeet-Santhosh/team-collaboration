"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
    { name: "Users", href: "/admin/users" },
    { name: "Roles", href: "/admin/roles" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();

    return (
        <div>
            <div className="flex items-center gap-1 mb-6 border-b border-gray-200">
                {TABS.map((tab) => {
                    const isActive = pathname.startsWith(tab.href);
                    return (
                        <Link
                            key={tab.href}
                            href={tab.href}
                            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                                isActive
                                    ? "border-brand-600 text-brand-600"
                                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                            }`}
                        >
                            {tab.name}
                        </Link>
                    );
                })}
            </div>
            {children}
        </div>
    );
}
