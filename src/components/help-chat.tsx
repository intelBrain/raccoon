"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

type ChatLink = { label: string; href: string };
type Message = { id: number; from: "assistant" | "user"; text: string; links?: ChatLink[] };

const suggestions = [
  "How do I find and apply for jobs?",
  "What is Direct Connect?",
  "How do I pay?",
  "I'm an employer",
];

function answerQuestion(question: string): { text: string; links: ChatLink[] } {
  const query = question.toLowerCase().replace(/[’‘]/g, "'");

  if (/^(hi|hello|hey|good morning|good afternoon)\b/.test(query)) {
    return {
      text: "Hi! I can help with job search, applications, employer accounts, Direct Connect, payments, and profile verification. What would you like to know?",
      links: [{ label: "Browse jobs", href: "/jobs" }],
    };
  }

  if (/\b(employer|hiring|hire|recruit|recruiting|company profile|post(?:ing)? (?:a )?jobs?)\b/.test(query)) {
    return {
      text: "Choose an employer account when you register. You can then set up your company profile, post roles, and manage applicants from your employer dashboard.",
      links: [
        { label: "Create employer account", href: "/register?role=employer" },
        { label: "Sign in", href: "/login" },
      ],
    };
  }

  if (/\b(pay(?:ment)?|fee|cost|price|refund|wallet|card|binance|crypto|mpesa|m-pesa|checkout)\b/.test(query)) {
    return {
      text: "The Direct Connect fee is shown before you continue. Card payments use Stripe Checkout when configured; eligible Raccoon wallet funds may also be available. Stripe card checkout does not currently offer M-Pesa here.",
      links: [
        { label: "Payment and pricing details", href: "/pricing" },
        { label: "Browse jobs", href: "/jobs" },
      ],
    };
  }

  if (/\b(verif|badge|gold|checkmark|bio)\b/.test(query)) {
    return {
      text: "Raccoon uses a gold checkmark for its platform and department team, green for seekers whose identity has been reviewed by HR and who have a paid Direct Connect, and blue for employers whose company documents HR has approved. These badges describe review status, not a hiring guarantee.",
      links: [
        { label: "Open seeker workspace", href: "/seeker" },
        { label: "Verification badge policy", href: "/verification-badges" },
        { label: "Browse jobs", href: "/jobs" },
      ],
    };
  }

  if (/\b(direct connect|connect|contact (?:an? )?employer|introduction|introduce me)\b/.test(query)) {
    return {
      text: "Open a job to review its Direct Connect fee. You must complete a paid connection for that job, upload your CV, and complete your bio before you can apply.",
      links: [
        { label: "Explore jobs", href: "/jobs" },
        { label: "View pricing", href: "/pricing" },
      ],
    };
  }

  if (/\b(profile|resume|résumé|cv|bio|upload)\b/.test(query)) {
    return {
      text: "Sign in and open your seeker workspace to update your profile and manage your applications. You can also complete your bio, request identity review, and view your green verification checkmark status there.",
      links: [
        { label: "Open seeker workspace", href: "/seeker" },
        { label: "Sign in", href: "/login" },
      ],
    };
  }

  if (/\b(job|jobs|role|roles|search|find work|find a job|career|apply|application|applications)\b/.test(query)) {
    return {
      text: "Browse open roles and search by keyword, location, or work mode. To apply, first upload your CV, complete your bio, and pay for Direct Connect on that job. Sign in as a job seeker to manage your applications.",
      links: [
        { label: "Browse jobs", href: "/jobs" },
        { label: "Create seeker account", href: "/register" },
      ],
    };
  }

  if (/\b(login|log in|sign in|account|register|registration|password|otp|mfa|two.factor)\b/.test(query)) {
    return {
      text: "Sign in with your email and password, or register as a job seeker or employer. If email verification or one-time-password security is enabled, follow the code prompt after signing in.",
      links: [
        { label: "Sign in", href: "/login" },
        { label: "Create account", href: "/register" },
      ],
    };
  }

  return {
    text: "I’m best at questions about finding or applying for jobs, employer accounts, Direct Connect, payments, and profile verification. Try one of the suggested questions, or browse the links below.",
    links: [
      { label: "Browse jobs", href: "/jobs" },
      { label: "View pricing", href: "/pricing" },
    ],
  };
}

export function HelpChat() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      from: "assistant",
      text: "Hi! I’m Aria, your Raccoon guide. What can I help you with?",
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
    const response = answerQuestion(cleanQuestion);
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
