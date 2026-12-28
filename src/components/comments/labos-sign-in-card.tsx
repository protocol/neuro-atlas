"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { labosEmail, openLabosProvider, type LabosProvider } from "@/lib/labos-sign-in-client";
import { LabosMark } from "./labos-mark";

// The same documents the LabOS sign-up form links to.
const TERMS = "https://docs.google.com/document/d/1J1rYRvnkqzXOnbBoQ3PzjIrSZOTufAL4CJPoOBDq-fE/edit?tab=t.0#heading=h.r0a1ligr9xc4";
const PRIVACY = "https://docs.google.com/document/d/1CKGGLznQJZegswjyLa5WeT2ot1BfiaHn437g9vkRnl8/edit?tab=t.0";

const MESSAGES: Record<string, string> = {
  invalid_code: "That code is not right. Check the email and try again.",
  too_many_attempts: "Too many tries. Wait a few minutes and try again.",
  sign_up_expired: "This took too long. Start again with your email.",
  invalid_request: "Check what you typed and try again.",
};
const message = (error: string) => MESSAGES[error] ?? "Something went wrong. Try again.";

type Step =
  | { kind: "email" }
  | { kind: "code"; email: string; token: string }
  | { kind: "name"; email: string; signUpToken: string };

/**
 * Sign-in to LabOS inside the comments card (LAB-3563). One path for everyone: Google or GitHub in one small window
 * with only the provider's page, or an email and a code typed right here. Only a new email is asked for a name, after
 * the code. Continuing is the consent to the Terms, named under the buttons. `onSignedIn` reloads the thread.
 */
export function LabosSignInCard({ onSignedIn }: { onSignedIn: () => void }) {
  const [step, setStep] = useState<Step>({ kind: "email" });
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stopPopup = useRef<(() => void) | null>(null);
  // Listen until the card goes away (signed in): the reader may come back to this page before the window is done.
  useEffect(() => () => stopPopup.current?.(), []);

  async function sendCode(address: string) {
    setBusy(true); setError("");
    const result = await labosEmail("send", { email: address });
    setBusy(false);
    if (!result.ok || !result.token) return setError(message(result.ok ? "failed" : result.error));
    setCode(""); setStep({ kind: "code", email: address, token: result.token });
  }

  async function onEmail(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!address) return setError("Enter your email.");
    await sendCode(address);
  }

  async function onCode(event: FormEvent) {
    event.preventDefault();
    if (busy || step.kind !== "code") return;
    if (!code.trim()) return setError("Enter the code from the email.");
    setBusy(true); setError("");
    const result = await labosEmail("verify", { token: step.token, code: code.trim() });
    setBusy(false);
    if (!result.ok) return setError(message(result.error));
    if (result.signedIn) return onSignedIn();
    if (result.signUpRequired && result.signUpToken) {
      setStep({ kind: "name", email: step.email, signUpToken: result.signUpToken });
    }
  }

  async function onName(event: FormEvent) {
    event.preventDefault();
    if (busy || step.kind !== "name") return;
    if (!name.trim()) return setError("Enter your name.");
    setBusy(true); setError("");
    const result = await labosEmail("sign-up", { signUpToken: step.signUpToken, name: name.trim(), agreed: true });
    setBusy(false);
    if (!result.ok) return setError(message(result.error));
    if (result.signedIn) onSignedIn();
  }

  function withProvider(provider: LabosProvider) {
    setError(""); stopPopup.current?.();
    stopPopup.current = openLabosProvider(provider, onSignedIn, true);
  }

  // Continuing is the consent (a new reader gets an account), so the documents are named under the buttons.
  const terms = <p className="atlas-labos-terms">By continuing, you agree to the Protocol Labs <a href={TERMS} target="_blank" rel="noreferrer">Terms of Service</a> and <a href={PRIVACY} target="_blank" rel="noreferrer">Privacy Policy</a>.</p>;

  return <div className="atlas-labos-card" data-labos-sign-in={step.kind} data-comments-sign-in>
    {error && <p className="atlas-comments-error" role="alert">{error}</p>}

    {step.kind === "email" && <>
      <div className="atlas-labos-providers">
        <button type="button" className="atlas-labos-provider" onClick={() => withProvider("google")} disabled={busy}><GoogleMark />Continue with Google</button>
        <button type="button" className="atlas-labos-provider" onClick={() => withProvider("github")} disabled={busy}><GitHubMark />Continue with GitHub</button>
      </div>
      <div className="atlas-labos-or" aria-hidden="true"><span>or</span></div>
      <form className="atlas-labos-form" onSubmit={onEmail} noValidate>
        <input className="atlas-labos-input" type="email" aria-label="Email" placeholder="you@example.com" autoComplete="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
        <button type="submit" className="atlas-comments-labos" disabled={busy}><LabosMark size={18} />Continue with email</button>
      </form>
      {terms}
    </>}

    {step.kind === "code" && <form className="atlas-labos-form" onSubmit={onCode} noValidate>
      <p>We sent a code to <b>{step.email}</b>.</p>
      <input className="atlas-labos-input" inputMode="numeric" autoComplete="one-time-code" aria-label="Code from the email" placeholder="Code" maxLength={10} value={code} onChange={event => setCode(event.target.value)} autoFocus />
      <button type="submit" className="atlas-comments-labos" disabled={busy}>Sign in</button>
      <div className="atlas-labos-links">
        <button type="button" className="atlas-comments-existing" onClick={() => void sendCode(step.email)} disabled={busy}><u>Send a new code</u></button>
        <button type="button" className="atlas-comments-existing" onClick={() => { setStep({ kind: "email" }); setError(""); }}><u>Use another email</u></button>
      </div>
    </form>}

    {step.kind === "name" && <form className="atlas-labos-form" onSubmit={onName} noValidate>
      <p><b>{step.email}</b> has no LabOS account yet. Add your name to create one.</p>
      <input className="atlas-labos-input" aria-label="Your name" placeholder="Your name" autoComplete="name" maxLength={100} value={name} onChange={event => setName(event.target.value)} autoFocus />
      {terms}
      <button type="submit" className="atlas-comments-labos" disabled={busy}><LabosMark size={18} />Create a free account</button>
    </form>}
  </div>;
}

const GoogleMark = () => <svg aria-hidden="true" width="16" height="16" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>;

const GitHubMark = () => <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>;
