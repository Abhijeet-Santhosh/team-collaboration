import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";
import { hashPassword } from "@/lib/passwords";
import { sendMail, verificationEmailHtml } from "@/lib/mailer";

export const dynamic = 'force-dynamic';

const EMAIL_VERIFICATION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

export async function GET(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.admin?.view) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await query(
        `SELECT id, email, display_name as "displayName", role_id as "roleId", status,
                email_verified as "emailVerified", company_id as "companyId", created_at as "createdAt"
         FROM users WHERE company_id = $1 ORDER BY created_at ASC`,
        [session.companyId]
    );

    return NextResponse.json({ users: result.rows });
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.admin?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { email, displayName, roleId } = await req.json();
        if (!email || !displayName || !roleId) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const existing = await query("SELECT id FROM users WHERE email = $1", [email.toLowerCase()]);
        if (existing.rows.length > 0) {
            return NextResponse.json({ error: "A user with this email already exists" }, { status: 409 });
        }

        const roleCheck = await query("SELECT id FROM roles WHERE id = $1 AND company_id = $2", [roleId, session.companyId]);
        if (roleCheck.rows.length === 0) {
            return NextResponse.json({ error: "Invalid role" }, { status: 400 });
        }

        const tempPassword = randomBytes(9).toString("base64url");
        const passwordHash = await hashPassword(tempPassword);
        const verificationToken = randomBytes(32).toString("hex");
        const verificationExpires = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);

        const result = await query(
            `INSERT INTO users (
                company_id, role_id, email, password_hash, display_name,
                status, email_verified, email_verification_token, email_verification_expires
            ) VALUES ($1, $2, $3, $4, $5, 'active', FALSE, $6, $7)
            RETURNING id`,
            [session.companyId, roleId, email.toLowerCase(), passwordHash, displayName, verificationToken, verificationExpires]
        );

        const appUrl = process.env.APP_URL || "http://localhost:3000";
        const verifyLink = `${appUrl}/api/auth/verify-email?token=${verificationToken}`;
        await sendMail(
            email,
            "You've been invited to ODM Projects",
            `${verificationEmailHtml(verifyLink)}<p>Your temporary password is: <b>${tempPassword}</b></p>`
        );

        return NextResponse.json({ success: true, id: result.rows[0].id });
    } catch (err) {
        console.error("Error creating user:", err);
        return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.admin?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { id, status } = await req.json();
        if (!id || (status !== "active" && status !== "inactive")) {
            return NextResponse.json({ error: "Invalid request" }, { status: 400 });
        }

        const result = await query(
            "UPDATE users SET status = $1 WHERE id = $2 AND company_id = $3 RETURNING id",
            [status, id, session.companyId]
        );

        if (result.rowCount === 0) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error("Error updating user:", err);
        return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
    }
}
