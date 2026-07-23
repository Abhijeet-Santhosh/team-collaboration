import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const { companyName, displayName, email, password } = await req.json();

        if (!companyName || !displayName || !email || !password) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }
        if (password.length < 8) {
            return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
        }

        const appUrl = process.env.APP_URL || "http://localhost:3000";
        const supabase = await createClient();
        const { error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { company_name: companyName, display_name: displayName },
                emailRedirectTo: `${appUrl}/login?verified=1`,
            },
        });

        if (error) {
            return NextResponse.json({ error: error.message }, { status: error.status ?? 400 });
        }

        return NextResponse.json({
            success: true,
            message: "Account created. Check your email for a verification link before signing in.",
        });
    } catch (err) {
        console.error("Signup failed", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
