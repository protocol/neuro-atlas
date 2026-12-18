"use client";

import { useRef, useState, type FormEvent } from "react";
import { labosEmail, openLabosProvider, type LabosProvider } from "@/lib/labos-sign-in-client";
import type { LabosEntry } from "@/lib/labos-sign-in/contracts";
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
 * Sign-in to LabOS inside the comments card (LAB-3563): an email and a code typed right here, or Google or GitHub in
 * one small window with only the provider's page. A new reader gives a name and accepts the Terms; the account is a
 * LabOS one. `onSignedIn` reloads the thread.
 */
export function LabosSignInCard({ initial, onSignedIn }: { initial: LabosEntry; onSignedIn: () => void }) {
  const [mode, setMode] = useState<LabosEntry>(initial);
  const [step, setStep] = useState<Step>({ kind: "email" });
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stopPopup = useRef<(() => void) | null>(null);
  const signUp = mode === "signup";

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
    if (signUp && !name.trim()) return setError("Enter your name.");
    if (signUp && !agreed) return setError("Accept the Terms and the Privacy Policy to create an account.");
    await sendCode(address);
  }

  async function onCode(event: FormEvent) {
    event.preventDefault();
    if (busy || step.kind !== "code") return;
    if (!code.trim()) return setError("Enter the code from the email.");
    setBusy(true); setError("");
    const result = await labosEmail("verify", {
      token: step.token, code: code.trim(), ...(signUp && name.trim() && agreed ? { name: name.trim(), agreed: true } : {}),
    });
    setBusy(false);
    if (!result.ok) return setError(message(result.error));
    if (result.signedIn) return onSignedIn();
    if (result.signUpRequired && result.signUpToken) {
      setMode("signup"); setStep({ kind: "name", email: step.email, signUpToken: result.signUpToken });
    }
  }

  async function onName(event: FormEvent) {
    event.preventDefault();
    if (busy || step.kind !== "name") return;
    if (!name.trim()) return setError("Enter your name.");
    if (!agreed) return setError("Accept the Terms and the Privacy Policy to create an account.");
    setBusy(true); setError("");
    const result = await labosEmail("sign-up", { signUpToken: step.signUpToken, name: name.trim(), agreed: true });
    setBusy(false);
    if (!result.ok) return setError(message(result.error));
    if (result.signedIn) onSignedIn();
  }

  function withProvider(provider: LabosProvider) {
    if (signUp && !agreed) return setError("Accept the Terms and the Privacy Policy to create an account.");
    setError(""); stopPopup.current?.();
    stopPopup.current = openLabosProvider(provider, () => { stopPopup.current?.(); stopPopup.current = null; onSignedIn(); }, signUp && agreed);
    if (!stopPopup.current) setError("Your browser blocked the sign-in window. Allow pop-ups for this site and try again.");
  }

  const consent = <label className="atlas-labos-consent">
    <input type="checkbox" checked={agreed} onChange={event => setAgreed(event.target.checked)} />
    <span>I agree to Protocol Labs <a href={TERMS} target="_blank" rel="noreferrer">Terms of Service</a> and <a href={PRIVACY} target="_blank" rel="noreferrer">Privacy Policy</a></span>
  </label>;

  return <div className="atlas-labos-card" data-labos-sign-in={step.kind}>
    {error && <p className="atlas-comments-error" role="alert">{error}</p>}

    {step.kind === "email" && <>
      <form className="atlas-labos-form" onSubmit={onEmail} noValidate>
        {signUp && <input className="atlas-labos-input" aria-label="Your name" placeholder="Your name" autoComplete="name" maxLength={100} value={name} onChange={event => setName(event.target.value)} />}
        <input className="atlas-labos-input" type="email" aria-label="Email" placeholder="you@example.com" autoComplete="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
        {signUp && consent}
        <button type="submit" className="atlas-comments-labos" disabled={busy}><LabosMark size={18} />{signUp ? "Create a free account" : "Continue with email"}</button>
      </form>
      <div className="atlas-labos-or" aria-hidden="true"><span>or</span></div>
      <div className="atlas-labos-providers">
        <button type="button" className="atlas-labos-provider" onClick={() => withProvider("google")} disabled={busy}>Continue with Google</button>
        <button type="button" className="atlas-labos-provider" onClick={() => withProvider("github")} disabled={busy}>Continue with GitHub</button>
      </div>
      <button type="button" className="atlas-comments-existing" onClick={() => { setMode(signUp ? "signin" : "signup"); setError(""); }}>
        {signUp ? <>Already have an account? <u>Sign in</u></> : <>New here? <u>Create a free account</u></>}
      </button>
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
      {consent}
      <button type="submit" className="atlas-comments-labos" disabled={busy}><LabosMark size={18} />Create a free account</button>
    </form>}
  </div>;
}
