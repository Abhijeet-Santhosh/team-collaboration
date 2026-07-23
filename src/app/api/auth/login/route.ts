import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const { email, password } = await req.json();
        if (!email || !password) {
            return NextResponse.json({ error: "Missing email or password" }, { status: 400 });
        }

        const supabase = await createClient();
        const { error } = await supabase.auth.signInWithPassword({ email, password });

        if (error) {
            return NextResponse.json({ error: error.message }, { status: error.status ?? 401 });
        }

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error("Login failed", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
