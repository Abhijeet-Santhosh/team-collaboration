import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { verifyPassword } from "@/lib/passwords";
import { createSession, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from "@/lib/session";

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const { email, password } = await req.json();
        if (!email || !password) {
            return NextResponse.json({ error: "Missing email or password" }, { status: 400 });
        }

        const result = await query(
            "SELECT id, password_hash, status, email_verified FROM users WHERE email = $1",
            [email.toLowerCase()]
        );
        const user = result.rows[0];

        if (!user || !(await verifyPassword(password, user.password_hash))) {
            return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
        }
        if (user.status !== "active") {
            return NextResponse.json({ error: "This account has been deactivated" }, { status: 403 });
        }
        if (!user.email_verified) {
            return NextResponse.json({ error: "Please verify your email before signing in" }, { status: 403 });
        }

        const { token, expiresAt } = await createSession(user.id);

        const res = NextResponse.json({ success: true });
        res.cookies.set(SESSION_COOKIE, token, { ...SESSION_COOKIE_OPTIONS, expires: expiresAt });
        return res;
    } catch (err) {
        console.error("Login failed", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
