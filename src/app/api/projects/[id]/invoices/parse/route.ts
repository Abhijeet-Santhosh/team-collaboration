import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { parseInvoiceFile, isInvoiceFileMediaType } from "@/lib/anthropic";

export const dynamic = 'force-dynamic';

const MAX_SIZE_BYTES = 15 * 1024 * 1024; // 15MB

export async function POST(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.invoices?.create) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const formData = await req.formData();
        const file = formData.get("file");

        if (!(file instanceof File)) {
            return NextResponse.json({ error: "No file provided" }, { status: 400 });
        }
        if (!isInvoiceFileMediaType(file.type)) {
            return NextResponse.json({ error: "File must be a PDF, JPG, or PNG" }, { status: 400 });
        }
        if (file.size > MAX_SIZE_BYTES) {
            return NextResponse.json({ error: "File too large (max 15MB)" }, { status: 400 });
        }

        const base64Data = Buffer.from(await file.arrayBuffer()).toString("base64");
        const parsed = await parseInvoiceFile(base64Data, file.type);

        return NextResponse.json({ invoice: parsed });
    } catch (err) {
        console.error("Failed to parse invoice file", err);
        return NextResponse.json({ error: "Failed to parse invoice. You can still enter the details manually." }, { status: 500 });
    }
}
