export type ActionType = "view" | "create" | "edit" | "delete";

export type SectionPermissions = {
    view?: boolean;
    viewAll?: boolean;
    create?: boolean;
    edit?: boolean;
    delete?: boolean;
};

export type Permissions = {
    dashboard: SectionPermissions;
    projects: SectionPermissions;
    tasks: SectionPermissions;
    invoices: SectionPermissions;
    manhours: SectionPermissions;
    revisions: SectionPermissions;
    files: SectionPermissions;
    team: SectionPermissions;
    settings: SectionPermissions;
    admin: SectionPermissions;
};

export type Role = {
    id: string;
    name: string;
    permissions: Permissions;
    createdAt?: any;
};
