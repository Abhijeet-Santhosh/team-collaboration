import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const token = req.nextUrl.searchParams.get("token");
    const appUrl = process.env.APP_URL || "http://localhost:3000";

    if (!token) {
        return NextResponse.redirect(`${appUrl}/login?verified=0&reason=missing`);
    }

    const result = await query(
        `UPDATE users
         SET email_verified = TRUE, email_verification_token = NULL, email_verification_expires = NULL
         WHERE email_verification_token = $1 AND email_verification_expires > NOW()
         RETURNING id`,
        [token]
    );

    if (result.rowCount === 0) {
        return NextResponse.redirect(`${appUrl}/login?verified=0&reason=invalid`);
    }

    return NextResponse.redirect(`${appUrl}/login?verified=1`);
}
