"use client";

import React, { createContext, useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Role, Permissions, SectionPermissions } from "@/types";

interface PermissionContextType {
    role: Role | null;
    companyId: string | null;
    loading: boolean;
    can: (section: keyof Permissions, action: keyof SectionPermissions) => boolean;
}

export const PermissionContext = createContext<PermissionContextType>({
    role: null,
    companyId: null,
    loading: true,
    can: () => false,
});

export const PermissionProvider = ({ children }: { children: React.ReactNode }) => {
    const { profile, loading } = useAuth();

    const companyId = profile?.companyId || null;

    const role: Role | null = useMemo(() => {
        if (!profile?.roleId || !profile.permissions) return null;
        return { id: profile.roleId, name: "", permissions: profile.permissions };
    }, [profile]);

    const can = (section: keyof Permissions, action: keyof SectionPermissions): boolean => {
        if (!role || !role.permissions) return false;
        return !!role.permissions[section]?.[action];
    };

    return (
        <PermissionContext.Provider value={{ role, companyId, loading, can }}>
            {children}
        </PermissionContext.Provider>
    );
};
