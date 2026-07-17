import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId } = session;
    const { id } = await params;

    try {
        const q = `
            SELECT 
                p.id, p.name, p.client_name as "clientName", p.status, 
                p.original_contract_value as "originalContractValue",
                p.revised_contract_value as "revisedContractValue",
                p.original_start_date as "originalStartDate",
                p.original_end_date as "originalEndDate",
                p.revised_end_date as "revisedEndDate",
                p.cost_per_hour_rate as "costPerHourRate",
                (
                  SELECT COALESCE(SUM(amount), 0) FROM (
                      SELECT (jsonb_array_elements(line_items)->>'amount')::decimal as amount 
                      FROM invoices WHERE project_id = p.id AND type='incoming'
                  ) sub
                ) as "invoiceCosts",
                (
                  SELECT COALESCE(SUM(cost), 0) FROM manhours WHERE project_id = p.id
                ) as "laborCosts",
                (
                  SELECT COALESCE(AVG(completion_percent), 0) FROM tasks WHERE project_id = p.id AND parent_task_id IS NULL
                ) as "taskCompletionPercent"
            FROM projects p
            WHERE p.id = $1 AND p.company_id = $2
        `;
        
        const result = await query(q, [id, companyId]);
        
        if (result.rows.length === 0) {
            return NextResponse.json({ error: "Project not found" }, { status: 404 });
        }

        const project = result.rows[0];
        
        const invoiceCosts = parseFloat(project.invoiceCosts) || 0;
        const laborCosts = parseFloat(project.laborCosts) || 0;
        const totalExpenses = invoiceCosts + laborCosts;
        
        const revisedVal = parseFloat(project.revisedContractValue) || parseFloat(project.originalContractValue) || 0;
        const remainingBudget = revisedVal - totalExpenses;
        const budgetSpentPercent = revisedVal > 0 ? (totalExpenses / revisedVal) * 100 : 0;

        let timelinePercent = 0;
        if (project.originalStartDate && project.revisedEndDate) {
            const start = new Date(project.originalStartDate).getTime();
            const end = new Date(project.revisedEndDate).getTime();
            const today = Date.now();
            
            if (end > start) {
                timelinePercent = ((today - start) / (end - start)) * 100;
                timelinePercent = Math.max(0, Math.min(100, timelinePercent));
            }
        }

        let bgHealthStatus = "green";
        if (budgetSpentPercent > timelinePercent + 10) bgHealthStatus = "red";
        else if (budgetSpentPercent > timelinePercent) bgHealthStatus = "amber";

        return NextResponse.json({ 
            project: {
                ...project,
                invoiceCosts,
                laborCosts,
                totalExpenses,
                remainingBudget,
                budgetSpentPercent,
                timelinePercent,
                bgHealthStatus,
                taskCompletionPercent: Math.round(parseFloat(project.taskCompletionPercent) || 0)
            } 
        });

    } catch (err) {
        console.error("Failed to fetch project summary", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
