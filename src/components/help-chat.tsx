"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { answerQuestion, type HelpChatLink } from "@/lib/help-answers";
import type { GuidePair } from "@/lib/guide-match";

type Message = { id: number; from: "assistant" | "user"; text: string; links?: HelpChatLink[] };

const suggestions = [
  "How do I find and apply for jobs?",
  "What is Direct Connect?",
  "How do I pay?",
  "I'm an employer",
];

export function HelpChat({ pairs = [] }: { pairs?: readonly GuidePair[] }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      from: "assistant",
      text: "Hi, I’m Aria. Ask a short question about jobs, payments, or your account.",
    },
  ]);
  const nextMessageId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeChat = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: "end" });
  }, [open, messages]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeChat();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, closeChat]);

  function sendMessage(question: string) {
    const cleanQuestion = question.trim();
    if (!cleanQuestion) return;
    const response = answerQuestion(cleanQuestion, pairs);
    const userMessage: Message = { id: nextMessageId.current++, from: "user", text: cleanQuestion };
    const assistantMessage: Message = { id: nextMessageId.current++, from: "assistant", ...response };
    setMessages((current) => [
      ...current,
      userMessage,
      assistantMessage,
    ]);
    setInput("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendMessage(input);
  }

  return (
    <div className="help-chat-root">
      {open ? (
        <section className="help-chat-panel support-view-font" role="dialog" aria-modal="false" aria-labelledby="help-chat-title">
          <header className="help-chat-header">
            <div className="flex items-center gap-3">
              <span className="help-chat-avatar" aria-hidden="true">
                <Image src="/raccoon-icon.png" alt="" width={40} height={40} className="raccoon-yawn" />
              </span>
              <div>
                <h2 id="help-chat-title" className="text-sm font-semibold">Aria</h2>
                <p className="mt-0.5 text-xs">Quick answers to common questions</p>
              </div>
            </div>
            <button type="button" className="help-chat-close" onClick={closeChat} aria-label="Close help chat">×</button>
          </header>
          <div className="help-chat-messages" role="log" aria-live="polite" aria-relevant="additions text">
            {messages.map((message) => (
              <div key={message.id} className={`help-chat-message ${message.from === "user" ? "help-chat-user-message" : ""}`}>
                <p>{message.text}</p>
                {message.links?.length ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {message.links.map((link) => (
                      <a key={link.href} href={link.href} className="help-chat-link">{link.label}</a>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            <div ref={endRef} />
          </div>
          {messages.length === 1 ? (
            <div className="help-chat-suggestions" aria-label="Suggested questions">
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => sendMessage(suggestion)}>{suggestion}</button>
              ))}
            </div>
          ) : null}
          <form className="help-chat-form" onSubmit={handleSubmit}>
            <label className="sr-only" htmlFor="help-chat-input">Ask Raccoon assistant</label>
            <input
              ref={inputRef}
              id="help-chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask a question..."
              maxLength={500}
            />
            <button type="submit" disabled={!input.trim()} aria-label="Send message">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m21 3-7.2 18-3.9-7.9L2 9.2 21 3Zm0 0L9.9 13.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </form>
        </section>
      ) : null}
      <button
        ref={launcherRef}
        type="button"
        className="help-chat-launcher"
        onClick={() => open ? closeChat() : setOpen(true)}
        aria-expanded={open}
        aria-label={open ? "Close Raccoon help chat" : "Open Raccoon help chat"}
        title={open ? "Close Raccoon help chat" : "Open Raccoon help chat"}
      >
        {open ? (
          <span aria-hidden="true" className="text-2xl leading-none">×</span>
        ) : (
          <Image src="/raccoon-icon.png" alt="" width={50} height={50} className="raccoon-yawn" />
        )}
      </button>
    </div>
  );
}
