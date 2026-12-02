"use client";

import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui";
import type { DepartmentId } from "@/lib/department-types";

type InboxMessage = {
  id: string;
  fromAddress: string;
  senderName: string | null;
  subject: string;
  text: string;
  receivedAt: string;
  readAt: string | null;
};

export function DepartmentInbox({ department }: { department: DepartmentId }) {
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const loadMessages = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`/api/admin/departments/${department}/inbox`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load messages.");
      setMessages(data.messages);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, [department]);

  useEffect(() => {
    let active = true;
    async function initialLoad() {
      try {
        const response = await fetch(`/api/admin/departments/${department}/inbox`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load messages.");
        if (active) setMessages(data.messages);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load messages.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialLoad();
    return () => { active = false; };
  }, [department]);

  async function markAsRead(messageId: string) {
    setError("");
    try {
      const response = await fetch(`/api/admin/departments/${department}/inbox`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update the message.");
      setMessages((current) => current.map((message) =>
        message.id === messageId ? { ...message, readAt: new Date().toISOString() } : message,
      ));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update the message.");
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Department inbox</h2>
          <p className="mt-1 text-sm text-slate-500">Inbound messages addressed to this department. The newest 100 are shown.</p>
        </div>
        <button type="button" className="admin-action-button" onClick={() => void loadMessages()}>Refresh</button>
      </div>
      {error ? <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p> : null}
      {loading ? <p className="py-6 text-sm text-slate-500" role="status">Loading inbox…</p> : null}
      {!loading && messages.length === 0 ? <p className="py-6 text-sm text-slate-500">No messages have arrived yet.</p> : null}
      <div className="mt-4 space-y-3">
        {messages.map((message) => (
          <article key={message.id} className={`rounded-xl border p-4 ${message.readAt ? "border-slate-200/70" : "border-sky-200 bg-sky-50/60"}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="break-words font-semibold">{message.subject}</h3>
                <p className="mt-1 break-all text-xs text-slate-500">
                  {message.senderName ? `${message.senderName} · ` : ""}{message.fromAddress}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <time className="text-xs text-slate-500" dateTime={message.receivedAt}>{new Date(message.receivedAt).toLocaleString()}</time>
                {!message.readAt ? (
                  <button type="button" className="text-xs font-semibold text-sky-800 underline" onClick={() => void markAsRead(message.id)}>
                    Mark read
                  </button>
                ) : <span className="text-xs text-slate-500">Read</span>}
              </div>
            </div>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>
          </article>
        ))}
      </div>
    </Card>
  );
}
