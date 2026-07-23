import ExcelJS from "exceljs";

export type TaskStatus = "todo" | "in_progress" | "done";
export const STATUS_VALUES: TaskStatus[] = ["todo", "in_progress", "done"];

export const SHEET_NAME = "Tasks";

// Column order for the template/export. Import matches by header name (case-insensitive),
// not position, so re-ordered or re-saved files still work.
export const COLUMNS = [
    { header: "Task Name", key: "name", width: 36 },
    { header: "Parent Task Name", key: "parentName", width: 30 },
    { header: "Status", key: "status", width: 16 },
    { header: "Start Date (YYYY-MM-DD)", key: "startDate", width: 22 },
    { header: "End Date (YYYY-MM-DD)", key: "endDate", width: 22 },
    { header: "Progress %", key: "progress", width: 14 },
] as const;

const HEADER_FILL: ExcelJS.Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0D1B3D" }, // brand-800
};

function styleHeaderRow(sheet: ExcelJS.Worksheet) {
    const headerRow = sheet.getRow(1);
    headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = HEADER_FILL;
        cell.alignment = { vertical: "middle" };
    });
    headerRow.height = 20;
    sheet.views = [{ state: "frozen", ySplit: 1 }];
}

export function buildTaskWorkbook(): { workbook: ExcelJS.Workbook; sheet: ExcelJS.Worksheet } {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(SHEET_NAME);
    sheet.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
    styleHeaderRow(sheet);
    return { workbook, sheet };
}

export function buildTemplateWorkbook(): ExcelJS.Workbook {
    const { workbook, sheet } = buildTaskWorkbook();

    sheet.addRow({
        name: "Example: Excavate foundation (delete this row)",
        parentName: "",
        status: "in_progress",
        startDate: "2026-08-01",
        endDate: "2026-08-10",
        progress: 40,
    });
    sheet.getRow(2).font = { italic: true, color: { argb: "FF94A3B8" } };

    // Dropdown validation on Status for a generous range of rows, so pasted/typed
    // values can't drift from the values the importer actually understands.
    const statusCol = sheet.getColumn("status").letter;
    for (let r = 2; r <= 500; r++) {
        sheet.getCell(`${statusCol}${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`"${STATUS_VALUES.join(",")}"`],
            showErrorMessage: true,
            errorStyle: "warning",
            errorTitle: "Invalid status",
            error: `Status should be one of: ${STATUS_VALUES.join(", ")}`,
        };
    }

    const progressCol = sheet.getColumn("progress").letter;
    for (let r = 2; r <= 500; r++) {
        sheet.getCell(`${progressCol}${r}`).dataValidation = {
            type: "whole",
            operator: "between",
            allowBlank: true,
            formulae: [0, 100],
            showErrorMessage: true,
            errorStyle: "warning",
            errorTitle: "Invalid progress",
            error: "Progress must be a whole number between 0 and 100",
        };
    }

    sheet.getCell("A1").note =
        "Fill in one row per task. Leave Parent Task Name blank for a top-level task, " +
        "or set it to the exact name of another row in this sheet to make it a sub task. " +
        "Delete the example row before importing.";

    return workbook;
}

export type ImportRow = {
    rowNumber: number;
    name: string;
    parentName: string;
    status: TaskStatus;
    startDate: string | null;
    endDate: string | null;
    progress: number;
};

export type ImportRowError = { rowNumber: number; message: string };

function excelDateToISO(value: unknown): string | null {
    if (value == null || value === "") return null;
    if (value instanceof Date) {
        const y = value.getFullYear();
        const m = String(value.getMonth() + 1).padStart(2, "0");
        const d = String(value.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }
    const str = String(value).trim();
    if (!str) return null;
    const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    const parsed = new Date(str);
    if (isNaN(parsed.getTime())) return null;
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, "0");
    const d = String(parsed.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function cellText(value: unknown): string {
    if (value == null) return "";
    if (typeof value === "object") {
        const obj = value as Record<string, unknown>;
        if ("text" in obj) return String(obj.text ?? "").trim();
        if ("result" in obj) return String(obj.result ?? "").trim();
    }
    return String(value).trim();
}

/**
 * Parses an uploaded .xlsx or .csv buffer into validated rows plus a list of
 * per-row problems. Bad rows are reported, not thrown — a typo in row 40
 * shouldn't block the other 39 good ones from importing.
 */
export async function parseTaskWorkbook(buffer: Buffer, isCsv: boolean): Promise<{ rows: ImportRow[]; errors: ImportRowError[] }> {
    const workbook = new ExcelJS.Workbook();
    if (isCsv) {
        const { Readable } = await import("stream");
        await workbook.csv.read(Readable.from(buffer.toString("utf-8")));
    } else {
        await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    }

    const sheet = workbook.worksheets[0];
    if (!sheet) return { rows: [], errors: [{ rowNumber: 0, message: "No sheet found in file" }] };

    // Map header text (lowercased) -> column index, so we're tolerant of column reordering.
    const headerRow = sheet.getRow(1);
    const colIndexByHeader = new Map<string, number>();
    headerRow.eachCell((cell, colNumber) => {
        const text = cellText(cell.value).toLowerCase();
        for (const col of COLUMNS) {
            if (text === col.header.toLowerCase() || text.startsWith(col.header.split(" (")[0].toLowerCase())) {
                colIndexByHeader.set(col.key, colNumber);
            }
        }
    });

    if (!colIndexByHeader.has("name")) {
        return { rows: [], errors: [{ rowNumber: 1, message: 'Could not find a "Task Name" column. Use the provided template.' }] };
    }

    const rows: ImportRow[] = [];
    const errors: ImportRowError[] = [];

    sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // header

        const get = (key: string) => {
            const idx = colIndexByHeader.get(key);
            return idx ? row.getCell(idx).value : undefined;
        };

        const name = cellText(get("name"));
        if (!name) return; // silently skip fully blank rows

        if (name.toLowerCase().startsWith("example:")) return; // skip un-deleted template example row

        const parentName = cellText(get("parentName"));

        let status: TaskStatus = "todo";
        const statusRaw = cellText(get("status")).toLowerCase().replace(/\s+/g, "_");
        if (statusRaw) {
            if ((STATUS_VALUES as string[]).includes(statusRaw)) {
                status = statusRaw as TaskStatus;
            } else {
                errors.push({ rowNumber, message: `Row ${rowNumber}: unknown status "${cellText(get("status"))}" — defaulted to "todo"` });
            }
        }

        const startDate = excelDateToISO(get("startDate"));
        if (get("startDate") && cellText(get("startDate")) && startDate === null) {
            errors.push({ rowNumber, message: `Row ${rowNumber}: couldn't read start date "${cellText(get("startDate"))}" — left blank` });
        }
        const endDate = excelDateToISO(get("endDate"));
        if (get("endDate") && cellText(get("endDate")) && endDate === null) {
            errors.push({ rowNumber, message: `Row ${rowNumber}: couldn't read end date "${cellText(get("endDate"))}" — left blank` });
        }

        let progress = 0;
        const progressRaw = cellText(get("progress"));
        if (progressRaw) {
            const n = parseInt(progressRaw, 10);
            if (isNaN(n)) {
                errors.push({ rowNumber, message: `Row ${rowNumber}: progress "${progressRaw}" isn't a number — defaulted to 0` });
            } else {
                progress = Math.min(100, Math.max(0, n));
            }
        }
        if (status === "done") progress = 100;

        rows.push({ rowNumber, name, parentName, status, startDate, endDate, progress });
    });

    return { rows, errors };
}
