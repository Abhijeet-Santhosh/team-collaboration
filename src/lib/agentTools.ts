import { unlink } from "fs/promises";
import path from "path";
import { query, getClient } from "./postgres";
import { sendMail } from "./mailer";
import type { SessionUser } from "./auth";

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
        name: "update_project_status",
        description: "Mark a project active or inactive.",
        input_schema: {
            type: "object",
            properties: {
                projectId: { type: "string" },
                status: { type: "string", enum: ["active", "inactive"] },
            },
            required: ["projectId", "status"],
            additionalProperties: false,
        },
    },
    {
        name: "delete_project",
        description: "Permanently delete a project and everything under it: tasks, invoices, man hours, revisions, and team assignments.",
        sensitive: true,
        previewDescription: (input) => `This will permanently delete project ${input.projectId} along with all of its tasks, invoices, man hours, revisions, and team assignments. This cannot be undone.`,
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" }, ...MODE_PROPERTY },
            required: ["projectId", "mode"],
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
        name: "list_files",
        description: "List files and folders in a project (flat list — use parentId/isFolder on each row to work out the tree). Does not support uploading new files; that's UI-only.",
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" } },
            required: ["projectId"],
            additionalProperties: false,
        },
    },
    {
        name: "create_folder",
        description: "Create a folder in a project's Files section.",
        input_schema: {
            type: "object",
            properties: {
                projectId: { type: "string" },
                name: { type: "string" },
                parentId: { type: "string", description: "Folder id to nest inside; omit for the project root" },
            },
            required: ["projectId", "name"],
            additionalProperties: false,
        },
    },
    {
        name: "move_file",
        description: "Move a file or folder to a different folder, or back to the project root.",
        input_schema: {
            type: "object",
            properties: {
                projectId: { type: "string" },
                fileId: { type: "string" },
                destinationId: { type: ["string", "null"], description: "Destination folder id, or null to move to the project root" },
            },
            required: ["projectId", "fileId", "destinationId"],
            additionalProperties: false,
        },
    },
    {
        name: "delete_file",
        description: "Permanently delete a file, or a folder and everything inside it.",
        sensitive: true,
        previewDescription: (input) => `This will permanently delete file/folder ${input.fileId}. If it's a folder, everything inside it goes too. This cannot be undone.`,
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" }, fileId: { type: "string" }, ...MODE_PROPERTY },
            required: ["projectId", "fileId", "mode"],
            additionalProperties: false,
        },
    },
    {
        name: "list_team",
        description: "List a project's team: both app users and external contacts (people without app accounts).",
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" } },
            required: ["projectId"],
            additionalProperties: false,
        },
    },
    {
        name: "add_team_member",
        description: "Add someone to a project's team. Pass userId to add an existing app user, or externalName (plus optional externalEmail/externalTitle) to add someone who isn't an app user.",
        input_schema: {
            type: "object",
            properties: {
                projectId: { type: "string" },
                userId: { type: "string" },
                externalName: { type: "string" },
                externalEmail: { type: "string" },
                externalTitle: { type: "string", description: "e.g. job title or company, for external contacts" },
            },
            required: ["projectId"],
            additionalProperties: false,
        },
    },
    {
        name: "remove_team_member",
        description: "Remove someone (app user or external contact) from a project's team.",
        input_schema: {
            type: "object",
            properties: { projectId: { type: "string" }, assignmentId: { type: "string" } },
            required: ["projectId", "assignmentId"],
            additionalProperties: false,
        },
    },
    {
        name: "get_dashboard",
        description: "Get company-wide KPIs: active project count, budget/spend (split into invoice vs labor costs), cash position, per-project health, task status breakdown (todo/in progress/done + overdue count), tasks needing attention (overdue and soon-due), and man hours (total + by project).",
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

    async update_project_status(session, input) {
        requirePermission(session, "projects", "edit");
        if (input.status !== "active" && input.status !== "inactive") throw new Error("status must be 'active' or 'inactive'");
        const result = await query(
            `UPDATE projects SET status = $1, updated_at = NOW() WHERE id = $2 AND company_id = $3 RETURNING id, status`,
            [input.status, input.projectId, session.companyId]
        );
        if (result.rowCount === 0) return { error: "Project not found" };
        return { project: result.rows[0] };
    },

    async delete_project(session, input) {
        const tool = TOOLS.find((t) => t.name === "delete_project")!;
        return withConfirmation(tool, input, async () => {
            requirePermission(session, "projects", "delete");
            const { companyId } = session;
            const client = await getClient();
            try {
                await client.query("BEGIN");
                await client.query(`DELETE FROM tasks WHERE project_id = $1 AND company_id = $2`, [input.projectId, companyId]);
                await client.query(`DELETE FROM invoices WHERE project_id = $1 AND company_id = $2`, [input.projectId, companyId]);
                await client.query(`DELETE FROM manhours WHERE project_id = $1 AND company_id = $2`, [input.projectId, companyId]);
                await client.query(`DELETE FROM revisions WHERE project_id = $1 AND company_id = $2`, [input.projectId, companyId]);
                await client.query(`DELETE FROM project_assignments WHERE project_id = $1 AND company_id = $2`, [input.projectId, companyId]);
                const result = await client.query(
                    `DELETE FROM projects WHERE id = $1 AND company_id = $2 RETURNING id`,
                    [input.projectId, companyId]
                );
                if (result.rowCount === 0) {
                    await client.query("ROLLBACK");
                    return { error: "Project not found" };
                }
                await client.query("COMMIT");
                return { success: true };
            } catch (err) {
                await client.query("ROLLBACK");
                throw err;
            } finally {
                client.release();
            }
        });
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

    async list_files(session, input) {
        requirePermission(session, "files", "view");
        const result = await query(
            `SELECT f.id, f.parent_id as "parentId", f.is_folder as "isFolder", f.name,
                f.file_url as "fileUrl", f.file_type as "fileType", f.file_size as "fileSize",
                f.created_at as "createdAt", u.display_name as "uploadedByName"
             FROM project_files f
             LEFT JOIN users u ON u.id = f.uploaded_by
             WHERE f.project_id = $1 AND f.company_id = $2
             ORDER BY f.is_folder DESC, f.name ASC`,
            [input.projectId, session.companyId]
        );
        return { files: result.rows };
    },

    async create_folder(session, input) {
        requirePermission(session, "files", "create");
        if (!input.name) throw new Error("name is required");

        let parentFolderId: string | null = null;
        if (input.parentId) {
            const parentCheck = await query(
                `SELECT id FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3 AND is_folder = TRUE`,
                [input.parentId, input.projectId, session.companyId]
            );
            if (parentCheck.rows.length === 0) throw new Error("Parent folder not found");
            parentFolderId = input.parentId;
        }

        const result = await query(
            `INSERT INTO project_files (id, company_id, project_id, parent_id, is_folder, name, uploaded_by)
             VALUES (gen_random_uuid(), $1, $2, $3, TRUE, $4, $5)
             RETURNING id, parent_id as "parentId", is_folder as "isFolder", name, created_at as "createdAt"`,
            [session.companyId, input.projectId, parentFolderId, input.name.trim(), session.uid]
        );
        return { folder: result.rows[0] };
    },

    async move_file(session, input) {
        requirePermission(session, "files", "edit");
        const { companyId } = session;
        const destinationId: string | null = input.destinationId || null;

        if (destinationId === input.fileId) throw new Error("A folder can't be moved into itself");

        if (destinationId) {
            const destCheck = await query(
                `SELECT id FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3 AND is_folder = TRUE`,
                [destinationId, input.projectId, companyId]
            );
            if (destCheck.rows.length === 0) throw new Error("Destination folder not found");

            const subtree = await query(
                `WITH RECURSIVE subtree AS (
                    SELECT id FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3
                    UNION ALL
                    SELECT pf.id FROM project_files pf INNER JOIN subtree s ON pf.parent_id = s.id
                )
                SELECT id FROM subtree WHERE id = $4`,
                [input.fileId, input.projectId, companyId, destinationId]
            );
            if (subtree.rows.length > 0) throw new Error("Can't move a folder into its own subfolder");
        }

        const result = await query(
            `UPDATE project_files SET parent_id = $1 WHERE id = $2 AND project_id = $3 AND company_id = $4
             RETURNING id, name, parent_id as "parentId"`,
            [destinationId, input.fileId, input.projectId, companyId]
        );
        if (result.rowCount === 0) return { error: "File or folder not found" };
        return { file: result.rows[0] };
    },

    async delete_file(session, input) {
        const tool = TOOLS.find((t) => t.name === "delete_file")!;
        return withConfirmation(tool, input, async () => {
            requirePermission(session, "files", "delete");
            const { companyId } = session;

            const subtreeResult = await query(
                `WITH RECURSIVE subtree AS (
                    SELECT id, file_url, is_folder FROM project_files WHERE id = $1 AND project_id = $2 AND company_id = $3
                    UNION ALL
                    SELECT pf.id, pf.file_url, pf.is_folder FROM project_files pf
                    INNER JOIN subtree s ON pf.parent_id = s.id
                )
                SELECT id, file_url as "fileUrl", is_folder as "isFolder" FROM subtree`,
                [input.fileId, input.projectId, companyId]
            );
            if (subtreeResult.rows.length === 0) return { error: "Not found" };

            const ids = subtreeResult.rows.map((r) => r.id);
            const fileUrls = subtreeResult.rows.filter((r) => !r.isFolder && r.fileUrl).map((r) => r.fileUrl as string);

            await query(`DELETE FROM project_files WHERE id = ANY($1::uuid[]) AND company_id = $2`, [ids, companyId]);
            await Promise.all(fileUrls.map((url) => unlink(path.join(process.cwd(), "public", url)).catch(() => {})));

            return { success: true };
        });
    },

    async list_team(session, input) {
        requirePermission(session, "team", "view");
        const result = await query(
            `SELECT pa.id, pa.is_external as "isExternal", pa.user_id as "userId",
                COALESCE(u.display_name, pa.external_name) as name,
                COALESCE(u.email, pa.external_email) as email,
                pa.external_title as "title", pa.created_at as "createdAt"
             FROM project_assignments pa
             LEFT JOIN users u ON u.id = pa.user_id
             WHERE pa.project_id = $1 AND pa.company_id = $2
             ORDER BY pa.is_external ASC, name ASC`,
            [input.projectId, session.companyId]
        );
        return { team: result.rows };
    },

    async add_team_member(session, input) {
        requirePermission(session, "team", "create");
        const { companyId } = session;

        if (input.userId) {
            const userCheck = await query(`SELECT id, display_name as name, email FROM users WHERE id = $1 AND company_id = $2`, [input.userId, companyId]);
            if (userCheck.rows.length === 0) throw new Error("User not found");

            const existing = await query(`SELECT id FROM project_assignments WHERE project_id = $1 AND user_id = $2`, [input.projectId, input.userId]);
            if (existing.rows.length > 0) throw new Error("This user is already on the team");

            const result = await query(
                `INSERT INTO project_assignments (id, company_id, project_id, user_id, is_external)
                 VALUES (gen_random_uuid(), $1, $2, $3, FALSE)
                 RETURNING id, is_external as "isExternal", user_id as "userId", created_at as "createdAt"`,
                [companyId, input.projectId, input.userId]
            );
            return { member: { ...result.rows[0], name: userCheck.rows[0].name, email: userCheck.rows[0].email, title: null } };
        }

        if (input.externalName) {
            const result = await query(
                `INSERT INTO project_assignments (id, company_id, project_id, is_external, external_name, external_email, external_title)
                 VALUES (gen_random_uuid(), $1, $2, TRUE, $3, $4, $5)
                 RETURNING id, is_external as "isExternal", user_id as "userId",
                           external_name as name, external_email as email, external_title as "title", created_at as "createdAt"`,
                [companyId, input.projectId, input.externalName.trim(), input.externalEmail || null, input.externalTitle || null]
            );
            return { member: result.rows[0] };
        }

        throw new Error("Provide either userId or externalName");
    },

    async remove_team_member(session, input) {
        requirePermission(session, "team", "delete");
        const result = await query(
            `DELETE FROM project_assignments WHERE id = $1 AND project_id = $2 AND company_id = $3`,
            [input.assignmentId, input.projectId, session.companyId]
        );
        if (result.rowCount === 0) return { error: "Not found" };
        return { success: true };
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
                ) sub) as "invoiceCosts",
                (SELECT COALESCE(SUM(cost), 0) FROM manhours WHERE project_id = p.id) as "laborCosts",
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
                if (end > start) timelinePercent = Math.max(0, Math.min(100, ((today - start) / (end - start)) * 100));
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
                bgHealthStatus,
            };
        });

        let totalBudget = 0;
        let totalSpent = 0;
        let totalInvoiceCosts = 0;
        let totalLaborCosts = 0;
        activeProjects.forEach((p) => {
            totalBudget += parseFloat(p.revisedContractValue) || parseFloat(p.originalContractValue) || 0;
            totalSpent += p.totalSpent;
            totalInvoiceCosts += p.invoiceCosts;
            totalLaborCosts += p.laborCosts;
        });

        const activeProjectIds: string[] = activeProjects.map((p) => p.id);

        type AttentionTask = {
            id: string; name: string; projectId: string; endDate: string;
            status: string; completionPercent: number; projectName: string; isOverdue: boolean;
        };
        type ManHoursByProject = { projectId: string; projectName: string; hours: number; cost: number };

        const taskStats = { todo: 0, inProgress: 0, done: 0, overdue: 0 };
        let attentionTasks: AttentionTask[] = [];
        const manHours: { totalHours: number; totalCost: number; byProject: ManHoursByProject[] } = { totalHours: 0, totalCost: 0, byProject: [] };

        if (activeProjectIds.length > 0) {
            const taskStatusResult = await query(
                `SELECT status, COUNT(*)::int as count FROM tasks
                 WHERE company_id = $1 AND project_id = ANY($2::uuid[]) GROUP BY status`,
                [companyId, activeProjectIds]
            );
            taskStatusResult.rows.forEach((r) => {
                if (r.status === "todo") taskStats.todo = r.count;
                else if (r.status === "in_progress") taskStats.inProgress = r.count;
                else if (r.status === "done") taskStats.done = r.count;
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
            const projectNameById = new Map(activeProjects.map((p) => [p.id, p.name]));
            attentionTasks = attentionResult.rows.map((t) => ({
                ...t,
                projectName: projectNameById.get(t.projectId) || "Unknown project",
                isOverdue: new Date(t.endDate).getTime() < new Date(new Date().toDateString()).getTime(),
            }));

            const manHoursResult = await query(
                `SELECT project_id as "projectId", COALESCE(SUM(hours_worked), 0) as hours, COALESCE(SUM(cost), 0) as cost
                 FROM manhours WHERE company_id = $1 AND project_id = ANY($2::uuid[]) GROUP BY project_id`,
                [companyId, activeProjectIds]
            );
            manHours.byProject = manHoursResult.rows
                .map((r) => ({
                    projectId: r.projectId,
                    projectName: projectNameById.get(r.projectId) || "Unknown project",
                    hours: parseFloat(r.hours) || 0,
                    cost: parseFloat(r.cost) || 0,
                }))
                .sort((a, b) => b.hours - a.hours);
            manHours.totalHours = manHours.byProject.reduce((sum, p) => sum + p.hours, 0);
            manHours.totalCost = manHours.byProject.reduce((sum, p) => sum + p.cost, 0);
        }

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
                totalBudget, totalSpent, totalInvoiceCosts, totalLaborCosts, cashPosition, activeProjects,
                taskStats, attentionTasks, manHours,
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

            // Pre-provision a profile row (no auth_user_id yet). When this person signs
            // up (or signs in with Google) using this same email, the on_auth_user_created
            // trigger links their new Supabase Auth identity to this row automatically.
            const result = await query(
                `INSERT INTO users (company_id, role_id, email, display_name, status, email_verified)
                 VALUES ($1, $2, $3, $4, 'active', FALSE) RETURNING id`,
                [session.companyId, input.roleId, input.email.toLowerCase(), input.displayName]
            );

            const appUrl = process.env.APP_URL || "http://localhost:3000";
            await sendMail(
                input.email,
                "You've been invited to ODM Projects",
                `<p>You've been invited to join a company workspace on ODM Projects.</p><p>Sign up at <a href="${appUrl}/signup">${appUrl}/signup</a> using this email address (or sign in with Google) to activate your account.</p>`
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
