import React, { useState, useEffect, useRef } from "react";

// Offres (prix en XAF). Doit rester aligné avec lib/plans.js côté serveur.
export const PLANS_UI = [
  { id: "hebdo", label: "Hebdomadaire", price: "1 000 XAF", pool: "3 000 analyses / semaine" },
  { id: "mensuel", label: "Mensuel", price: "3 000 XAF", pool: "12 000 analyses / mois" },
  { id: "annuel", label: "Annuel", price: "25 000 XAF", pool: "45 000 analyses / an" },
];

export const getLicence = () => localStorage.getItem("arnold_licence") || "";

const POLL_MS = 4000;
const POLL_MAX = 45; // ~3 minutes

export default function Paywall({ open, onClose, onActivated }) {
  const [plan, setPlan] = useState("mensuel");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState("idle"); // idle | waiting | done | error
  const [message, setMessage] = useState("");
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);

  if (!open) return null;

  const pay = async () => {
    setStatus("waiting");
    setMessage("Confirme le paiement sur ton téléphone (MTN MoMo / Orange Money)…");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, phone: phone.replace(/\D/g, "") }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Paiement impossible.");
      let tries = 0;
      timer.current = setInterval(async () => {
        tries++;
        try {
          const r = await fetch(`/api/payment-status?reference=${encodeURIComponent(data.reference)}`);
          const s = await r.json();
          if (s.status === "SUCCESSFUL") {
            clearInterval(timer.current);
            localStorage.setItem("arnold_licence", s.code);
            setStatus("done");
            setMessage("Abonnement activé ✅");
            onActivated?.(s.code);
          } else if (s.status === "FAILED") {
            clearInterval(timer.current);
            setStatus("error");
            setMessage("Paiement non abouti. Réessaie.");
          } else if (tries >= POLL_MAX) {
            clearInterval(timer.current);
            setStatus("error");
            setMessage("Paiement toujours en attente. Si tu as payé, reviens dans quelques minutes.");
          }
        } catch {
          // erreur réseau ponctuelle : on réessaie au tour suivant
        }
      }, POLL_MS);
    } catch (e) {
      setStatus("error");
      setMessage(e.message);
    }
  };

  const box = { background: "#0d1114", border: "1px solid #192022", borderRadius: 8, padding: 20, width: 340, maxWidth: "92vw", color: "#C8D4D0", fontFamily: "'DM Mono', monospace" };
  const btn = (active) => ({ display: "block", width: "100%", margin: "6px 0", padding: "10px 12px", borderRadius: 6, border: active ? "1px solid #00D4AA" : "1px solid #192022", background: active ? "rgba(0,212,170,0.08)" : "transparent", color: "#C8D4D0", textAlign: "left", cursor: "pointer", fontSize: 12 });

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
      <div style={box}>
        <div style={{ fontSize: 13, letterSpacing: 1, marginBottom: 10 }}>ABONNEMENT ARNOLD</div>
        {PLANS_UI.map(p => (
          <button key={p.id} style={btn(plan === p.id)} onClick={() => setPlan(p.id)} disabled={status === "waiting"}>
            <div>{p.label} — {p.price}</div>
            <div style={{ fontSize: 10, color: "#00D4AA" }}>{p.pool}</div>
          </button>
        ))}
        <input
          value={phone}
          onChange={e => setPhone(e.target.value)}
          placeholder="Numéro Mobile Money (ex. 2376XXXXXXXX)"
          disabled={status === "waiting"}
          style={{ width: "100%", marginTop: 8, padding: 9, background: "transparent", border: "1px solid #192022", color: "#C8D4D0", borderRadius: 6, fontSize: 12 }}
        />
        <button
          onClick={pay}
          disabled={status === "waiting" || phone.replace(/\D/g, "").length < 9}
          style={{ width: "100%", marginTop: 10, padding: 10, borderRadius: 6, border: "none", background: "linear-gradient(135deg,#00D4AA,#0077FF)", color: "#fff", fontWeight: 700, cursor: "pointer", opacity: status === "waiting" ? 0.5 : 1 }}
        >
          Payer par Mobile Money
        </button>
        {message && <div style={{ marginTop: 10, fontSize: 11, color: status === "error" ? "#ef4444" : "#C8D4D0" }}>{message}</div>}
        <button onClick={onClose} style={{ marginTop: 10, background: "none", border: "none", color: "#2a3838", cursor: "pointer", fontSize: 11 }}>Fermer</button>
      </div>
    </div>
  );
}
