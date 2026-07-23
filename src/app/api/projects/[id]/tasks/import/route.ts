import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getClient } from "@/lib/postgres";
import { parseTaskWorkbook } from "@/lib/tasksExcel";

export const dynamic = 'force-dynamic';

const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId } = session;
    const { id } = await params;

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    if (file.size > MAX_SIZE_BYTES) {
        return NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 });
    }

    const isCsv = file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";
    const isXlsx = file.name.toLowerCase().endsWith(".xlsx") || file.type.includes("spreadsheetml");
    if (!isCsv && !isXlsx) {
        return NextResponse.json({ error: "File must be a .xlsx or .csv" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    let rows, parseErrors;
    try {
        ({ rows, errors: parseErrors } = await parseTaskWorkbook(buffer, isCsv));
    } catch (err) {
        console.error("Failed to parse task import file", err);
        return NextResponse.json({ error: "Couldn't read that file. Make sure it's a valid .xlsx or .csv." }, { status: 400 });
    }

    if (rows.length === 0) {
        return NextResponse.json({ error: "No task rows found in the file", errors: parseErrors }, { status: 400 });
    }

    const client = await getClient();
    const errors: string[] = parseErrors.map((e) => e.message);

    try {
        await client.query("BEGIN");

        const existingResult = await client.query(
            `SELECT id, name FROM tasks WHERE project_id = $1 AND company_id = $2`,
            [id, companyId]
        );
        const existingNameToId = new Map<string, string>();
        existingResult.rows.forEach((t) => existingNameToId.set(t.name.trim().toLowerCase(), t.id));

        const sortOrderBaseResult = await client.query(
            `SELECT COALESCE(MAX(sort_order), -1) + 1 as next FROM tasks WHERE project_id = $1 AND company_id = $2`,
            [id, companyId]
        );
        let nextSortOrder: number = sortOrderBaseResult.rows[0].next;

        const batchNameToId = new Map<string, string>();
        const insertedIds: { id: string; parentName: string; rowNumber: number }[] = [];

        for (const row of rows) {
            const insertResult = await client.query(
                `INSERT INTO tasks (
                    id, company_id, project_id, name, start_date, end_date,
                    completion_percent, status, sort_order
                ) VALUES (
                    gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8
                ) RETURNING id`,
                [companyId, id, row.name, row.startDate, row.endDate, row.progress, row.status, nextSortOrder++]
            );
            const newId = insertResult.rows[0].id;
            batchNameToId.set(row.name.trim().toLowerCase(), newId);
            if (row.parentName) {
                insertedIds.push({ id: newId, parentName: row.parentName, rowNumber: row.rowNumber });
            }
        }

        for (const { id: taskId, parentName, rowNumber } of insertedIds) {
            const key = parentName.trim().toLowerCase();
            const parentId = batchNameToId.get(key) || existingNameToId.get(key);

            if (!parentId) {
                errors.push(`Row ${rowNumber}: parent task "${parentName}" not found — added as a top-level task instead`);
                continue;
            }
            if (parentId === taskId) {
                errors.push(`Row ${rowNumber}: task can't be its own parent — added as a top-level task instead`);
                continue;
            }

            await client.query(`UPDATE tasks SET parent_task_id = $1 WHERE id = $2`, [parentId, taskId]);
        }

        await client.query("COMMIT");

        return NextResponse.json({ success: true, created: rows.length, errors });

    } catch (err) {
        await client.query("ROLLBACK");
        console.error("Failed to import tasks", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    } finally {
        client.release();
    }
}
