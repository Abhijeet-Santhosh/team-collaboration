import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId, uid, permissions } = session;

    try {
        const canViewAll = permissions?.dashboard?.viewAll === true;

        let activeProjectsQuery = `
            SELECT 
                p.id, p.name, p.client_name as "clientName", p.status, 
                p.original_contract_value as "originalContractValue",
                p.revised_contract_value as "revisedContractValue",
                p.original_start_date as "originalStartDate",
                p.original_end_date as "originalEndDate",
                p.revised_end_date as "revisedEndDate",
                (
                  SELECT COALESCE(SUM(amount), 0) FROM (
                      SELECT (jsonb_array_elements(line_items)->>'amount')::decimal as amount 
                      FROM invoices WHERE project_id = p.id AND type='incoming'
                  ) sub
                ) + (
                  SELECT COALESCE(SUM(cost), 0) FROM manhours WHERE project_id = p.id
                ) as "totalSpent",
                (
                  SELECT COALESCE(AVG(completion_percent), 0) FROM tasks WHERE project_id = p.id AND parent_task_id IS NULL
                ) as "taskCompletionPercent"
            FROM projects p
            WHERE p.company_id = $1 AND p.status = 'active'
        `;

        let params: any[] = [companyId];

        if (!canViewAll) {
            activeProjectsQuery += ` AND EXISTS (SELECT 1 FROM project_assignments pa WHERE pa.project_id = p.id AND pa.user_id = $2)`;
            params.push(uid);
        }

        activeProjectsQuery += ` ORDER BY p.created_at DESC`;

        const projectsResult = await query(activeProjectsQuery, params);
        
        const activeProjects = projectsResult.rows.map(r => {
            const revisedVal = parseFloat(r.revisedContractValue) || parseFloat(r.originalContractValue) || 0;
            const spent = parseFloat(r.totalSpent) || 0;
            const budgetSpentPercent = revisedVal > 0 ? Math.min(100, (spent / revisedVal) * 100) : 0;
            
            let timelinePercent = 0;
            if (r.originalStartDate && r.revisedEndDate) {
                const start = new Date(r.originalStartDate).getTime();
                const end = new Date(r.revisedEndDate).getTime();
                const today = Date.now();
                if (end > start) {
                    timelinePercent = ((today - start) / (end - start)) * 100;
                    timelinePercent = Math.max(0, Math.min(100, timelinePercent));
                }
            }

            let bgHealthStatus = "green";
            if (budgetSpentPercent > timelinePercent + 10) bgHealthStatus = "red";
            else if (budgetSpentPercent > timelinePercent) bgHealthStatus = "amber";

            return {
                ...r,
                budgetSpentPercent: Math.round(budgetSpentPercent),
                timelinePercent: Math.round(timelinePercent),
                taskCompletionPercent: Math.round(parseFloat(r.taskCompletionPercent)),
                bgHealthStatus
            };
        });

        // Global KPIs
        let totalBudget = 0;
        let totalSpent = 0;
        activeProjects.forEach(p => {
            totalBudget += parseFloat(p.revisedContractValue) || parseFloat(p.originalContractValue) || 0;
            totalSpent += parseFloat(p.totalSpent) || 0;
        });

        let cashPositionQuery = `
            SELECT 
                COALESCE(SUM(CASE WHEN type = 'outgoing' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0) -
                COALESCE(SUM(CASE WHEN type = 'incoming' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0)
                as "cashPosition"
            FROM invoices
            WHERE company_id = $1
        `;

        let cashParams: any[] = [companyId];

        if (!canViewAll) {
             cashPositionQuery = `
                SELECT 
                    COALESCE(SUM(CASE WHEN type = 'outgoing' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0) -
                    COALESCE(SUM(CASE WHEN type = 'incoming' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0)
                    as "cashPosition"
                FROM invoices 
                WHERE company_id = $1 AND project_id IN (
                    SELECT project_id FROM project_assignments WHERE user_id = $2
                )
            `;
            cashParams.push(uid);
        }

        const cashResult = await query(cashPositionQuery, cashParams);
        const cashPosition = parseFloat(cashResult.rows[0]?.cashPosition) || 0;

        return NextResponse.json({ 
            dashboard: {
                totalActiveProjects: activeProjects.length,
                totalBudget,
                totalSpent,
                cashPosition,
                activeProjects
            } 
        });

    } catch (err) {
        console.error("Failed to fetch dashboard", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
