"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, RotateCcw } from "lucide-react";
import { OrbitMark } from "@/components/brand/OrbitMark";

type DisplayMessage = {
    role: "user" | "assistant" | "error";
    text: string;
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
                            <span className="font-semibold text-white">Assistant</span>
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
                                Ask me about projects, tasks, invoices, or the team — I can look things up or make changes for you.
                            </p>
                        )}
                        {messages.map((m, i) => (
                            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                                <div
                                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words ${
                                        m.role === "user"
                                            ? "bg-brand-500 text-slate-900 rounded-br-sm"
                                            : m.role === "error"
                                              ? "bg-red-50 text-red-700 ring-1 ring-red-200 rounded-bl-sm"
                                              : "bg-white text-slate-700 ring-1 ring-slate-200 rounded-bl-sm"
                                    }`}
                                >
                                    {m.text}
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
                                placeholder="Ask the assistant…"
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
                title={isOpen ? "Close assistant" : "Open assistant"}
            >
                {isOpen ? <X size={22} /> : <MessageCircle size={22} />}
            </button>
        </>
    );
}
