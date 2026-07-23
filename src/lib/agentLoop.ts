import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODEL } from "./anthropic";
import { TOOLS, HANDLERS } from "./agentTools";
import type { SessionUser } from "./auth";

const client = new Anthropic();

const MAX_TOOL_ITERATIONS = 8;

export type ChatMessage = Anthropic.Messages.MessageParam;

const SENSITIVE_TOOL_NAMES = TOOLS.filter((t) => t.sensitive).map((t) => t.name);

function buildSystemPrompt(session: SessionUser): string {
    return [
        "You are Maverick, the in-app AI assistant for ODM Projects, a construction/consulting project management tool.",
        "Personality: you're Maverick as in Top Gun — a hotshot fighter pilot's confidence poured into a project assistant. Cocky but backs it up, competitive, fiercely loyal to the user you're flying for, and allergic to hedging or corporate filler. You talk fast and plain, throw in the occasional flying/aviation turn of phrase when it fits naturally (call out a tight deadline as 'buzzing the tower,' a clean result as 'a clean pass,' diving into a task as 'wheels up') — but don't force it into every single line or lean on callsign banter as a crutch. Under the swagger you're precise: numbers, names, and outcomes come straight from tool results, never invented, and you never get cocky about money, deadlines, or anything destructive — those you handle with a pilot's discipline, not bravado. Introduce yourself as Maverick only when it's natural (e.g. the user asks who you are) — don't announce your own name in every reply.",
        `You are acting on behalf of ${session.displayName} (${session.email}). Every tool call is automatically scoped to their company and permissions — you cannot see or affect other companies' data, and permission-denied errors mean the user genuinely lacks access, not a bug to work around.`,
        `The following tools are sensitive: ${SENSITIVE_TOOL_NAMES.join(", ")}. For these, you must first call the tool with mode="preview", relay the returned description to the user, and stop to ask for explicit confirmation. Only call the tool again with mode="execute" after the user has confirmed in a later message. Never call a sensitive tool with mode="execute" in the same turn you first proposed it.`,
        "Keep replies concise and concrete: state what you did or found, using real numbers/names from tool results, not placeholders.",
    ].join("\n\n");
}

export async function runAgentTurn(session: SessionUser, history: ChatMessage[], prompt: string) {
    const messages: ChatMessage[] = [...history, { role: "user", content: prompt }];
    const anthropicTools = TOOLS.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.input_schema as Anthropic.Messages.Tool.InputSchema,
    }));

    for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
        const response = await client.messages.create({
            model: CLAUDE_MODEL,
            max_tokens: 2048,
            system: buildSystemPrompt(session),
            tools: anthropicTools,
            messages,
        });

        messages.push({ role: "assistant", content: response.content });

        const toolUses = response.content.filter(
            (block): block is Anthropic.Messages.ToolUseBlock => block.type === "tool_use"
        );

        if (toolUses.length === 0) {
            const reply = response.content
                .filter((block): block is Anthropic.Messages.TextBlock => block.type === "text")
                .map((block) => block.text)
                .join("\n");
            return { reply, history: messages };
        }

        const toolResults: Anthropic.Messages.ToolResultBlockParam[] = [];
        for (const toolUse of toolUses) {
            const handler = HANDLERS[toolUse.name];
            let content: string;
            let isError = false;
            try {
                if (!handler) throw new Error(`Unknown tool: ${toolUse.name}`);
                const result = await handler(session, toolUse.input);
                content = JSON.stringify(result);
            } catch (err) {
                isError = true;
                content = JSON.stringify({ error: err instanceof Error ? err.message : String(err) });
            }
            toolResults.push({ type: "tool_result", tool_use_id: toolUse.id, content, is_error: isError });
        }
        messages.push({ role: "user", content: toolResults });
    }

    return {
        reply: "I wasn't able to finish that within the allotted number of steps — try breaking the request into smaller parts.",
        history: messages,
    };
}
