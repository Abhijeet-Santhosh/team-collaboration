import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildTemplateWorkbook } from "@/lib/tasksExcel";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const workbook = buildTemplateWorkbook();
        const buffer = await workbook.xlsx.writeBuffer();

        return new NextResponse(buffer as unknown as BodyInit, {
            status: 200,
            headers: {
                "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "Content-Disposition": `attachment; filename="task-import-template.xlsx"`,
            },
        });
    } catch (err) {
        console.error("Failed to build task import template", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
