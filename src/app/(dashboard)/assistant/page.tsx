"use client";

import React, { useState, useRef, useEffect } from "react";
import { Topbar } from "@/components/layout/Topbar";
import {
  Bot,
  Send,
  Sparkles,
  Database,
  ArrowRight,
  Receipt,
  AlertTriangle,
  Clock,
  ShieldCheck,
  User,
  Copy,
  Check,
  RotateCcw,
  TrendingDown,
  DollarSign,
  FileCheck2,
  HelpCircle,
  CornerDownLeft,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useToast } from "@/components/ui/Toast";

interface Message {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
}

const CATEGORIZED_PROMPTS = [
  {
    category: "Cash Outflows",
    icon: DollarSign,
    color: "text-emerald-500 bg-emerald-50 border-emerald-200",
    text: "How much do we owe vendors this month?",
    hint: "Total payables & pending amounts",
  },
  {
    category: "Discrepancy Audit",
    icon: AlertTriangle,
    color: "text-amber-500 bg-amber-50 border-amber-200",
    text: "Explain the $500 PO discrepancy on PO-2024-001",
    hint: "TechLogix Infrastructure cluster overage",
  },
  {
    category: "Past Due",
    icon: Clock,
    color: "text-rose-500 bg-rose-50 border-rose-200",
    text: "Which invoices are overdue?",
    hint: "Breached payment terms",
  },
  {
    category: "Fraud Prevention",
    icon: Receipt,
    color: "text-blue-500 bg-blue-50 border-blue-200",
    text: "Which vendors have duplicate invoices?",
    hint: "Identical invoice number submissions",
  },
];

// Helper to format assistant markdown nicely
function FormattedMessage({ content }: { content: string }) {
  const lines = content.split("\n");

  return (
    <div className="space-y-2 leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={idx} className="h-1.5" />;
        }

        // Bullet point line
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ") || trimmed.startsWith("• ")) {
          const itemText = trimmed.substring(2);
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-2 flex-shrink-0" />
              <span>{renderFormattedSpans(itemText)}</span>
            </div>
          );
        }

        // Standard line
        return <p key={idx}>{renderFormattedSpans(line)}</p>;
      })}
    </div>
  );
}

// Parses **bold** and `code` spans
function renderFormattedSpans(text: string) {
  // Regex to match **bold** or `code`
  const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);

  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-indigo-600 font-semibold text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export default function AssistantPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const initialBotMessage: Message = {
    id: "msg_init",
    sender: "assistant",
    text: "Hello! I am **FinPilot AI**, your financial accounting assistant.\n\nYou can ask me questions about:\n- **Total amount we owe** to vendors this month\n- **Invoices waiting for approval**\n- **Overdue invoices** past payment terms\n- **Purchase order discrepancies**\n- **Duplicate invoice submissions**\n\nHow can I help you today?",
    timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };

  const [messages, setMessages] = useState<Message[]>([initialBotMessage]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  const handleSendMessage = async (textToSend?: string) => {
    const query = textToSend || input;
    if (!query.trim() || loading) return;

    const userMsg: Message = {
      id: `usr_${Date.now()}`,
      sender: "user",
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: query }),
      });
      const data = await res.json();

      const botMsg: Message = {
        id: `bot_${Date.now()}`,
        sender: "assistant",
        text: data.reply || "I couldn't process that query against the accounting records.",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      console.error("AI assistant error:", err);
      toast.error("Assistant Error", "Failed to communicate with AI service.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.info("Copied to Clipboard", "AI response copied successfully.");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetChat = () => {
    setMessages([initialBotMessage]);
    toast.info("Chat Reset", "Conversation history cleared.");
  };

  return (
    <div className="flex flex-col h-screen bg-slate-50/70">
      <Topbar
        title="AI Assistant"
        subtitle="Ask questions about your invoices, bills, and spending."
      />

      <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full flex flex-col min-h-0 gap-4">
        {/* Ledger Intelligence Status Header */}
        <div className="bg-white/90 backdrop-blur-md px-5 py-3 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-bold text-slate-900">
              AI Financial Assistant Online
            </span>
          </div>

          <button
            onClick={handleResetChat}
            title="Reset conversation"
            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-lg hover:bg-slate-100 flex items-center gap-1 transition-colors border border-slate-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Chat</span>
          </button>
        </div>

        {/* Chat History Canvas */}
        <div className="flex-1 bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 overflow-y-auto space-y-6 min-h-0">
          {messages.map((m) => {
            const isBot = m.sender === "assistant";

            return (
              <div
                key={m.id}
                className={`flex gap-3.5 text-xs ${
                  isBot ? "items-start" : "items-start flex-row-reverse"
                }`}
              >
                {/* Avatar Icon */}
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 shadow-sm ${
                    isBot
                      ? "bg-gradient-to-tr from-emerald-500 via-indigo-600 to-blue-600 text-white shadow-emerald-500/20"
                      : "bg-slate-900 text-white ring-2 ring-slate-100"
                  }`}
                >
                  {isBot ? (
                    <Sparkles className="w-4 h-4" />
                  ) : user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-full h-full object-cover rounded-xl"
                    />
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>

                {/* Message Body Bubble */}
                <div
                  className={`max-w-2xl rounded-2xl p-5 shadow-xs transition-all ${
                    isBot
                      ? "bg-slate-50/70 border border-slate-200/90 text-slate-800"
                      : "bg-slate-900 text-white"
                  }`}
                >
                  <div className="text-xs">
                    <FormattedMessage content={m.text} />
                  </div>

                  {/* Message Footer Info */}
                  <div
                    className={`flex items-center justify-between pt-3 mt-3 border-t text-[10px] font-medium ${
                      isBot
                        ? "border-slate-200/60 text-slate-400"
                        : "border-slate-800 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {isBot && (
                        <span className="flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider">
                          <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                          <span>Ledger Verified</span>
                        </span>
                      )}
                      <span>{m.timestamp}</span>
                    </div>

                    {isBot && (
                      <button
                        onClick={() => handleCopy(m.id, m.text)}
                        className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-200/60 transition-colors flex items-center gap-1"
                        title="Copy text"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span className="text-[10px] text-emerald-600">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span className="text-[10px]">Copy</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Real-time reasoning indicator */}
          {loading && (
            <div className="flex gap-3.5 items-start text-xs text-slate-500 animate-in fade-in">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-500 via-indigo-600 to-blue-600 flex items-center justify-center text-white shadow-sm flex-shrink-0 animate-pulse">
                <Sparkles className="w-4 h-4 animate-spin" />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center gap-2.5">
                <div className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce"></span>
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce"
                    style={{ animationDelay: "0.15s" }}
                  ></span>
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce"
                    style={{ animationDelay: "0.3s" }}
                  ></span>
                </div>
                <p className="font-semibold text-slate-700">
                  Cross-referencing live accounting records & calculating totals...
                </p>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Quick Question Cards */}
        {messages.length <= 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-shrink-0">
            {CATEGORIZED_PROMPTS.map((prompt, idx) => {
              const Icon = prompt.icon;

              return (
                <button
                  key={idx}
                  onClick={() => handleSendMessage(prompt.text)}
                  className="bg-white rounded-xl border border-slate-200/90 p-3 text-left hover:border-slate-400 hover:shadow-md transition-all group flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${prompt.color}`}
                    >
                      {prompt.category}
                    </span>
                    <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-900 transition-colors" />
                  </div>
                  <p className="text-xs font-semibold text-slate-800 line-clamp-2 leading-snug">
                    {prompt.text}
                  </p>
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    {prompt.hint}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Bottom Input Console */}
        <div className="flex-shrink-0 space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="relative flex items-center bg-white border border-slate-300 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 rounded-2xl shadow-sm transition-all p-1.5"
          >
            <div className="pl-3 pr-2 text-slate-400">
              <Sparkles className="w-4 h-4 text-emerald-600" />
            </div>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your invoices, bills, or vendors..."
              className="w-full py-2.5 text-xs text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
            />

            <div className="flex items-center gap-1.5 pr-1">
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-slate-400 bg-slate-100 px-2 py-1 rounded-md font-mono">
                <CornerDownLeft className="w-2.5 h-2.5" />
                <span>Enter</span>
              </span>

              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="p-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl transition-all shadow-sm disabled:opacity-30 disabled:cursor-not-allowed"
                title="Send query"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </form>

          <div className="flex items-center justify-between text-[11px] text-slate-400 px-2">
            <span>
              Ask questions in plain English to quickly find accounting records.
            </span>
            <span className="text-emerald-600 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>Real-time Data</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
