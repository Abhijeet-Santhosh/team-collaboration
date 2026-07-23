import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.team?.create) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id: projectId } = await params;

    const result = await query(
        `SELECT u.id, u.display_name as "displayName", u.email
         FROM users u
         WHERE u.company_id = $1
           AND u.status = 'active'
           AND NOT EXISTS (
               SELECT 1 FROM project_assignments pa WHERE pa.project_id = $2 AND pa.user_id = u.id
           )
         ORDER BY u.display_name ASC`,
        [session.companyId, projectId]
    );

    return NextResponse.json({ users: result.rows });
}
