import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId } = session;
    const { id } = await params;

    try {
        const q = `
            SELECT 
                id, 
                parent_task_id as "parentTaskId",
                name,
                assigned_user_id as "assignedUserId",
                start_date as "startDate",
                end_date as "endDate",
                completion_percent as "completionPercent",
                status,
                sort_order as "sortOrder"
            FROM tasks
            WHERE project_id = $1 AND company_id = $2
            ORDER BY sort_order ASC, created_at ASC
        `;
        
        const result = await query(q, [id, companyId]);
        return NextResponse.json({ tasks: result.rows });
    } catch (err) {
        console.error("Failed to fetch tasks", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getCurrentUser(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId } = session;
    const { id } = await params;

    try {
        const body = await req.json();
        const { name, parentTaskId, assignedUserId, startDate, endDate, completionPercent, status, sortOrder } = body;

        if (!name) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        if (status && !["todo", "in_progress", "done"].includes(status)) {
            return NextResponse.json({ error: "Invalid status" }, { status: 400 });
        }

        const q = `
            INSERT INTO tasks (
                id, company_id, project_id, parent_task_id,
                name, assigned_user_id, start_date, end_date,
                completion_percent, status, sort_order
            ) VALUES (
                gen_random_uuid(), $1, $2, $3,
                $4, $5, $6, $7,
                $8, $9, $10
            ) RETURNING
                id,
                parent_task_id as "parentTaskId",
                name,
                assigned_user_id as "assignedUserId",
                start_date as "startDate",
                end_date as "endDate",
                completion_percent as "completionPercent",
                status,
                sort_order as "sortOrder"
        `;

        const values = [
            companyId, id, parentTaskId || null,
            name, assignedUserId || null, startDate || null, endDate || null,
            completionPercent || 0, status || 'todo', sortOrder || 0
        ];

        const result = await query(q, values);
        return NextResponse.json({ task: result.rows[0] });

    } catch (err) {
        console.error("Failed to create task", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
