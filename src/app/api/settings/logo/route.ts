import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

export async function POST(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.settings?.edit) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const formData = await req.formData();
        const file = formData.get("file");

        if (!(file instanceof File)) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }
        if (!ALLOWED_TYPES.has(file.type)) {
            return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
        }
        if (file.size > MAX_SIZE_BYTES) {
            return NextResponse.json({ error: "File too large (max 2MB)" }, { status: 400 });
        }

        const ext = path.extname(file.name) || `.${file.type.split("/")[1]}`;
        const fileName = `logo-${Date.now()}${ext}`;
        const uploadDir = path.join(process.cwd(), "public", "uploads", "companies", session.companyId);
        await mkdir(uploadDir, { recursive: true });

        const bytes = Buffer.from(await file.arrayBuffer());
        await writeFile(path.join(uploadDir, fileName), bytes);

        const logoUrl = `/uploads/companies/${session.companyId}/${fileName}`;
        await query("UPDATE companies SET logo_url = $1, updated_at = NOW() WHERE id = $2", [logoUrl, session.companyId]);

        return NextResponse.json({ logoUrl });
    } catch (err) {
        console.error("Error uploading logo:", err);
        return NextResponse.json({ error: "Failed to upload logo" }, { status: 500 });
    }
}
