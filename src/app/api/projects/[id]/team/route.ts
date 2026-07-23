import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.team?.view) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    const result = await query(
        `SELECT
            pa.id,
            pa.is_external as "isExternal",
            pa.user_id as "userId",
            COALESCE(u.display_name, pa.external_name) as name,
            COALESCE(u.email, pa.external_email) as email,
            pa.external_title as "title",
            pa.created_at as "createdAt"
         FROM project_assignments pa
         LEFT JOIN users u ON u.id = pa.user_id
         WHERE pa.project_id = $1 AND pa.company_id = $2
         ORDER BY pa.is_external ASC, name ASC`,
        [id, session.companyId]
    );

    return NextResponse.json({ team: result.rows });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.team?.create) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id: projectId } = await params;
    const { companyId } = session;

    try {
        const body = await req.json();
        const { userId, externalName, externalEmail, externalTitle } = body;

        if (userId) {
            const userCheck = await query(`SELECT id FROM users WHERE id = $1 AND company_id = $2`, [userId, companyId]);
            if (userCheck.rows.length === 0) {
                return NextResponse.json({ error: "User not found" }, { status: 404 });
            }

            const existing = await query(
                `SELECT id FROM project_assignments WHERE project_id = $1 AND user_id = $2`,
                [projectId, userId]
            );
            if (existing.rows.length > 0) {
                return NextResponse.json({ error: "This user is already on the team" }, { status: 409 });
            }

            const result = await query(
                `INSERT INTO project_assignments (id, company_id, project_id, user_id, is_external)
                 VALUES (gen_random_uuid(), $1, $2, $3, FALSE)
                 RETURNING id, is_external as "isExternal", user_id as "userId", created_at as "createdAt"`,
                [companyId, projectId, userId]
            );

            const row = result.rows[0];
            const userRow = await query(`SELECT display_name as name, email FROM users WHERE id = $1`, [userId]);
            return NextResponse.json({
                member: { ...row, name: userRow.rows[0].name, email: userRow.rows[0].email, title: null },
            });
        }

        if (externalName && typeof externalName === "string" && externalName.trim()) {
            const result = await query(
                `INSERT INTO project_assignments (id, company_id, project_id, is_external, external_name, external_email, external_title)
                 VALUES (gen_random_uuid(), $1, $2, TRUE, $3, $4, $5)
                 RETURNING id, is_external as "isExternal", user_id as "userId",
                           external_name as name, external_email as email, external_title as "title", created_at as "createdAt"`,
                [companyId, projectId, externalName.trim(), externalEmail || null, externalTitle || null]
            );
            return NextResponse.json({ member: result.rows[0] });
        }

        return NextResponse.json({ error: "Provide either userId or externalName" }, { status: 400 });
    } catch (err) {
        console.error("Failed to add team member", err);
        return NextResponse.json({ error: "Failed to add team member" }, { status: 500 });
    }
}
