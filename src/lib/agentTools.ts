import { randomBytes } from "crypto";
import { query } from "./postgres";
import { hashPassword } from "./passwords";
import { sendMail, verificationEmailHtml } from "./mailer";
import type { SessionUser } from "./session";

export type ToolDefinition = {
    name: string;
    description: string;
    input_schema: Record<string, unknown>;
    /** Tools that write data, spend money, send email, or change access must be confirmed before they run. */
    sensitive?: boolean;
    previewDescription?: (input: any) => string;
};

export type ToolHandler = (session: SessionUser, input: any) => Promise<unknown>;

class ForbiddenError extends Error {}

function requirePermission(session: SessionUser, section: keyof NonNullable<SessionUser["permissions"]>, action: "view" | "create" | "edit" | "delete") {
    if (!session.permissions?.[section]?.[action]) {
        throw new ForbiddenError(`Missing ${String(section)}.${action} permission`);
    }
}

/** Sensitive tools take a `mode` of "preview" or "execute". Preview returns a description with no side effects. */
async function withConfirmation(tool: ToolDefinition, input: any, execute: () => Promise<unknown>) {
    const mode = input.mode === "execute" ? "execute" : "preview";
    if (mode === "preview") {
        return {
            status: "confirmation_required",
            description: tool.previewDescription ? tool.previewDescription(input) : `This will run ${tool.name} with ${JSON.stringify(input)}.`,
        };
    }
    return execute();
}

const MODE_PROPERTY = {
    mode: {
        type: "string",
        enum: ["preview", "execute"],
        description: "Always call with 'preview' first to describe the action to the user. Only call again with 'execute' after the user has explicitly confirmed.",
    },
};

export const TOOLS: ToolDefinition[] = [
    {
        name: "list_projects",
        description: "List all projects visible to the current user, with budget/spend/completion summary fields.",
        input_schema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
        name: "get_project_summary",
        description: "Get detailed budget, timeline, and health status for a single project.",
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string", description: "UUID of the project" } },
            required: ["projectId"],
            additionalProperties: false,
        },
    },
    {
        name: "create_project",
        description: "Create a new project.",
        input_schema: {
            type: "object",
            properties: {
                name: { type: "string" },
                clientName: { type: "string" },
                originalContractValue: { type: "number" },
                originalStartDate: { type: "string", description: "ISO 8601 date, YYYY-MM-DD" },
                originalEndDate: { type: "string", description: "ISO 8601 date, YYYY-MM-DD" },
                costPerHourRate: { type: "number", description: "Overrides the company default cost/hour for this project" },
            },
            required: ["name", "clientName"],
            additionalProperties: false,
        },
    },
    {
        name: "list_tasks",
        description: "List all tasks (including subtasks) for a project.",
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" } },
            required: ["projectId"],
            additionalProperties: false,
        },
    },
    {
        name: "create_task",
        description: "Create a task or subtask on a project.",
        input_schema: {
            type: "object",
            properties: {
                projectId: { type: "string" },
                name: { type: "string" },
                parentTaskId: { type: "string", description: "Set to make this a subtask" },
                assignedUserId: { type: "string" },
                startDate: { type: "string", description: "ISO 8601 date" },
                endDate: { type: "string", description: "ISO 8601 date" },
                completionPercent: { type: "number" },
                sortOrder: { type: "number" },
            },
            required: ["projectId", "name"],
            additionalProperties: false,
        },
    },
    {
        name: "update_task",
        description: "Update fields on an existing task. Only send the fields you want to change.",
        input_schema: {
            type: "object",
            properties: {
                projectId: { type: "string" },
                taskId: { type: "string" },
                name: { type: "string" },
                parentTaskId: { type: "string" },
                assignedUserId: { type: "string" },
                startDate: { type: "string" },
                endDate: { type: "string" },
                completionPercent: { type: "number" },
                sortOrder: { type: "number" },
            },
            required: ["projectId", "taskId"],
            additionalProperties: false,
        },
    },
    {
        name: "delete_task",
        description: "Permanently delete a task. Fails if the task has subtasks.",
        sensitive: true,
        previewDescription: (input) => `This will permanently delete task ${input.taskId}. It will fail if the task has subtasks.`,
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" }, taskId: { type: "string" }, ...MODE_PROPERTY },
            required: ["projectId", "taskId", "mode"],
            additionalProperties: false,
        },
    },
    {
        name: "list_invoices",
        description: "List invoices (incoming bills or outgoing client invoices) for a project.",
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" } },
            required: ["projectId"],
            additionalProperties: false,
        },
    },
    {
        name: "create_invoice",
        description: "Record an invoice against a project. Does not support file attachments — use the app UI to upload a PDF/image, or parse_invoice_file to extract one first.",
        sensitive: true,
        previewDescription: (input) => `This will record a new ${input.type} invoice for ${input.vendorOrClientName} totalling ${input.totalAmount} on project ${input.projectId}.`,
        input_schema: {
            type: "object",
            properties: {
                projectId: { type: "string" },
                type: { type: "string", enum: ["incoming", "outgoing"] },
                vendorOrClientName: { type: "string" },
                totalAmount: { type: "number" },
                invoiceNumber: { type: "string" },
                date: { type: "string", description: "ISO 8601 date" },
                lineItems: {
                    type: "array",
                    items: {
                        type: "object",
                        properties: { description: { type: "string" }, amount: { type: "number" } },
                        required: ["description", "amount"],
                    },
                },
                subtotal: { type: "number" },
                vatPercent: { type: "number" },
                vatAmount: { type: "number" },
                paymentTerms: { type: "string" },
                ...MODE_PROPERTY,
            },
            required: ["projectId", "type", "vendorOrClientName", "totalAmount", "mode"],
            additionalProperties: false,
        },
    },
    {
        name: "get_dashboard",
        description: "Get company-wide KPIs: active project count, total budget/spend, cash position, and per-project health.",
        input_schema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
        name: "list_users",
        description: "List all users in the company (admin).",
        input_schema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
        name: "invite_user",
        description: "Invite a new user by email. Sends them a verification email with a temporary password.",
        sensitive: true,
        previewDescription: (input) => `This will create an account for ${input.email} (${input.displayName}) and email them an invite.`,
        input_schema: {
            type: "object",
            properties: {
                email: { type: "string" },
                displayName: { type: "string" },
                roleId: { type: "string" },
                ...MODE_PROPERTY,
            },
            required: ["email", "displayName", "roleId", "mode"],
            additionalProperties: false,
        },
    },
    {
        name: "set_user_status",
        description: "Activate or deactivate a user.",
        input_schema: {
            type: "object",
            properties: {
                userId: { type: "string" },
                status: { type: "string", enum: ["active", "inactive"] },
            },
            required: ["userId", "status"],
            additionalProperties: false,
        },
    },
    {
        name: "list_roles",
        description: "List all roles and their permissions for the company.",
        input_schema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
        name: "create_role",
        description: "Create a new permissions role.",
        sensitive: true,
        previewDescription: (input) => `This will create a new role named "${input.name}" with the given permissions.`,
        input_schema: {
            type: "object",
            properties: {
                name: { type: "string" },
                permissions: { type: "object", description: "Map of section name to { view, viewAll, create, edit, delete } booleans" },
                ...MODE_PROPERTY,
            },
            required: ["name", "permissions", "mode"],
            additionalProperties: false,
        },
    },
    {
        name: "update_role",
        description: "Update an existing role's name or permissions.",
        sensitive: true,
        previewDescription: (input) => `This will overwrite role ${input.roleId}'s name/permissions.`,
        input_schema: {
            type: "object",
            properties: {
                roleId: { type: "string" },
                name: { type: "string" },
                permissions: { type: "object" },
                ...MODE_PROPERTY,
            },
            required: ["roleId", "name", "permissions", "mode"],
            additionalProperties: false,
        },
    },
    {
        name: "get_company_settings",
        description: "Get company name, logo, default currency, and default cost/hour rate.",
        input_schema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
        name: "update_company_settings",
        description: "Update company name, default currency, or default cost/hour rate.",
        sensitive: true,
        previewDescription: (input) => `This will update company settings: name="${input.name}", currency=${input.defaultCurrency ?? "unchanged"}, defaultCostPerHour=${input.defaultCostPerHour ?? "unchanged"}.`,
        input_schema: {
            type: "object",
            properties: {
                name: { type: "string" },
                defaultCurrency: { type: "string" },
                defaultCostPerHour: { type: "number" },
                ...MODE_PROPERTY,
            },
            required: ["name", "mode"],
            additionalProperties: false,
        },
    },
];

export const HANDLERS: Record<string, ToolHandler> = {
    async list_projects(session) {
        const { companyId, uid, permissions } = session;
        const canView = permissions?.projects?.view === true;
        const canViewAll = permissions?.projects?.viewAll === true;
        if (!canView && !canViewAll) return { projects: [], note: "User lacks projects view permission" };

        let q = `
            SELECT p.id, p.name, p.client_name as "clientName", p.status,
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
        const params: any[] = [companyId];
        if (!canViewAll) {
            q += ` AND EXISTS (SELECT 1 FROM project_assignments pa WHERE pa.project_id = p.id AND pa.user_id = $2)`;
            params.push(uid);
        }
        q += ` ORDER BY p.created_at DESC`;

        const result = await query(q, params);
        const projects = result.rows.map((r) => {
            const revisedVal = parseFloat(r.revisedContractValue) || parseFloat(r.originalContractValue) || 0;
            const spent = parseFloat(r.totalSpent) || 0;
            const budgetSpentPercent = revisedVal > 0 ? Math.min(100, (spent / revisedVal) * 100) : 0;
            return { ...r, budgetSpentPercent: Math.round(budgetSpentPercent) };
        });
        return { projects };
    },

    async get_project_summary(session, input) {
        const { companyId } = session;
        const result = await query(
            `SELECT p.id, p.name, p.client_name as "clientName", p.status,
                p.original_contract_value as "originalContractValue",
                p.revised_contract_value as "revisedContractValue",
                p.original_start_date as "originalStartDate",
                p.original_end_date as "originalEndDate",
                p.revised_end_date as "revisedEndDate",
                p.cost_per_hour_rate as "costPerHourRate",
                (SELECT COALESCE(SUM(amount), 0) FROM (
                    SELECT (jsonb_array_elements(line_items)->>'amount')::decimal as amount
                    FROM invoices WHERE project_id = p.id AND type='incoming'
                ) sub) as "invoiceCosts",
                (SELECT COALESCE(SUM(cost), 0) FROM manhours WHERE project_id = p.id) as "laborCosts",
                (SELECT COALESCE(AVG(completion_percent), 0) FROM tasks WHERE project_id = p.id AND parent_task_id IS NULL) as "taskCompletionPercent"
             FROM projects p WHERE p.id = $1 AND p.company_id = $2`,
            [input.projectId, companyId]
        );
        if (result.rows.length === 0) return { error: "Project not found" };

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
            if (end > start) timelinePercent = Math.max(0, Math.min(100, ((today - start) / (end - start)) * 100));
        }

        let bgHealthStatus = "green";
        if (budgetSpentPercent > timelinePercent + 10) bgHealthStatus = "red";
        else if (budgetSpentPercent > timelinePercent) bgHealthStatus = "amber";

        return {
            project: {
                ...project,
                invoiceCosts, laborCosts, totalExpenses, remainingBudget,
                budgetSpentPercent, timelinePercent, bgHealthStatus,
                taskCompletionPercent: Math.round(parseFloat(project.taskCompletionPercent) || 0),
            },
        };
    },

    async create_project(session, input) {
        requirePermission(session, "projects", "create");
        if (!input.name || !input.clientName) throw new Error("name and clientName are required");

        const result = await query(
            `INSERT INTO projects (
                id, company_id, name, client_name, status,
                original_contract_value, revised_contract_value,
                original_start_date, original_end_date, revised_end_date,
                cost_per_hour_rate
            ) VALUES (gen_random_uuid(), $1, $2, $3, 'active', $4, $5, $6, $7, $8, $9)
            RETURNING id, name, client_name as "clientName", status`,
            [
                session.companyId, input.name, input.clientName,
                input.originalContractValue || 0, input.originalContractValue || 0,
                input.originalStartDate || null, input.originalEndDate || null, input.originalEndDate || null,
                input.costPerHourRate || null,
            ]
        );
        return { project: result.rows[0] };
    },

    async list_tasks(session, input) {
        const result = await query(
            `SELECT id, parent_task_id as "parentTaskId", name, assigned_user_id as "assignedUserId",
                start_date as "startDate", end_date as "endDate",
                completion_percent as "completionPercent", sort_order as "sortOrder"
             FROM tasks WHERE project_id = $1 AND company_id = $2
             ORDER BY sort_order ASC, created_at ASC`,
            [input.projectId, session.companyId]
        );
        return { tasks: result.rows };
    },

    async create_task(session, input) {
        if (!input.name) throw new Error("name is required");
        const result = await query(
            `INSERT INTO tasks (
                id, company_id, project_id, parent_task_id, name, assigned_user_id,
                start_date, end_date, completion_percent, sort_order
            ) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, parent_task_id as "parentTaskId", name, assigned_user_id as "assignedUserId",
                start_date as "startDate", end_date as "endDate",
                completion_percent as "completionPercent", sort_order as "sortOrder"`,
            [
                session.companyId, input.projectId, input.parentTaskId || null,
                input.name, input.assignedUserId || null, input.startDate || null, input.endDate || null,
                input.completionPercent || 0, input.sortOrder || 0,
            ]
        );
        return { task: result.rows[0] };
    },

    async update_task(session, input) {
        const allowedFields = ["name", "parentTaskId", "assignedUserId", "startDate", "endDate", "completionPercent", "sortOrder"];
        const dbColumns: Record<string, string> = {
            parentTaskId: "parent_task_id", assignedUserId: "assigned_user_id",
            startDate: "start_date", endDate: "end_date",
            completionPercent: "completion_percent", sortOrder: "sort_order",
        };

        const updateFields: string[] = [];
        const values: any[] = [];
        let i = 1;
        for (const field of allowedFields) {
            if (input[field] !== undefined) {
                updateFields.push(`${dbColumns[field] ?? field} = $${i}`);
                values.push(input[field] === "" ? null : input[field]);
                i++;
            }
        }
        if (updateFields.length === 0) throw new Error("No valid fields to update");
        updateFields.push("updated_at = NOW()");

        values.push(input.taskId, input.projectId, session.companyId);
        const result = await query(
            `UPDATE tasks SET ${updateFields.join(", ")}
             WHERE id = $${i} AND project_id = $${i + 1} AND company_id = $${i + 2}
             RETURNING id, parent_task_id as "parentTaskId", name, assigned_user_id as "assignedUserId",
                start_date as "startDate", end_date as "endDate",
                completion_percent as "completionPercent", sort_order as "sortOrder"`,
            values
        );
        if (result.rowCount === 0) return { error: "Task not found" };
        return { task: result.rows[0] };
    },

    async delete_task(session, input) {
        return withConfirmation(TOOLS.find((t) => t.name === "delete_task")!, input, async () => {
            try {
                const result = await query(
                    `DELETE FROM tasks WHERE id = $1 AND project_id = $2 AND company_id = $3`,
                    [input.taskId, input.projectId, session.companyId]
                );
                if (result.rowCount === 0) return { error: "Task not found" };
                return { success: true };
            } catch (err: any) {
                if (err.code === "23503") return { error: "Cannot delete task with subtasks" };
                throw err;
            }
        });
    },

    async list_invoices(session, input) {
        requirePermission(session, "invoices", "view");
        const result = await query(
            `SELECT id, type, invoice_number as "invoiceNumber", date, vendor_or_client_name as "vendorOrClientName",
                description, line_items as "lineItems", subtotal, vat_percent as "vatPercent",
                vat_amount as "vatAmount", total_amount as "totalAmount", payment_terms as "paymentTerms",
                is_paid as "isPaid", file_url as "fileUrl", extracted_by_ai as "extractedByAi", created_at as "createdAt"
             FROM invoices WHERE project_id = $1 AND company_id = $2
             ORDER BY date DESC NULLS LAST, created_at DESC`,
            [input.projectId, session.companyId]
        );
        return { invoices: result.rows };
    },

    async create_invoice(session, input) {
        const tool = TOOLS.find((t) => t.name === "create_invoice")!;
        return withConfirmation(tool, input, async () => {
            requirePermission(session, "invoices", "create");
            if (input.type !== "incoming" && input.type !== "outgoing") throw new Error("type must be 'incoming' or 'outgoing'");
            if (!input.vendorOrClientName || !input.totalAmount) throw new Error("vendorOrClientName and totalAmount are required");

            const result = await query(
                `INSERT INTO invoices (
                    id, company_id, project_id, type, invoice_number, date, vendor_or_client_name,
                    line_items, subtotal, vat_percent, vat_amount, total_amount, payment_terms,
                    file_url, extracted_by_ai
                ) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NULL, FALSE)
                RETURNING id, type, invoice_number as "invoiceNumber", date, vendor_or_client_name as "vendorOrClientName",
                    total_amount as "totalAmount", is_paid as "isPaid"`,
                [
                    session.companyId, input.projectId, input.type, input.invoiceNumber || null, input.date || null,
                    input.vendorOrClientName, JSON.stringify(input.lineItems || []), input.subtotal || null,
                    input.vatPercent || null, input.vatAmount || null, input.totalAmount, input.paymentTerms || null,
                ]
            );
            return { invoice: result.rows[0] };
        });
    },

    async get_dashboard(session) {
        const { companyId, uid, permissions } = session;
        const canViewAll = permissions?.dashboard?.viewAll === true;

        let activeProjectsQuery = `
            SELECT p.id, p.name, p.client_name as "clientName", p.status,
                p.original_contract_value as "originalContractValue",
                p.revised_contract_value as "revisedContractValue",
                p.original_start_date as "originalStartDate",
                p.original_end_date as "originalEndDate",
                p.revised_end_date as "revisedEndDate",
                (SELECT COALESCE(SUM(amount), 0) FROM (
                    SELECT (jsonb_array_elements(line_items)->>'amount')::decimal as amount
                    FROM invoices WHERE project_id = p.id AND type='incoming'
                ) sub) + (SELECT COALESCE(SUM(cost), 0) FROM manhours WHERE project_id = p.id) as "totalSpent",
                (SELECT COALESCE(AVG(completion_percent), 0) FROM tasks WHERE project_id = p.id AND parent_task_id IS NULL) as "taskCompletionPercent"
            FROM projects p WHERE p.company_id = $1 AND p.status = 'active'
        `;
        const params: any[] = [companyId];
        if (!canViewAll) {
            activeProjectsQuery += ` AND EXISTS (SELECT 1 FROM project_assignments pa WHERE pa.project_id = p.id AND pa.user_id = $2)`;
            params.push(uid);
        }
        activeProjectsQuery += ` ORDER BY p.created_at DESC`;

        const projectsResult = await query(activeProjectsQuery, params);
        const activeProjects = projectsResult.rows.map((r) => {
            const revisedVal = parseFloat(r.revisedContractValue) || parseFloat(r.originalContractValue) || 0;
            const spent = parseFloat(r.totalSpent) || 0;
            const budgetSpentPercent = revisedVal > 0 ? Math.min(100, (spent / revisedVal) * 100) : 0;

            let timelinePercent = 0;
            if (r.originalStartDate && r.revisedEndDate) {
                const start = new Date(r.originalStartDate).getTime();
                const end = new Date(r.revisedEndDate).getTime();
                const today = Date.now();
                if (end > start) timelinePercent = Math.max(0, Math.min(100, ((today - start) / (end - start)) * 100));
            }

            let bgHealthStatus = "green";
            if (budgetSpentPercent > timelinePercent + 10) bgHealthStatus = "red";
            else if (budgetSpentPercent > timelinePercent) bgHealthStatus = "amber";

            return {
                ...r,
                budgetSpentPercent: Math.round(budgetSpentPercent),
                timelinePercent: Math.round(timelinePercent),
                taskCompletionPercent: Math.round(parseFloat(r.taskCompletionPercent)),
                bgHealthStatus,
            };
        });

        let totalBudget = 0;
        let totalSpent = 0;
        activeProjects.forEach((p) => {
            totalBudget += parseFloat(p.revisedContractValue) || parseFloat(p.originalContractValue) || 0;
            totalSpent += parseFloat(p.totalSpent) || 0;
        });

        let cashPositionQuery = `
            SELECT COALESCE(SUM(CASE WHEN type = 'outgoing' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0) -
                   COALESCE(SUM(CASE WHEN type = 'incoming' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0) as "cashPosition"
            FROM invoices WHERE company_id = $1
        `;
        const cashParams: any[] = [companyId];
        if (!canViewAll) {
            cashPositionQuery = `
                SELECT COALESCE(SUM(CASE WHEN type = 'outgoing' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0) -
                       COALESCE(SUM(CASE WHEN type = 'incoming' AND is_paid = FALSE THEN total_amount ELSE 0 END), 0) as "cashPosition"
                FROM invoices WHERE company_id = $1 AND project_id IN (
                    SELECT project_id FROM project_assignments WHERE user_id = $2
                )
            `;
            cashParams.push(uid);
        }
        const cashResult = await query(cashPositionQuery, cashParams);
        const cashPosition = parseFloat(cashResult.rows[0]?.cashPosition) || 0;

        return {
            dashboard: {
                totalActiveProjects: activeProjects.length,
                totalBudget, totalSpent, cashPosition, activeProjects,
            },
        };
    },

    async list_users(session) {
        requirePermission(session, "admin", "view");
        const result = await query(
            `SELECT id, email, display_name as "displayName", role_id as "roleId", status,
                email_verified as "emailVerified", created_at as "createdAt"
             FROM users WHERE company_id = $1 ORDER BY created_at ASC`,
            [session.companyId]
        );
        return { users: result.rows };
    },

    async invite_user(session, input) {
        const tool = TOOLS.find((t) => t.name === "invite_user")!;
        return withConfirmation(tool, input, async () => {
            requirePermission(session, "admin", "edit");
            if (!input.email || !input.displayName || !input.roleId) throw new Error("email, displayName, and roleId are required");

            const existing = await query("SELECT id FROM users WHERE email = $1", [input.email.toLowerCase()]);
            if (existing.rows.length > 0) throw new Error("A user with this email already exists");

            const roleCheck = await query("SELECT id FROM roles WHERE id = $1 AND company_id = $2", [input.roleId, session.companyId]);
            if (roleCheck.rows.length === 0) throw new Error("Invalid role");

            const tempPassword = randomBytes(9).toString("base64url");
            const passwordHash = await hashPassword(tempPassword);
            const verificationToken = randomBytes(32).toString("hex");
            const verificationExpires = new Date(Date.now() + 1000 * 60 * 60 * 24);

            const result = await query(
                `INSERT INTO users (
                    company_id, role_id, email, password_hash, display_name,
                    status, email_verified, email_verification_token, email_verification_expires
                ) VALUES ($1, $2, $3, $4, $5, 'active', FALSE, $6, $7) RETURNING id`,
                [session.companyId, input.roleId, input.email.toLowerCase(), passwordHash, input.displayName, verificationToken, verificationExpires]
            );

            const appUrl = process.env.APP_URL || "http://localhost:3000";
            const verifyLink = `${appUrl}/api/auth/verify-email?token=${verificationToken}`;
            await sendMail(
                input.email,
                "You've been invited to ODM Projects",
                `${verificationEmailHtml(verifyLink)}<p>Your temporary password is: <b>${tempPassword}</b></p>`
            );

            return { success: true, id: result.rows[0].id };
        });
    },

    async set_user_status(session, input) {
        requirePermission(session, "admin", "edit");
        if (input.status !== "active" && input.status !== "inactive") throw new Error("status must be 'active' or 'inactive'");
        const result = await query(
            "UPDATE users SET status = $1 WHERE id = $2 AND company_id = $3 RETURNING id",
            [input.status, input.userId, session.companyId]
        );
        if (result.rowCount === 0) return { error: "User not found" };
        return { success: true };
    },

    async list_roles(session) {
        requirePermission(session, "admin", "view");
        const result = await query(
            `SELECT id, name, permissions, created_at as "createdAt" FROM roles WHERE company_id = $1 ORDER BY created_at ASC`,
            [session.companyId]
        );
        return { roles: result.rows };
    },

    async create_role(session, input) {
        const tool = TOOLS.find((t) => t.name === "create_role")!;
        return withConfirmation(tool, input, async () => {
            requirePermission(session, "admin", "edit");
            if (!input.name || !input.permissions) throw new Error("name and permissions are required");
            const result = await query(
                `INSERT INTO roles (company_id, name, permissions) VALUES ($1, $2, $3)
                 RETURNING id, name, permissions, created_at as "createdAt"`,
                [session.companyId, input.name, JSON.stringify(input.permissions)]
            );
            return { role: result.rows[0] };
        });
    },

    async update_role(session, input) {
        const tool = TOOLS.find((t) => t.name === "update_role")!;
        return withConfirmation(tool, input, async () => {
            requirePermission(session, "admin", "edit");
            if (!input.roleId || !input.name || !input.permissions) throw new Error("roleId, name, and permissions are required");
            const result = await query(
                `UPDATE roles SET name = $1, permissions = $2 WHERE id = $3 AND company_id = $4
                 RETURNING id, name, permissions, created_at as "createdAt"`,
                [input.name, JSON.stringify(input.permissions), input.roleId, session.companyId]
            );
            if (result.rowCount === 0) return { error: "Role not found" };
            return { role: result.rows[0] };
        });
    },

    async get_company_settings(session) {
        requirePermission(session, "settings", "view");
        const result = await query(
            `SELECT name, logo_url as "logoUrl", default_currency as "defaultCurrency",
                default_cost_per_hour as "defaultCostPerHour"
             FROM companies WHERE id = $1`,
            [session.companyId]
        );
        if (result.rows.length === 0) return { error: "Company not found" };
        return { company: result.rows[0] };
    },

    async update_company_settings(session, input) {
        const tool = TOOLS.find((t) => t.name === "update_company_settings")!;
        return withConfirmation(tool, input, async () => {
            requirePermission(session, "settings", "edit");
            if (!input.name) throw new Error("name is required");
            const result = await query(
                `UPDATE companies SET name = $1, default_currency = $2, default_cost_per_hour = $3, updated_at = NOW()
                 WHERE id = $4
                 RETURNING name, logo_url as "logoUrl", default_currency as "defaultCurrency", default_cost_per_hour as "defaultCostPerHour"`,
                [input.name, input.defaultCurrency || "AED", input.defaultCostPerHour || 0, session.companyId]
            );
            return { company: result.rows[0] };
        });
    },
};
