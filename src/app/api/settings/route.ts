import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.settings?.view) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await query(
        `SELECT name, logo_url as "logoUrl", default_currency as "defaultCurrency",
                default_cost_per_hour as "defaultCostPerHour"
         FROM companies WHERE id = $1`,
        [session.companyId]
    );

    if (result.rows.length === 0) {
        return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    return NextResponse.json({ company: result.rows[0] });
}

export async function PUT(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.settings?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { name, defaultCurrency, defaultCostPerHour } = await req.json();
        if (!name) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const result = await query(
            `UPDATE companies SET name = $1, default_currency = $2, default_cost_per_hour = $3, updated_at = NOW()
             WHERE id = $4
             RETURNING name, logo_url as "logoUrl", default_currency as "defaultCurrency",
                       default_cost_per_hour as "defaultCostPerHour"`,
            [name, defaultCurrency || "AED", defaultCostPerHour || 0, session.companyId]
        );

        return NextResponse.json({ company: result.rows[0] });
    } catch (err) {
        console.error("Error saving settings:", err);
        return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
    }
}
