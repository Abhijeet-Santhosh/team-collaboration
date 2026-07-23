"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, RotateCcw } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { OrbitMark } from "@/components/brand/OrbitMark";

type DisplayMessage = {
    role: "user" | "assistant" | "error";
    text: string;
};

const MARKDOWN_COMPONENTS: Components = {
    p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>,
    ul: ({ children }) => <ul className="list-disc pl-4 mb-2 last:mb-0 space-y-0.5">{children}</ul>,
    ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 last:mb-0 space-y-0.5">{children}</ol>,
    li: ({ children }) => <li className="leading-snug">{children}</li>,
    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
    em: ({ children }) => <em className="italic">{children}</em>,
    a: ({ children, href }) => (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline hover:text-brand-800">
            {children}
        </a>
    ),
    code: ({ children }) => <code className="bg-slate-100 rounded px-1 py-0.5 text-xs font-mono">{children}</code>,
    pre: ({ children }) => <pre className="bg-slate-100 rounded-md p-2 overflow-x-auto text-xs font-mono mb-2 last:mb-0">{children}</pre>,
    h1: ({ children }) => <p className="font-semibold text-base mb-1">{children}</p>,
    h2: ({ children }) => <p className="font-semibold text-base mb-1">{children}</p>,
    h3: ({ children }) => <p className="font-semibold mb-1">{children}</p>,
    blockquote: ({ children }) => <blockquote className="border-l-2 border-slate-300 pl-2 text-slate-500 mb-2 last:mb-0">{children}</blockquote>,
    hr: () => <hr className="border-slate-200 my-2" />,
    table: ({ children }) => <div className="overflow-x-auto mb-2 last:mb-0"><table className="text-xs border-collapse">{children}</table></div>,
    th: ({ children }) => <th className="border border-slate-200 px-2 py-1 bg-slate-50 text-left font-semibold">{children}</th>,
    td: ({ children }) => <td className="border border-slate-200 px-2 py-1">{children}</td>,
};

export default function ChatWidget() {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<DisplayMessage[]>([]);
    const [input, setInput] = useState("");
    const [isSending, setIsSending] = useState(false);
    const historyRef = useRef<unknown[]>([]);
    const scrollRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (isOpen) inputRef.current?.focus();
    }, [isOpen]);

    useEffect(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }, [messages, isSending]);

    async function sendMessage() {
        const prompt = input.trim();
        if (!prompt || isSending) return;

        setMessages((prev) => [...prev, { role: "user", text: prompt }]);
        setInput("");
        setIsSending(true);

        try {
            const res = await fetch("/api/agent", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ prompt, history: historyRef.current }),
            });
            const data = await res.json();

            if (!res.ok) {
                setMessages((prev) => [...prev, { role: "error", text: data.error || "Something went wrong." }]);
                return;
            }

            historyRef.current = data.history ?? historyRef.current;
            setMessages((prev) => [...prev, { role: "assistant", text: data.reply }]);
        } catch {
            setMessages((prev) => [...prev, { role: "error", text: "Couldn't reach the assistant. Check your connection and try again." }]);
        } finally {
            setIsSending(false);
        }
    }

    function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    }

    function resetChat() {
        setMessages([]);
        historyRef.current = [];
    }

    return (
        <>
            {isOpen && (
                <div className="fixed bottom-24 right-6 z-50 w-96 max-w-[calc(100vw-3rem)] h-[32rem] max-h-[calc(100vh-8rem)] flex flex-col rounded-2xl shadow-2xl ring-1 ring-black/10 overflow-hidden bg-white">
                    <div className="brand-surface flex items-center justify-between px-4 h-14 shrink-0">
                        <div className="flex items-center gap-2">
                            <OrbitMark className="h-5 w-7 text-brand-400 shrink-0" />
                            <span className="font-semibold text-white">Maverick</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                onClick={resetChat}
                                title="New chat"
                                className="p-1.5 rounded-md text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                            >
                                <RotateCcw size={16} />
                            </button>
                            <button
                                onClick={() => setIsOpen(false)}
                                title="Close"
                                className="p-1.5 rounded-md text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50">
                        {messages.length === 0 && (
                            <p className="text-sm text-slate-400 text-center mt-8">
                                I&apos;m Maverick. Ask me about projects, tasks, invoices, or the team — I can look things up or make changes for you.
                            </p>
                        )}
                        {messages.map((m, i) => (
                            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                                <div
                                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm break-words ${
                                        m.role === "user"
                                            ? "bg-brand-500 text-slate-900 rounded-br-sm whitespace-pre-wrap"
                                            : m.role === "error"
                                              ? "bg-red-50 text-red-700 ring-1 ring-red-200 rounded-bl-sm whitespace-pre-wrap"
                                              : "bg-white text-slate-700 ring-1 ring-slate-200 rounded-bl-sm"
                                    }`}
                                >
                                    {m.role === "assistant" ? (
                                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
                                            {m.text}
                                        </ReactMarkdown>
                                    ) : (
                                        m.text
                                    )}
                                </div>
                            </div>
                        ))}
                        {isSending && (
                            <div className="flex justify-start">
                                <div className="max-w-[85%] rounded-2xl rounded-bl-sm px-3.5 py-2 text-sm bg-white text-slate-400 ring-1 ring-slate-200">
                                    Thinking…
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="border-t border-slate-200 p-3 shrink-0 bg-white">
                        <div className="flex items-end gap-2">
                            <textarea
                                ref={inputRef}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyDown}
                                placeholder="Ask Maverick…"
                                rows={1}
                                className="flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500 max-h-32"
                            />
                            <button
                                onClick={sendMessage}
                                disabled={isSending || !input.trim()}
                                className="shrink-0 h-9 w-9 flex items-center justify-center rounded-lg bg-brand-500 text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-brand-400 transition-colors"
                            >
                                <Send size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <button
                onClick={() => setIsOpen((v) => !v)}
                className="fixed bottom-6 right-6 z-50 h-14 w-14 rounded-full bg-brand-500 text-slate-900 shadow-lg hover:bg-brand-400 transition-colors flex items-center justify-center"
                title={isOpen ? "Close Maverick" : "Open Maverick"}
            >
                {isOpen ? <X size={22} /> : <MessageCircle size={22} />}
            </button>
        </>
    );
}
