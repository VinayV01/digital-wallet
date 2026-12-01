import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Droplets, Send, UtensilsCrossed } from "lucide-react";
import { api } from "../../api";
import { useAuth } from "../../auth";
import { Alert, Card, ConfirmDialog, Loading, PageHeader, StatusBadge, useToast } from "../../components/ui";
import { formatMoney, useApi } from "../../utils";

const CAT = {
  FOOD: { icon: UtensilsCrossed, hint: "Meals & groceries" },
  WATER: { icon: Droplets, hint: "Drinking water" },
};
const QUICK = [50, 100, 250, 500];

const newKey = () =>
  window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Returns an error string or "" - mirrors the backend validation. */
export function validateAmount(raw, available) {
  const v = String(raw ?? "").trim();
  if (!v) return "Payment amount is required.";
  if (!/^\d+(\.\d{1,2})?$/.test(v)) {
    if (/^-/.test(v)) return "Payment amount must be greater than zero.";
    return "Enter a valid amount (numbers only, up to 2 decimals).";
  }
  const n = Number(v);
  if (!Number.isFinite(n)) return "Enter a valid amount.";
  if (n <= 0) return "Payment amount must be greater than zero.";
  if (available !== undefined && n > Number(available))
    return `Amount exceeds your available balance (${formatMoney(available)}).`;
  return "";
}

export default function CustomerPay() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/customer/payment-options/");
  const [form, setForm] = useState({ merchant_id: "", amount: "", category: "", note: "" });
  const [touched, setTouched] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState(null);
  const [idemKey, setIdemKey] = useState(newKey);

  const errors = useMemo(() => {
    if (!data) return {};
    return {
      merchant_id: form.merchant_id ? "" : "Please select a merchant.",
      amount: validateAmount(form.amount, data.available_balance),
      category: form.category ? "" : "Please select Food or Water.",
    };
  }, [form, data]);
  const hasErrors = Object.values(errors).some(Boolean);

  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;

  const merchant = data.merchants.find((m) => String(m.id) === String(form.merchant_id));
  const category = data.categories.find((c) => c.code === form.category);
  const amountOk = form.amount && !errors.amount;
  const after = amountOk ? Number(data.available_balance) - Number(form.amount) : Number(data.available_balance);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const review = (e) => {
    e.preventDefault();
    setTouched(true);
    setSubmitError("");
    if (!hasErrors) setConfirm(true);
  };

  const submit = async () => {
    setBusy(true);
    setSubmitError("");
    try {
      const res = await api("/customer/transactions/", {
        method: "POST",
        body: {
          merchant_id: Number(form.merchant_id),
          amount: form.amount.trim(),
          category: form.category,
          note: form.note,
          idempotency_key: idemKey,
        },
      });
      setResult(res.transaction);
      toast(res.detail, res.duplicate ? "info" : "success");
      setForm({ merchant_id: "", amount: "", category: "", note: "" });
      setTouched(false);
      setIdemKey(newKey());
      reload(true);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  };

  return (
    <>
      <PageHeader title="Make a payment" subtitle="Pay a registered merchant from your wallet. This is a simulated payment." />

      {result && (
        <Alert type="success" onClose={() => setResult(null)}>
          <strong>Payment sent for confirmation.</strong> {formatMoney(result.amount)} to {result.merchant_name} ·{" "}
          <code>{result.transaction_id}</code> · <StatusBadge status={result.status} />{" "}
          <Link to="/customer/transactions" className="link">Track status</Link>
        </Alert>
      )}

      <div className="grid-pay">
        {/* ---- Form ---- */}
        <Card title="Payment details" subtitle="Fill in the three required fields">
          <form onSubmit={review} noValidate>
            {submitError && <Alert>{submitError}</Alert>}

            <div className="field">
              <span>1. Merchant</span>
              <div className={`merchant-picker ${touched && errors.merchant_id ? "invalid" : ""}`} role="radiogroup" aria-label="Merchant">
                {data.merchants.map((m) => {
                  const offline = m.pos_status !== "ONLINE";
                  const active = String(form.merchant_id) === String(m.id);
                  return (
                    <button
                      type="button"
                      key={m.id}
                      role="radio"
                      aria-checked={active}
                      disabled={offline}
                      className={`merchant-option ${active ? "active" : ""}`}
                      onClick={() => setForm((f) => ({ ...f, merchant_id: String(m.id) }))}
                    >
                      <span className="m-avatar">
                        {m.business_name.split(" ").slice(0, 2).map((w) => w[0]).join("")}
                      </span>
                      <span className="m-text">
                        <strong>{m.business_name}</strong>
                        <small>{m.merchant_code} · {m.location}</small>
                      </span>
                      {offline ? (
                        <span className="m-off">Offline</span>
                      ) : (
                        <span className="m-check" aria-hidden="true">{active && <Check size={13} strokeWidth={3} />}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {touched && errors.merchant_id && <small className="error">{errors.merchant_id}</small>}
            </div>

            <div className="field">
              <span>2. Category</span>
              <div className="cat-picker">
                {data.categories.map((c) => {
                  const Icon = CAT[c.code]?.icon || UtensilsCrossed;
                  return (
                    <button
                      type="button"
                      key={c.code}
                      className={`cat-option ${c.code.toLowerCase()} ${form.category === c.code ? "active" : ""}`}
                      onClick={() => setForm((f) => ({ ...f, category: c.code }))}
                      aria-pressed={form.category === c.code}
                    >
                      <span className="cat-ico"><Icon size={19} /></span>
                      <span>
                        {c.name}
                        <small>{CAT[c.code]?.hint}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
              {touched && errors.category && <small className="error">{errors.category}</small>}
            </div>

            <div className="field">
              <span>3. Amount</span>
              <div className="amount-input">
                <input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={form.amount}
                  onChange={set("amount")}
                  className={touched && errors.amount ? "invalid" : ""}
                  aria-label="Amount"
                />
                <span>{data.currency}</span>
              </div>
              <div className="quick-amounts">
                {QUICK.map((q) => (
                  <button type="button" key={q} onClick={() => setForm((f) => ({ ...f, amount: String(q) }))}>
                    {q}
                  </button>
                ))}
              </div>
              {touched && errors.amount ? (
                <small className="error">{errors.amount}</small>
              ) : (
                <small className="muted">Available: {formatMoney(data.available_balance, data.currency)}</small>
              )}
            </div>

            <label className="field">
              <span>Note <span className="muted">(optional)</span></span>
              <input value={form.note} onChange={set("note")} maxLength={200} placeholder="e.g. Rice and fish" />
            </label>

            <button className="btn btn-primary btn-block" disabled={busy}>
              <Send size={16} /> Review payment
            </button>
          </form>
        </Card>

        {/* ---- Summary ---- */}
        <div style={{ display: "grid", gap: 20 }}>
          <Card title="Summary">
            <div className="summary-row"><span>Merchant</span><strong>{merchant?.business_name || "—"}</strong></div>
            <div className="summary-row"><span>Category</span><strong>{category?.name || "—"}</strong></div>
            <div className="summary-row"><span>Payment method</span><strong>Simulated payment</strong></div>
            <div className="summary-row"><span>Available after hold</span><strong>{formatMoney(after, data.currency)}</strong></div>
            <div className="summary-row summary-total">
              <span>You pay</span>
              <strong>{formatMoney(amountOk ? form.amount : 0, data.currency)}</strong>
            </div>
          </Card>

          <Card title="What happens next">
            <ol className="timeline">
              <li>
                <span className="t-num">1</span>
                <div><strong>Payment created</strong><p>Status <StatusBadge status="PROVIDER_PENDING" />. The amount is held.</p></div>
              </li>
              <li>
                <span className="t-num">2</span>
                <div><strong>Operations confirms</strong><p>The simulated provider result is processed.</p></div>
              </li>
              <li>
                <span className="t-num">3</span>
                <div><strong>Completed</strong><p><StatusBadge status="LEDGER_POSTED" /> wallet debited, or <StatusBadge status="FAILED" /> nothing charged.</p></div>
              </li>
            </ol>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        title="Confirm payment"
        confirmText="Pay now"
        busy={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={submit}
      >
        <div className="summary-row"><span>Customer</span><strong>{user?.display_name}</strong></div>
        <div className="summary-row"><span>Merchant</span><strong>{merchant?.business_name}</strong></div>
        <div className="summary-row"><span>Category</span><strong>{category?.name}</strong></div>
        <div className="summary-row"><span>Payment method</span><strong>Simulated payment</strong></div>
        <div className="summary-row summary-total"><span>Amount</span><strong>{formatMoney(form.amount, data.currency)}</strong></div>
      </ConfirmDialog>
    </>
  );
}
