import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { Bot, Loader2, Send, Sparkles, UserRound } from "lucide-react";
import PageHeader from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { askAssistant } from "@/lib/fns/ai";
import { useWorkspace } from "@/lib/WorkspaceContext";
import StatusBadge from "@/components/app/StatusBadge";

export const Route = createFileRoute("/_authed/assistant")({
  head: () => ({ meta: [{ title: "POINTERS Assistant · POINTERS" }] }),
  component: AssistantPage,
});

const RETAIL_SUGGESTIONS = [
  "Which store has the highest number of complaints?",
  "What are the major customer problems this week?",
  "Which categories receive repeated complaints?",
  "Show unresolved critical issues.",
  "Summarise this week for the operations team.",
];

const EDUCATION_SUGGESTIONS = [
  "What are the major student concerns?",
  "Which laboratories require maintenance?",
  "Which department has the most unresolved complaints?",
  "Summarise hostel feedback.",
  "Show unresolved critical issues.",
];

function AssistantPage() {
  const { org } = useWorkspace();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const endRef = useRef(null);

  const ask = useMutation({
    mutationFn: (question) =>
      askAssistant({
        data: {
          question,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        },
      }),
    onSuccess: (result) => {
      setMessages((current) => [...current, { role: "assistant", content: result.answer, references: result.references }]);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    },
    onError: (error) => {
      setMessages((current) => [
        ...current,
        { role: "assistant", content: error.message || "The assistant could not answer that question.", error: true },
      ]);
    },
  });

  const send = (question) => {
    const text = (question || input).trim();
    if (!text || ask.isPending) return;
    setMessages((current) => [...current, { role: "user", content: text }]);
    setInput("");
    ask.mutate(text);
  };

  const suggestions = org?.domain === "education" ? EDUCATION_SUGGESTIONS : RETAIL_SUGGESTIONS;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Conversational intelligence"
        title="POINTERS Assistant"
        description="Answers are generated only from this organization's stored records. Ask a question and you will get the numbers plus the feedback references behind them."
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_300px]">
        <div className="flex h-[calc(100vh-16rem)] min-h-[480px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {!messages.length && (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Sparkles className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-semibold">Ask about your feedback data</p>
                <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                  The assistant retrieves real records before answering. If something is not in the data, it will say so.
                </p>
              </div>
            )}

            {messages.map((message, index) => (
              <div key={index} className={`flex gap-2.5 ${message.role === "user" ? "justify-end" : ""}`}>
                {message.role === "assistant" && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Bot className="h-4 w-4" />
                  </span>
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                    message.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : message.error
                      ? "rounded-bl-md border border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                      : "rounded-bl-md border border-border bg-card text-foreground"
                  }`}
                >
                  <p className="whitespace-pre-line">{message.content}</p>
                  {message.references?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border/60 pt-2">
                      {message.references.map((reference) => (
                        <Link
                          key={reference.id}
                          to="/feedback/$id"
                          params={{ id: reference.id }}
                          className="inline-flex items-center gap-1 rounded-md bg-background px-1.5 py-0.5 text-[10px] font-medium text-primary"
                        >
                          {reference.reference}
                          <StatusBadge kind="severity" value={reference.severity} className="px-1 py-0 text-[9px]" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
                {message.role === "user" && (
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <UserRound className="h-4 w-4" />
                  </span>
                )}
              </div>
            ))}
            {ask.isPending && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Retrieving your records and composing an answer…
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
            className="flex gap-2 border-t border-border p-3"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask about complaints, locations, departments or tickets…"
              className="h-10 flex-1 rounded-xl border border-input bg-background px-3.5 text-sm text-foreground shadow-sm outline-none transition-all placeholder:text-muted-foreground focus:border-primary/40 focus:ring-2 focus:ring-primary/15"
            />
            <Button type="submit" size="icon" disabled={!input.trim() || ask.isPending}>
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-border bg-card p-4 shadow-card">
            <h3 className="text-sm font-semibold">Suggested questions</h3>
            <div className="mt-2 space-y-1.5">
              {suggestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => send(question)}
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-left text-[11px] leading-snug text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-4 text-[11px] leading-relaxed text-muted-foreground shadow-card">
            <p className="font-semibold text-foreground">How this works</p>
            <p className="mt-1">
              The assistant receives aggregated counts and a sample of recent complaints, then must answer from that data
              only. It cannot change records, and it never sees restricted feedback unless you can.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}