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
  const rootRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeChat = useCallback(() => {
    setOpen(false);
    window.requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const log = logRef.current;
    if (!log) return;
    const reveal = () => {
      log.scrollTop = log.scrollHeight;
    };
    reveal();
    const frame = window.requestAnimationFrame(reveal);
    return () => window.cancelAnimationFrame(frame);
  }, [open, messages]);

  useEffect(() => {
    const root = rootRef.current;
    if (!open || !root) return;
    const viewport = window.visualViewport;
    const probe = document.createElement("div");
    probe.style.cssText = "position:fixed;padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const safeBottom = Number.parseFloat(getComputedStyle(probe).paddingBottom) || 0;
    probe.remove();

    function lengthPx(value: string) {
      const raw = value.trim();
      const amount = Number.parseFloat(raw);
      if (!Number.isFinite(amount)) return 0;
      if (raw.endsWith("rem")) {
        const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
        return amount * (Number.isFinite(rootSize) ? rootSize : 16);
      }
      return amount;
    }

    function place() {
      const node = rootRef.current;
      if (!node) return;
      const layoutHeight = window.innerHeight;
      const visibleHeight = viewport?.height ?? layoutHeight;
      const offsetTop = viewport?.offsetTop ?? 0;
      const keyboard = Math.max(0, layoutHeight - visibleHeight - offsetTop);
      const lift = lengthPx(getComputedStyle(node).getPropertyValue("--help-lift"));
      const typing = keyboard > 80;
      const tail = typing ? 8 : Math.max(12, safeBottom);
      const bottom = (typing ? keyboard : lift) + tail;
      const available = Math.max(160, visibleHeight - 12 - (typing ? 8 : lift + tail));
      node.style.setProperty("--help-bottom", `${Math.round(bottom)}px`);
      node.style.setProperty("--help-height", `${Math.round(Math.min(available, 544))}px`);
      node.toggleAttribute("data-keyboard", typing);
    }

    place();
    const settle = [60, 180, 420].map((delay) => window.setTimeout(place, delay));
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    window.addEventListener("resize", place);
    root.addEventListener("focusin", place);
    return () => {
      settle.forEach((timer) => window.clearTimeout(timer));
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      root.removeEventListener("focusin", place);
      root.style.removeProperty("--help-bottom");
      root.style.removeProperty("--help-height");
      root.removeAttribute("data-keyboard");
    };
  }, [open]);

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
    window.requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    sendMessage(input);
  }

  return (
    <div className="help-chat-root" ref={rootRef} data-open={open ? "true" : "false"}>
      {open ? (
        <section className="help-chat-panel support-view-font" role="dialog" aria-modal="false" aria-labelledby="help-chat-title">
          <header className="help-chat-header">
            <div className="flex items-center gap-3">
              <span className="help-chat-avatar theme-mark" aria-hidden="true">
                <Image src="/raccoon-icon.png" alt="" width={40} height={40} className="theme-mark-light raccoon-yawn" style={{ width: "1.4rem", height: "1.4rem" }} />
                <Image src="/raccoon-icon-on-dark.png" alt="" width={40} height={40} className="theme-mark-dark raccoon-yawn" style={{ width: "1.4rem", height: "1.4rem" }} />
              </span>
              <div>
                <h2 id="help-chat-title" className="text-sm font-semibold">Raccoon</h2>
                <p className="help-chat-status"><span className="help-chat-online" aria-hidden="true" />Support is online</p>
              </div>
            </div>
            <button type="button" className="help-chat-close" onClick={closeChat} aria-label="Close help chat">×</button>
          </header>
          <div className="help-chat-messages" ref={logRef} role="log" aria-live="polite" aria-relevant="additions text">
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
        aria-label={open ? "Close Raccoon help chat" : "Open Raccoon help chat. Support is online"}
        title={open ? "Close Raccoon help chat" : "Support is online"}
      >
        {open ? (
          <span aria-hidden="true" className="text-2xl leading-none">×</span>
        ) : (
          <span className="theme-mark">
            <Image src="/raccoon-icon.png" alt="" width={50} height={50} className="theme-mark-light raccoon-yawn" style={{ width: "2rem", height: "2rem" }} />
            <Image src="/raccoon-icon-on-dark.png" alt="" width={50} height={50} className="theme-mark-dark raccoon-yawn" style={{ width: "2rem", height: "2rem" }} />
            <span className="help-chat-online help-chat-launcher-online" aria-hidden="true" />
          </span>
        )}
      </button>
    </div>
  );
}
