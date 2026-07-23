import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";
import { buildTaskWorkbook } from "@/lib/tasksExcel";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId } = session;
    const { id } = await params;

    try {
        const projectResult = await query(
            `SELECT name FROM projects WHERE id = $1 AND company_id = $2`,
            [id, companyId]
        );
        if (projectResult.rows.length === 0) {
            return NextResponse.json({ error: "Project not found" }, { status: 404 });
        }
        const projectName: string = projectResult.rows[0].name;

        const tasksResult = await query(
            `SELECT
                id,
                parent_task_id as "parentTaskId",
                name,
                start_date as "startDate",
                end_date as "endDate",
                completion_percent as "completionPercent",
                status,
                sort_order as "sortOrder"
            FROM tasks
            WHERE project_id = $1 AND company_id = $2
            ORDER BY sort_order ASC, created_at ASC`,
            [id, companyId]
        );

        const nameById = new Map<string, string>();
        tasksResult.rows.forEach((t) => nameById.set(t.id, t.name));

        const { workbook, sheet } = buildTaskWorkbook();
        tasksResult.rows.forEach((t) => {
            sheet.addRow({
                name: t.name,
                parentName: t.parentTaskId ? nameById.get(t.parentTaskId) || "" : "",
                status: t.status,
                startDate: t.startDate || "",
                endDate: t.endDate || "",
                progress: t.completionPercent,
            });
        });

        const buffer = await workbook.xlsx.writeBuffer();
        const safeName = projectName.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "") || "project";

        return new NextResponse(buffer as unknown as BodyInit, {
            status: 200,
            headers: {
                "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "Content-Disposition": `attachment; filename="${safeName}-tasks.xlsx"`,
            },
        });

    } catch (err) {
        console.error("Failed to export tasks", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
