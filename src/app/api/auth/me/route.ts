import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) {
        return NextResponse.json({ user: null });
    }

    return NextResponse.json({
        user: {
            uid: session.uid,
            email: session.email,
            displayName: session.displayName,
            companyId: session.companyId,
            roleId: session.roleId,
            permissions: session.permissions,
        },
    });
}
