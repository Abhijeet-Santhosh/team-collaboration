"use client";

import { useAuth } from "@/hooks/useAuth";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import Sidebar from "./Sidebar";
import ChatWidget from "@/components/chat/ChatWidget";

export default function AppShell({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuth();
    const pathname = usePathname();
    const router = useRouter();

    const isPublicPage = pathname === "/login" || pathname === "/signup" || pathname === "/forgot-password" || pathname === "/reset-password";

    useEffect(() => {
        if (!loading && !user && !isPublicPage) {
            router.push("/login");
        }
    }, [user, loading, isPublicPage, router]);

    if (loading) {
        return <div className="brand-surface min-h-screen flex items-center justify-center text-white/60">Loading...</div>;
    }

    if (isPublicPage) {
        return <>{children}</>;
    }

    if (!user) {
        return null; // will redirect to /login
    }

    return (
        <div className="flex h-screen bg-gray-50">
            <Sidebar />
            <div className="flex-1 overflow-auto">
                <main className="p-8">
                    {children}
                </main>
            </div>
            <ChatWidget />
        </div>
    );
}
