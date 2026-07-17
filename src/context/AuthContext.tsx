"use client";

import React, { createContext, useCallback, useEffect, useState } from "react";
import type { Permissions } from "@/types";

export interface AuthUser {
    uid: string;
    email: string;
}

export interface UserProfile {
    companyId: string;
    roleId: string | null;
    email: string;
    displayName: string;
    permissions: Permissions | null;
}

interface AuthContextType {
    user: AuthUser | null;
    profile: UserProfile | null;
    loading: boolean;
    refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
    user: null,
    profile: null,
    loading: true,
    refresh: async () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        try {
            const res = await fetch("/api/auth/me");
            const data = await res.json();
            if (data.user) {
                setUser({ uid: data.user.uid, email: data.user.email });
                setProfile({
                    companyId: data.user.companyId,
                    roleId: data.user.roleId,
                    email: data.user.email,
                    displayName: data.user.displayName,
                    permissions: data.user.permissions,
                });
            } else {
                setUser(null);
                setProfile(null);
            }
        } catch (err) {
            console.error("Failed to load session", err);
            setUser(null);
            setProfile(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    return (
        <AuthContext.Provider value={{ user, profile, loading, refresh }}>
            {children}
        </AuthContext.Provider>
    );
};
