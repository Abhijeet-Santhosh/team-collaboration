import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";
import { isInvoiceFileMediaType } from "@/lib/anthropic";

export const dynamic = 'force-dynamic';

const MAX_SIZE_BYTES = 15 * 1024 * 1024; // 15MB

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.invoices?.view) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;

    const result = await query(
        `SELECT id, type, invoice_number as "invoiceNumber", date, vendor_or_client_name as "vendorOrClientName",
                description, line_items as "lineItems", subtotal, vat_percent as "vatPercent",
                vat_amount as "vatAmount", total_amount as "totalAmount", payment_terms as "paymentTerms",
                is_paid as "isPaid", file_url as "fileUrl", extracted_by_ai as "extractedByAi",
                created_at as "createdAt"
         FROM invoices WHERE project_id = $1 AND company_id = $2 ORDER BY date DESC NULLS LAST, created_at DESC`,
        [id, session.companyId]
    );

    return NextResponse.json({ invoices: result.rows });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.permissions?.invoices?.create) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id: projectId } = await params;

    try {
        const formData = await req.formData();
        const file = formData.get("file");
        const type = formData.get("type");
        const vendorOrClientName = formData.get("vendorOrClientName");
        const invoiceNumber = formData.get("invoiceNumber");
        const date = formData.get("date");
        const lineItemsRaw = formData.get("lineItems");
        const subtotal = formData.get("subtotal");
        const vatPercent = formData.get("vatPercent");
        const vatAmount = formData.get("vatAmount");
        const totalAmount = formData.get("totalAmount");
        const paymentTerms = formData.get("paymentTerms");
        const extractedByAi = formData.get("extractedByAi") === "true";

        if (type !== "incoming" && type !== "outgoing") {
            return NextResponse.json({ error: "Invalid invoice type" }, { status: 400 });
        }
        if (!vendorOrClientName || !totalAmount) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        let lineItems: unknown = [];
        try {
            lineItems = lineItemsRaw ? JSON.parse(String(lineItemsRaw)) : [];
        } catch {
            return NextResponse.json({ error: "Invalid line items" }, { status: 400 });
        }

        let fileUrl: string | null = null;
        if (file instanceof File) {
            if (!isInvoiceFileMediaType(file.type)) {
                return NextResponse.json({ error: "File must be a PDF, JPG, or PNG" }, { status: 400 });
            }
            if (file.size > MAX_SIZE_BYTES) {
                return NextResponse.json({ error: "File too large (max 15MB)" }, { status: 400 });
            }

            const uploadDir = path.join(process.cwd(), "public", "uploads", "companies", session.companyId, "invoices", projectId);
            await mkdir(uploadDir, { recursive: true });
            const fileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
            const bytes = Buffer.from(await file.arrayBuffer());
            await writeFile(path.join(uploadDir, fileName), bytes);
            fileUrl = `/uploads/companies/${session.companyId}/invoices/${projectId}/${fileName}`;
        }

        const result = await query(
            `INSERT INTO invoices (
                id, company_id, project_id, type, invoice_number, date, vendor_or_client_name,
                line_items, subtotal, vat_percent, vat_amount, total_amount, payment_terms,
                file_url, extracted_by_ai
            ) VALUES (
                gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
            ) RETURNING id, type, invoice_number as "invoiceNumber", date, vendor_or_client_name as "vendorOrClientName",
                       line_items as "lineItems", subtotal, vat_percent as "vatPercent", vat_amount as "vatAmount",
                       total_amount as "totalAmount", payment_terms as "paymentTerms", is_paid as "isPaid",
                       file_url as "fileUrl", extracted_by_ai as "extractedByAi", created_at as "createdAt"`,
            [
                session.companyId, projectId, type, invoiceNumber || null, date || null, vendorOrClientName,
                JSON.stringify(lineItems), subtotal || null, vatPercent || null, vatAmount || null,
                totalAmount, paymentTerms || null, fileUrl, extractedByAi,
            ]
        );

        return NextResponse.json({ invoice: result.rows[0] });
    } catch (err) {
        console.error("Failed to create invoice", err);
        return NextResponse.json({ error: "Failed to create invoice" }, { status: 500 });
    }
}
