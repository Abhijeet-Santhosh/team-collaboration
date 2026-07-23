import { NextRequest } from "next/server";
import { query } from "./postgres";
import { createClient } from "./supabase/server";
import type { Permissions } from "@/types";

export type SessionUser = {
    uid: string;
    companyId: string;
    roleId: string | null;
    email: string;
    displayName: string;
    permissions: Permissions | null;
};

export async function getCurrentUser(_req: NextRequest): Promise<SessionUser | null> {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const authUserId = data?.claims?.sub;
    if (!authUserId) return null;

    const result = await query(
        `SELECT u.id, u.company_id as "companyId", u.role_id as "roleId", u.email,
                u.display_name as "displayName", u.status, r.permissions
         FROM users u
         LEFT JOIN roles r ON r.id = u.role_id
         WHERE u.auth_user_id = $1`,
        [authUserId]
    );
    const row = result.rows[0];
    if (!row || row.status !== "active") return null;

    return {
        uid: row.id,
        companyId: row.companyId,
        roleId: row.roleId,
        email: row.email,
        displayName: row.displayName,
        permissions: row.permissions ?? null,
    };
}
