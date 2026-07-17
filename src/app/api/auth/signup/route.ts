import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { query } from "@/lib/postgres";
import { hashPassword } from "@/lib/passwords";
import { sendMail, verificationEmailHtml } from "@/lib/mailer";
import { fullPermissions } from "@/lib/permissions";

export const dynamic = 'force-dynamic';

const EMAIL_VERIFICATION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

export async function POST(req: NextRequest) {
    try {
        const { companyName, displayName, email, password } = await req.json();

        if (!companyName || !displayName || !email || !password) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }
        if (password.length < 8) {
            return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
        }

        const existing = await query("SELECT id FROM users WHERE email = $1", [email.toLowerCase()]);
        if (existing.rows.length > 0) {
            return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
        }

        const companyResult = await query(
            "INSERT INTO companies (name) VALUES ($1) RETURNING id",
            [companyName]
        );
        const companyId = companyResult.rows[0].id;

        const roleResult = await query(
            "INSERT INTO roles (company_id, name, permissions) VALUES ($1, $2, $3) RETURNING id",
            [companyId, "Admin", JSON.stringify(fullPermissions())]
        );
        const roleId = roleResult.rows[0].id;

        const passwordHash = await hashPassword(password);
        const verificationToken = randomBytes(32).toString("hex");
        const verificationExpires = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);

        await query(
            `INSERT INTO users (
                company_id, role_id, email, password_hash, display_name,
                status, email_verified, email_verification_token, email_verification_expires
            ) VALUES ($1, $2, $3, $4, $5, 'active', FALSE, $6, $7)`,
            [companyId, roleId, email.toLowerCase(), passwordHash, displayName, verificationToken, verificationExpires]
        );

        const appUrl = process.env.APP_URL || "http://localhost:3000";
        const verifyLink = `${appUrl}/api/auth/verify-email?token=${verificationToken}`;
        await sendMail(email, "Verify your ODM Projects account", verificationEmailHtml(verifyLink));

        return NextResponse.json({
            success: true,
            message: "Account created. Check your email for a verification link before signing in.",
        });
    } catch (err) {
        console.error("Signup failed", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
