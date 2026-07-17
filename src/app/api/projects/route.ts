import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { query } from "@/lib/postgres";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId, uid, permissions } = session;

    try {
        const canView = permissions?.projects?.view === true;
        const canViewAll = permissions?.projects?.viewAll === true;

        if (!canView && !canViewAll) {
            return NextResponse.json({ projects: [] }); // Or error 403
        }

        let q = `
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
                ) + (
                  SELECT COALESCE(SUM(cost), 0) FROM manhours WHERE project_id = p.id
                ) as "totalSpent",
                (
                  SELECT COALESCE(AVG(completion_percent), 0) FROM tasks WHERE project_id = p.id AND parent_task_id IS NULL
                ) as "taskCompletionPercent"
            FROM projects p
            WHERE p.company_id = $1
        `;
        
        let params: any[] = [companyId];

        if (!canViewAll) {
            q += ` AND EXISTS (SELECT 1 FROM project_assignments pa WHERE pa.project_id = p.id AND pa.user_id = $2)`;
            params.push(uid);
        }

        q += ` ORDER BY p.created_at DESC`;

        const result = await query(q, params);

        // Budget spent logic:
        const projects = result.rows.map(r => {
            const revisedVal = parseFloat(r.revisedContractValue) || parseFloat(r.originalContractValue) || 0;
            const spent = parseFloat(r.totalSpent) || 0;
            const budgetSpentPercent = revisedVal > 0 ? Math.min(100, (spent / revisedVal) * 100) : 0;
            
            return {
                ...r,
                budgetSpentPercent: Math.round(budgetSpentPercent)
            };
        });

        return NextResponse.json({ projects });

    } catch (err) {
        console.error("Failed to fetch projects", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { companyId, permissions } = session;

    try {
        if (!permissions?.projects?.create) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const body = await req.json();
        const { name, clientName, originalContractValue, originalStartDate, originalEndDate, costPerHourRate } = body;

        if (!name || !clientName) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const q = `
            INSERT INTO projects (
                id, company_id, name, client_name, status, 
                original_contract_value, revised_contract_value,
                original_start_date, original_end_date, revised_end_date,
                cost_per_hour_rate
            ) VALUES (
                gen_random_uuid(), $1, $2, $3, 'active',
                $4, $5, $6, $7, $8, $9
            ) RETURNING *
        `;

        const params = [
            companyId, name, clientName,
            originalContractValue || 0, originalContractValue || 0,
            originalStartDate || null, originalEndDate || null, originalEndDate || null,
            costPerHourRate || null
        ];

        const result = await query(q, params);
        return NextResponse.json({ project: result.rows[0] });

    } catch (err) {
        console.error("Failed to create project", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
