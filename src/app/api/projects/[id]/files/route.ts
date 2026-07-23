import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

const MAX_SIZE_BYTES = 25 * 1024 * 1024; // 25MB
const ALLOWED_TYPES = new Set(["application/pdf"]);

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.files?.view) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    const result = await query(
        `SELECT
            f.id, f.parent_id as "parentId", f.is_folder as "isFolder", f.name,
            f.file_url as "fileUrl", f.file_type as "fileType", f.file_size as "fileSize",
            f.created_at as "createdAt", u.display_name as "uploadedByName"
         FROM project_files f
         LEFT JOIN users u ON u.id = f.uploaded_by
         WHERE f.project_id = $1 AND f.company_id = $2
         ORDER BY f.is_folder DESC, f.name ASC`,
        [id, session.companyId]
    );

    return NextResponse.json({ files: result.rows });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.files?.create) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id: projectId } = await params;

    try {
        const formData = await req.formData();
        const file = formData.get("file");
        const parentId = formData.get("parentId");

        if (!(file instanceof File)) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf || !ALLOWED_TYPES.has(file.type || "application/pdf")) {
            return NextResponse.json({ error: "Only PDF files are supported right now" }, { status: 400 });
        }
        if (file.size > MAX_SIZE_BYTES) {
            return NextResponse.json({ error: "File too large (max 25MB)" }, { status: 400 });
        }

        let parentFolderId: string | null = null;
        if (parentId && typeof parentId === "string") {
            const parentCheck = await query(
                `SELECT id FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3 AND is_folder = TRUE`,
                [parentId, projectId, session.companyId]
            );
            if (parentCheck.rows.length === 0) {
                return NextResponse.json({ error: "Folder not found" }, { status: 404 });
            }
            parentFolderId = parentId;
        }

        const uploadDir = path.join(process.cwd(), "public", "uploads", "companies", session.companyId, "files", projectId);
        await mkdir(uploadDir, { recursive: true });
        const fileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
        const bytes = Buffer.from(await file.arrayBuffer());
        await writeFile(path.join(uploadDir, fileName), bytes);
        const fileUrl = `/uploads/companies/${session.companyId}/files/${projectId}/${fileName}`;

        const result = await query(
            `INSERT INTO project_files (
                id, company_id, project_id, parent_id, is_folder, name, file_url, file_type, file_size, uploaded_by
            ) VALUES (
                gen_random_uuid(), $1, $2, $3, FALSE, $4, $5, $6, $7, $8
            ) RETURNING
                id, parent_id as "parentId", is_folder as "isFolder", name,
                file_url as "fileUrl", file_type as "fileType", file_size as "fileSize", created_at as "createdAt"`,
            [session.companyId, projectId, parentFolderId, file.name, fileUrl, file.type || "application/pdf", file.size, session.uid]
        );

        return NextResponse.json({ file: { ...result.rows[0], uploadedByName: session.displayName } });
    } catch (err) {
        console.error("Failed to upload file", err);
        return NextResponse.json({ error: "Failed to upload file" }, { status: 500 });
    }
}
