import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query, getClient } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId, permissions } = session;
    const { id } = await params;

    try {
        if (!permissions?.projects?.edit) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const body = await req.json();
        const { status } = body;

        if (!["active", "inactive"].includes(status)) {
            return NextResponse.json({ error: "Invalid status" }, { status: 400 });
        }

        const q = `
            UPDATE projects
            SET status = $1, updated_at = NOW()
            WHERE id = $2 AND company_id = $3
            RETURNING id, status
        `;
        const result = await query(q, [status, id, companyId]);

        if (result.rowCount === 0) {
            return NextResponse.json({ error: "Project not found" }, { status: 404 });
        }

        return NextResponse.json({ success: true, project: result.rows[0] });

    } catch (err) {
        console.error("Failed to update project", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId, permissions } = session;
    const { id } = await params;

    if (!permissions?.projects?.delete) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const client = await getClient();
    try {
        await client.query("BEGIN");

        await client.query(`DELETE FROM tasks WHERE project_id = $1 AND company_id = $2`, [id, companyId]);
        await client.query(`DELETE FROM invoices WHERE project_id = $1 AND company_id = $2`, [id, companyId]);
        await client.query(`DELETE FROM manhours WHERE project_id = $1 AND company_id = $2`, [id, companyId]);
        await client.query(`DELETE FROM revisions WHERE project_id = $1 AND company_id = $2`, [id, companyId]);
        await client.query(`DELETE FROM project_assignments WHERE project_id = $1 AND company_id = $2`, [id, companyId]);

        const result = await client.query(
            `DELETE FROM projects WHERE id = $1 AND company_id = $2 RETURNING id`,
            [id, companyId]
        );

        if (result.rowCount === 0) {
            await client.query("ROLLBACK");
            return NextResponse.json({ error: "Project not found" }, { status: 404 });
        }

        await client.query("COMMIT");
        return NextResponse.json({ success: true });

    } catch (err) {
        await client.query("ROLLBACK");
        console.error("Failed to delete project", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    } finally {
        client.release();
    }
}
