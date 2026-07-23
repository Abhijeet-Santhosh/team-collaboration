import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const session = await getCurrentUser(req);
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
                ) as "invoiceCosts",
                (
                  SELECT COALESCE(SUM(cost), 0) FROM manhours WHERE project_id = p.id
                ) as "laborCosts",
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
            const invoiceCosts = parseFloat(r.invoiceCosts) || 0;
            const laborCosts = parseFloat(r.laborCosts) || 0;
            const totalSpent = invoiceCosts + laborCosts;
            const revisedVal = parseFloat(r.revisedContractValue) || parseFloat(r.originalContractValue) || 0;
            const budgetSpentPercent = revisedVal > 0 ? Math.min(100, (totalSpent / revisedVal) * 100) : 0;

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
                invoiceCosts,
                laborCosts,
                totalSpent,
                budgetSpentPercent: Math.round(budgetSpentPercent),
                timelinePercent: Math.round(timelinePercent),
                taskCompletionPercent: Math.round(parseFloat(r.taskCompletionPercent)),
                bgHealthStatus
            };
        });

        // Global KPIs
        let totalBudget = 0;
        let totalSpent = 0;
        let totalInvoiceCosts = 0;
        let totalLaborCosts = 0;
        activeProjects.forEach(p => {
            totalBudget += parseFloat(p.revisedContractValue) || parseFloat(p.originalContractValue) || 0;
            totalSpent += p.totalSpent;
            totalInvoiceCosts += p.invoiceCosts;
            totalLaborCosts += p.laborCosts;
        });

        const activeProjectIds: string[] = activeProjects.map(p => p.id);

        type AttentionTask = {
            id: string; name: string; projectId: string; endDate: string;
            status: string; completionPercent: number; projectName: string; isOverdue: boolean;
        };
        type ManHoursByProject = { projectId: string; projectName: string; hours: number; cost: number };

        // Task status breakdown + overdue count, across all tasks (incl. subtasks) on active projects
        const taskStats = { todo: 0, inProgress: 0, done: 0, overdue: 0 };
        let attentionTasks: AttentionTask[] = [];
        const manHours: { totalHours: number; totalCost: number; byProject: ManHoursByProject[] } = { totalHours: 0, totalCost: 0, byProject: [] };

        if (activeProjectIds.length > 0) {
            const taskStatusResult = await query(
                `SELECT status, COUNT(*)::int as count
                 FROM tasks WHERE company_id = $1 AND project_id = ANY($2::uuid[])
                 GROUP BY status`,
                [companyId, activeProjectIds]
            );
            taskStatusResult.rows.forEach(r => {
                if (r.status === 'todo') taskStats.todo = r.count;
                else if (r.status === 'in_progress') taskStats.inProgress = r.count;
                else if (r.status === 'done') taskStats.done = r.count;
            });

            const overdueResult = await query(
                `SELECT COUNT(*)::int as count FROM tasks
                 WHERE company_id = $1 AND project_id = ANY($2::uuid[])
                   AND status != 'done' AND end_date IS NOT NULL AND end_date < CURRENT_DATE`,
                [companyId, activeProjectIds]
            );
            taskStats.overdue = overdueResult.rows[0]?.count || 0;

            const attentionResult = await query(
                `SELECT t.id, t.name, t.project_id as "projectId", t.end_date as "endDate",
                        t.status, t.completion_percent as "completionPercent"
                 FROM tasks t
                 WHERE t.company_id = $1 AND t.project_id = ANY($2::uuid[])
                   AND t.status != 'done' AND t.end_date IS NOT NULL
                 ORDER BY (t.end_date < CURRENT_DATE) DESC, t.end_date ASC
                 LIMIT 8`,
                [companyId, activeProjectIds]
            );
            const projectNameById = new Map(activeProjects.map(p => [p.id, p.name]));
            attentionTasks = attentionResult.rows.map(t => ({
                ...t,
                projectName: projectNameById.get(t.projectId) || 'Unknown project',
                isOverdue: new Date(t.endDate).getTime() < new Date(new Date().toDateString()).getTime(),
            }));

            const manHoursResult = await query(
                `SELECT project_id as "projectId", COALESCE(SUM(hours_worked), 0) as hours, COALESCE(SUM(cost), 0) as cost
                 FROM manhours WHERE company_id = $1 AND project_id = ANY($2::uuid[])
                 GROUP BY project_id`,
                [companyId, activeProjectIds]
            );
            manHours.byProject = manHoursResult.rows.map(r => ({
                projectId: r.projectId,
                projectName: projectNameById.get(r.projectId) || 'Unknown project',
                hours: parseFloat(r.hours) || 0,
                cost: parseFloat(r.cost) || 0,
            })).sort((a, b) => b.hours - a.hours);
            manHours.totalHours = manHours.byProject.reduce((sum, p) => sum + p.hours, 0);
            manHours.totalCost = manHours.byProject.reduce((sum, p) => sum + p.cost, 0);
        }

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
                totalInvoiceCosts,
                totalLaborCosts,
                cashPosition,
                activeProjects,
                taskStats,
                attentionTasks,
                manHours,
            }
        });

    } catch (err) {
        console.error("Failed to fetch dashboard", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
