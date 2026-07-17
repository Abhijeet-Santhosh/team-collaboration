import { randomBytes } from "crypto";
import { query } from "./postgres";
import type { Permissions } from "@/types";

export const SESSION_COOKIE = "session_token";
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export type SessionUser = {
    uid: string;
    companyId: string;
    roleId: string | null;
    email: string;
    displayName: string;
    permissions: Permissions | null;
};

export async function createSession(userId: string) {
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await query("INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)", [token, userId, expiresAt]);
    return { token, expiresAt };
}

export async function destroySession(token: string) {
    await query("DELETE FROM sessions WHERE token = $1", [token]);
}

export async function getSessionUser(token: string | undefined): Promise<SessionUser | null> {
    if (!token) return null;

    const result = await query(
        `SELECT u.id, u.company_id as "companyId", u.role_id as "roleId", u.email,
                u.display_name as "displayName", u.status, r.permissions
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN roles r ON r.id = u.role_id
         WHERE s.token = $1 AND s.expires_at > NOW()`,
        [token]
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

export const SESSION_COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
};
