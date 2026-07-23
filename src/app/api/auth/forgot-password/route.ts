import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const { email } = await req.json();
        if (!email) {
            return NextResponse.json({ error: "Missing email" }, { status: 400 });
        }

        const appUrl = process.env.APP_URL || "http://localhost:3000";
        const supabase = await createClient();
        await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${appUrl}/reset-password`,
        });

        // Always return success, whether or not the email exists, so we don't
        // reveal which addresses have accounts.
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error("Forgot password failed", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
