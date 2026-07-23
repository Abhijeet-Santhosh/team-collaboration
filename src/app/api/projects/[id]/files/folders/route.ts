import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.files?.create) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id: projectId } = await params;

    try {
        const body = await req.json();
        const { name, parentId } = body;

        if (!name || typeof name !== "string" || !name.trim()) {
            return NextResponse.json({ error: "Folder name is required" }, { status: 400 });
        }

        let parentFolderId: string | null = null;
        if (parentId) {
            const parentCheck = await query(
                `SELECT id FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3 AND is_folder = TRUE`,
                [parentId, projectId, session.companyId]
            );
            if (parentCheck.rows.length === 0) {
                return NextResponse.json({ error: "Folder not found" }, { status: 404 });
            }
            parentFolderId = parentId;
        }

        const result = await query(
            `INSERT INTO project_files (
                id, company_id, project_id, parent_id, is_folder, name, uploaded_by
            ) VALUES (
                gen_random_uuid(), $1, $2, $3, TRUE, $4, $5
            ) RETURNING
                id, parent_id as "parentId", is_folder as "isFolder", name,
                file_url as "fileUrl", file_type as "fileType", file_size as "fileSize", created_at as "createdAt"`,
            [session.companyId, projectId, parentFolderId, name.trim(), session.uid]
        );

        return NextResponse.json({ file: { ...result.rows[0], uploadedByName: session.displayName } });
    } catch (err) {
        console.error("Failed to create folder", err);
        return NextResponse.json({ error: "Failed to create folder" }, { status: 500 });
    }
}
