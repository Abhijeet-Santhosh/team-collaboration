import { NextRequest } from "next/server";
import { getSessionUser, SESSION_COOKIE } from "./session";

export async function getServerSession(req: NextRequest) {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    return getSessionUser(token);
}
