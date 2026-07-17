import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.admin?.view) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const result = await query(
        `SELECT id, name, permissions, created_at as "createdAt" FROM roles WHERE company_id = $1 ORDER BY created_at ASC`,
        [session.companyId]
    );

    return NextResponse.json({ roles: result.rows });
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.admin?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { name, permissions } = await req.json();
        if (!name || !permissions) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const result = await query(
            `INSERT INTO roles (company_id, name, permissions) VALUES ($1, $2, $3)
             RETURNING id, name, permissions, created_at as "createdAt"`,
            [session.companyId, name, JSON.stringify(permissions)]
        );

        return NextResponse.json({ role: result.rows[0] });
    } catch (err) {
        console.error("Error creating role:", err);
        return NextResponse.json({ error: "Failed to create role" }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.admin?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { id, name, permissions } = await req.json();
        if (!id || !name || !permissions) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const result = await query(
            `UPDATE roles SET name = $1, permissions = $2 WHERE id = $3 AND company_id = $4
             RETURNING id, name, permissions, created_at as "createdAt"`,
            [name, JSON.stringify(permissions), id, session.companyId]
        );

        if (result.rowCount === 0) {
            return NextResponse.json({ error: "Role not found" }, { status: 404 });
        }

        return NextResponse.json({ role: result.rows[0] });
    } catch (err) {
        console.error("Error updating role:", err);
        return NextResponse.json({ error: "Failed to update role" }, { status: 500 });
    }
}
