import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/serverAuth";
import { runAgentTurn, type ChatMessage } from "@/lib/agentLoop";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
    const session = await getServerSession(req);
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const body = await req.json();
        const prompt = body.prompt;
        const history: ChatMessage[] = Array.isArray(body.history) ? body.history : [];

        if (!prompt || typeof prompt !== "string") {
            return NextResponse.json({ error: "Missing prompt" }, { status: 400 });
        }

        const { reply, history: updatedHistory } = await runAgentTurn(session, history, prompt);
        return NextResponse.json({ reply, history: updatedHistory });
    } catch (err) {
        console.error("Agent turn failed", err);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
