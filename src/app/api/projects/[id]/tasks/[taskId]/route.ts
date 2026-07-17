import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string, taskId: string }> }) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId } = session;
    const { id, taskId } = await params;

    try {
        const body = await req.json();
        
        let updateFields = [];
        let values: any[] = [];
        let i = 1;

        const allowedFields = ["name", "parentTaskId", "assignedUserId", "startDate", "endDate", "completionPercent", "sortOrder"];
        
        for (const [key, value] of Object.entries(body)) {
            if (allowedFields.includes(key)) {
                let dbCol = key;
                if (key === "parentTaskId") dbCol = "parent_task_id";
                else if (key === "assignedUserId") dbCol = "assigned_user_id";
                else if (key === "startDate") dbCol = "start_date";
                else if (key === "endDate") dbCol = "end_date";
                else if (key === "completionPercent") dbCol = "completion_percent";
                else if (key === "sortOrder") dbCol = "sort_order";

                updateFields.push(`${dbCol} = $${i}`);
                values.push(value === "" ? null : value);
                i++;
            }
        }

        if (updateFields.length === 0) {
            return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
        }

        updateFields.push(`updated_at = NOW()`);
        
        values.push(taskId);
        values.push(id);
        values.push(companyId);

        const q = `
            UPDATE tasks 
            SET ${updateFields.join(', ')}
            WHERE id = $${i} AND project_id = $${i+1} AND company_id = $${i+2}
            RETURNING *
        `;

        const result = await query(q, values);

        if (result.rowCount === 0) {
            return NextResponse.json({ error: "Task not found" }, { status: 404 });
        }

        return NextResponse.json({ success: true, task: result.rows[0] });

    } catch (err) {
        console.error("Failed to update task", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string, taskId: string }> }) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId } = session;
    const { id, taskId } = await params;

    try {
        // Will fail automatically if there are foreign key constraints (like subtasks)
        const q = `DELETE FROM tasks WHERE id = $1 AND project_id = $2 AND company_id = $3`;
        const result = await query(q, [taskId, id, companyId]);

        if (result.rowCount === 0) {
            return NextResponse.json({ error: "Task not found" }, { status: 404 });
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        if (err.code === '23503') { // Foreign key constraint
            return NextResponse.json({ error: "Cannot delete task with subtasks" }, { status: 400 });
        }
        console.error("Failed to delete task", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
