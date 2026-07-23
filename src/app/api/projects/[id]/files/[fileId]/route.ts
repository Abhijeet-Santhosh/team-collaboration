import { NextRequest, NextResponse } from "next/server";
import { unlink } from "fs/promises";
import path from "path";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string, fileId: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.files?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id, fileId } = await params;
    const { companyId } = session;

    try {
        const body = await req.json();
        const hasName = "name" in body;
        const hasParentId = "parentId" in body;

        if (!hasName && !hasParentId) {
            return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
        }

        const setClauses: string[] = [];
        const values: unknown[] = [];
        let i = 1;

        if (hasName) {
            const name = body.name;
            if (!name || typeof name !== "string" || !name.trim()) {
                return NextResponse.json({ error: "Name is required" }, { status: 400 });
            }
            setClauses.push(`name = $${i++}`);
            values.push(name.trim());
        }

        if (hasParentId) {
            const parentId: string | null = body.parentId;

            if (parentId === fileId) {
                return NextResponse.json({ error: "A folder can't be moved into itself" }, { status: 400 });
            }

            if (parentId) {
                const destResult = await query(
                    `SELECT id FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3 AND is_folder = TRUE`,
                    [parentId, id, companyId]
                );
                if (destResult.rows.length === 0) {
                    return NextResponse.json({ error: "Destination folder not found" }, { status: 404 });
                }

                // Prevent moving a folder into one of its own descendants (would orphan the subtree).
                const subtreeResult = await query(
                    `WITH RECURSIVE subtree AS (
                        SELECT id FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3
                        UNION ALL
                        SELECT pf.id FROM project_files pf INNER JOIN subtree s ON pf.parent_id = s.id
                    )
                    SELECT id FROM subtree WHERE id = $4`,
                    [fileId, id, companyId, parentId]
                );
                if (subtreeResult.rows.length > 0) {
                    return NextResponse.json({ error: "Can't move a folder into its own subfolder" }, { status: 400 });
                }
            }

            setClauses.push(`parent_id = $${i++}`);
            values.push(parentId);
        }

        values.push(fileId, id, companyId);
        const result = await query(
            `UPDATE project_files SET ${setClauses.join(", ")}
             WHERE id = $${i++} AND project_id = $${i++} AND company_id = $${i++}
             RETURNING id, name, parent_id as "parentId"`,
            values
        );

        if (result.rowCount === 0) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }

        return NextResponse.json({ success: true, file: result.rows[0] });
    } catch (err) {
        console.error("Failed to update file/folder", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string, fileId: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.files?.delete) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id, fileId } = await params;
    const { companyId } = session;

    try {
        // Walk the folder subtree (if this is a folder) so nested files/folders are removed too.
        const subtreeResult = await query(
            `WITH RECURSIVE subtree AS (
                SELECT id, file_url, is_folder FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3
                UNION ALL
                SELECT pf.id, pf.file_url, pf.is_folder FROM project_files pf
                INNER JOIN subtree s ON pf.parent_id = s.id
            )
            SELECT id, file_url as "fileUrl", is_folder as "isFolder" FROM subtree`,
            [fileId, id, companyId]
        );

        if (subtreeResult.rows.length === 0) {
            return NextResponse.json({ error: "Not found" }, { status: 404 });
        }

        const ids = subtreeResult.rows.map((r) => r.id);
        const fileUrls = subtreeResult.rows.filter((r) => !r.isFolder && r.fileUrl).map((r) => r.fileUrl as string);

        await query(
            `DELETE FROM project_files WHERE id = ANY($1::uuid[]) AND company_id = $2`,
            [ids, companyId]
        );

        // Best-effort disk cleanup — the DB rows (source of truth for the UI) are already gone.
        await Promise.all(
            fileUrls.map((url) =>
                unlink(path.join(process.cwd(), "public", url)).catch(() => {})
            )
        );

        return NextResponse.json({ success: true });
    } catch (err) {
        console.error("Failed to delete file/folder", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
