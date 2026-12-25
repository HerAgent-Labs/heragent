"use client";

import { useRef, useState } from "react";
import {
  approveStatement, previewStatement, validateBundle,
  type Bundle, type Statement, type Summary,
} from "../../../../packages/agent-core/finance.mjs";
import fixture from "../../../../packages/agent-core/fixtures/synthetic-statement.json";

type Preview = { statement: Statement; summary: Summary };
const sample = JSON.stringify(fixture, null, 2);
const maximum = 2 * 1024 * 1024;
const errorText = (error: unknown) => error instanceof Error ? error.message : "Unable to process this file.";

export default function Home() {
  const [source, setSource] = useState(sample);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [approval, setApproval] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const verifyRef = useRef<HTMLInputElement>(null);

  function update(value: string) {
    setSource(value);
    setPreview(null); setBundle(null); setApproval(false); setError(""); setMessage("");
  }
  function review() {
    setError(""); setMessage(""); setBundle(null); setApproval(false); setPreview(null);
    try {
      if (new TextEncoder().encode(source).length > maximum) throw new Error("Statement exceeds 2 MiB.");
      setPreview(previewStatement(JSON.parse(source)));
    } catch (err) { setError(errorText(err)); }
  }
  async function prepare() {
    if (!preview || !approval || busy) return;
    setBusy(true); setError(""); setMessage("");
    try { setBundle(await approveStatement(preview.statement, { approved: true })); }
    catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }
  async function load(file: File | undefined, verify = false) {
    if (!file || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (file.size > maximum) throw new Error("Select a JSON file smaller than 2 MiB.");
      const value = await file.text();
      if (verify) {
        await validateBundle(JSON.parse(value));
        setMessage("Local bundle integrity is valid. On-chain verification still requires the trusted Testnet contract and issuer.");
      } else update(value);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }
  function exportBundle() {
    if (!bundle) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(bundle, null, 2) + "\n"], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "heragent-private-receipt.json"; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const metrics = preview ? [
    { label: "Received", value: preview.summary.received, kind: "positive" },
    { label: "Sent", value: preview.summary.sent, kind: "" },
    { label: "Net movement", value: preview.summary.net, kind: preview.summary.net.startsWith("-") ? "negative" : "positive" },
  ] : [];

  return (
    <main className="shell">
      <header className="masthead">
        <div className="brand"><span className="brand-mark" aria-hidden="true">H</span> HerAgent</div>
        <span className="network"><span className="dot" /> Stellar Testnet workflow</span>
      </header>
      <section className="intro">
        <p className="eyebrow">Finance / Execution receipts</p>
        <h1>Make your payment<br className="desktop-break" /> reports verifiable.</h1>
        <p>Review direct XLM payments, calculate exact totals, and prepare a private receipt bundle for independent verification on Stellar.</p>
      </section>
      <div className="notice">Local preview · No wallet access, AI provider, payment execution, or automatic blockchain submission. The preloaded statement is synthetic.</div>
      <div className="workspace">
        <section className="panel" aria-labelledby="statement-heading">
          <h2 id="statement-heading">Payment statement</h2>
          <p>Use the example or import normalized JSON from the HerAgent Testnet CLI. Processing stays in this browser.</p>
          <div className="actions">
            <button disabled={busy} className="secondary" onClick={() => update(sample)}>Load example</button>
            <button disabled={busy} className="secondary" onClick={() => fileRef.current?.click()}>Import JSON</button>
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => { void load(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          <label htmlFor="statement">Statement JSON</label>
          <textarea id="statement" spellCheck={false} value={source} disabled={busy} onChange={e => update(e.target.value)} />
          <button className="primary full" disabled={busy || !source.trim()} onClick={review}>Review payments</button>
        </section>
        <section className="panel" aria-labelledby="review-heading">
          <h2 id="review-heading">Report review</h2>
          {!preview ? <div className="empty"><div className="empty-icon" aria-hidden="true">↗</div><strong>Ready when you are</strong><p>Review a statement to calculate the inflow, outflow, and net movement.</p></div> : <>
            <p>{preview.summary.count} direct payments · {preview.summary.incoming} incoming · {preview.summary.outgoing} outgoing</p>
            <div className="metrics">
              {metrics.map(m => <div className="metric" key={m.label}><span>{m.label}</span><strong className={m.kind}>{m.value}</strong><small>XLM</small></div>)}
            </div>
            <p className="observation">{preview.summary.observation}. These totals are not an account balance, profit, or proof of complete history.</p>
            <details><summary>Review normalized payments ({preview.statement.payments.length})</summary>
              <div className="payment-list">
                {preview.statement.payments.map(p => <div className="payment" key={p.id}><div><strong>{p.to === preview.statement.account ? "Incoming" : "Outgoing"}</strong><small>{p.createdAt}</small><small>Operation {p.id}</small></div><strong>{p.amount} XLM</strong></div>)}
              </div>
            </details>
            <div className="approval">
              <label className="checkbox"><input type="checkbox" checked={approval} disabled={busy || !!bundle} onChange={e => setApproval(e.target.checked)} /> <span>I have reviewed this specific report and want to prepare its receipt commitment.</span></label>
              <button className="primary full" disabled={!approval || busy || !!bundle} onClick={() => void prepare()}>{busy ? "Processing…" : bundle ? "Commitment prepared" : "Prepare receipt"}</button>
            </div>
          </>}
        </section>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {bundle && <section className="panel receipt" aria-labelledby="receipt-heading">
        <div className="receipt-header"><div><h2 id="receipt-heading">Receipt commitment</h2><p>Only these hashes and issuer metadata are intended for the contract.</p></div><span className="status">Prepared · Not published</span></div>
        <dl>{Object.entries(bundle.commitment).map(([k, v]) => <div key={k}><dt>{({ receiptId: "Receipt ID", resultHash: "Result hash", agentRefHash: "Agent reference" } as Record<string, string>)[k]}</dt><dd>{v}</dd></div>)}</dl>
        <p>The downloadable bundle contains the private statement and salt. Keep it private; share it only with an intended verifier.</p>
        <button className="primary" onClick={exportBundle}>Download private bundle</button>
      </section>}
      <section className="panel verifier"><div><h2>Check a receipt bundle</h2><p>Recompute the commitment locally to detect edits. Use the CLI for authenticated contract comparison on Testnet.</p></div>
        <div><button className="secondary" disabled={busy} onClick={() => verifyRef.current?.click()}>Check JSON bundle</button><input ref={verifyRef} type="file" accept=".json,application/json" hidden onChange={e => { void load(e.target.files?.[0], true); e.target.value = ""; }} /></div>
        {message && <p className="success" role="status">{message}</p>}
      </section>
      <footer>HerAgent Labs · Open source · <a href="https://github.com/HerAgent-Labs/heragent">Repository and Testnet guide</a></footer>
    </main>
  );
}
