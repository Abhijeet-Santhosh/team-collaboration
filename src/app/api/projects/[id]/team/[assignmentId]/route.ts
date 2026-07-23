import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string, assignmentId: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.team?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id, assignmentId } = await params;

    try {
        const { name, email, title } = await req.json();

        const existing = await query(
            `SELECT is_external as "isExternal" FROM project_assignments WHERE id = $1 AND project_id = $2 AND company_id = $3`,
            [assignmentId, id, session.companyId]
        );
        if (existing.rows.length === 0) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }
        if (!existing.rows[0].isExternal) {
            return NextResponse.json({ error: "App users are edited from User Management, not here" }, { status: 400 });
        }
        if (!name || typeof name !== "string" || !name.trim()) {
            return NextResponse.json({ error: "Name is required" }, { status: 400 });
        }

        const result = await query(
            `UPDATE project_assignments SET external_name = $1, external_email = $2, external_title = $3
             WHERE id = $4 AND project_id = $5 AND company_id = $6
             RETURNING id, is_external as "isExternal", user_id as "userId",
                       external_name as name, external_email as email, external_title as "title", created_at as "createdAt"`,
            [name.trim(), email || null, title || null, assignmentId, id, session.companyId]
        );

        return NextResponse.json({ member: result.rows[0] });
    } catch (err) {
        console.error("Failed to update team member", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string, assignmentId: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.team?.delete) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id, assignmentId } = await params;

    const result = await query(
        `DELETE FROM project_assignments WHERE id = $1 AND project_id = $2 AND company_id = $3`,
        [assignmentId, id, session.companyId]
    );

    if (result.rowCount === 0) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
}
