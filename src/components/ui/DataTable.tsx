import React, { useState, useMemo } from 'react';

export type Column<T> = {
    key: keyof T | string;
    header: string;
    render?: (item: T) => React.ReactNode;
};

interface DataTableProps<T> {
    data: T[];
    columns: Column<T>[];
    onRowClick?: (item: T) => void;
    searchKey?: keyof T;
    searchPlaceholder?: string;
}

export function DataTable<T>({ data, columns, onRowClick, searchKey, searchPlaceholder }: DataTableProps<T>) {
    const [search, setSearch] = useState("");
    const [sortCol, setSortCol] = useState<string | null>(null);
    const [sortAsc, setSortAsc] = useState(true);

    const filtered = useMemo(() => {
        let result = data || [];
        if (search && searchKey) {
            result = result.filter(item => {
                const val = item[searchKey];
                return val && String(val).toLowerCase().includes(search.toLowerCase());
            });
        }
        if (sortCol) {
            result = [...result].sort((a, b) => {
                // @ts-ignore
                const valA = a[sortCol];
                // @ts-ignore
                const valB = b[sortCol];
                if (valA < valB) return sortAsc ? -1 : 1;
                if (valA > valB) return sortAsc ? 1 : -1;
                return 0;
            });
        }
        return result;
    }, [data, search, searchKey, sortCol, sortAsc]);

    const handleSort = (colKey: string) => {
        if (sortCol === colKey) {
            setSortAsc(!sortAsc);
        } else {
            setSortCol(colKey);
            setSortAsc(true);
        }
    };

    return (
        <div className="w-full">
            {searchKey && (
                <div className="mb-4">
                    <input
                        type="text"
                        placeholder={searchPlaceholder || "Search..."}
                        className="px-4 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-brand-500 w-full sm:w-64 text-slate-800"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                </div>
            )}
            <div className="overflow-x-auto shadow ring-1 ring-black ring-opacity-5 rounded-lg">
                <table className="min-w-full divide-y divide-gray-300">
                    <thead className="bg-slate-50">
                        <tr>
                            {columns.map(col => (
                                <th 
                                    key={String(col.key)}
                                    scope="col"
                                    className="px-6 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors"
                                    onClick={() => handleSort(String(col.key))}
                                >
                                    <div className="flex items-center space-x-1">
                                        <span>{col.header}</span>
                                        {sortCol === String(col.key) && (
                                            <span className="text-brand-600">{sortAsc ? "↑" : "↓"}</span>
                                        )}
                                    </div>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 bg-white">
                        {filtered.length === 0 ? (
                            <tr>
                                <td colSpan={columns.length} className="px-6 py-8 text-center text-sm text-slate-500">
                                    No data available.
                                </td>
                            </tr>
                        ) : (
                            filtered.map((row, i) => (
                                <tr 
                                    key={i} 
                                    className={`${onRowClick ? "cursor-pointer hover:bg-slate-50/80 transition-colors" : ""}`}
                                    onClick={() => onRowClick && onRowClick(row)}
                                >
                                    {columns.map(col => (
                                        <td key={String(col.key)} className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">
                                            {col.render ? col.render(row) : (row as any)[col.key]}
                                        </td>
                                    ))}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
