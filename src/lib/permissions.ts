import type { Permissions } from "@/types";

export const PERMISSION_SECTIONS = [
    "dashboard", "projects", "tasks", "invoices", "manhours",
    "revisions", "files", "team", "settings", "admin",
] as const;

export function fullPermissions(): Permissions {
    return PERMISSION_SECTIONS.reduce((acc, section) => {
        acc[section] = { view: true, viewAll: true, create: true, edit: true, delete: true };
        return acc;
    }, {} as Permissions);
}
