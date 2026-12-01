import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Inbox, Info, Loader2, X, XCircle } from "lucide-react";

export function Spinner({ size = 18 }) {
  return <Loader2 size={size} className="spin" aria-label="Loading" />;
}

export function Loading({ text = "Loading..." }) {
  return (
    <div className="loading-block">
      <Spinner size={26} />
      <span>{text}</span>
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet", text, action }) {
  return (
    <div className="empty">
      <Inbox size={36} strokeWidth={1.5} />
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}

export function Alert({ type = "error", children, onClose }) {
  const Icon = { error: XCircle, success: CheckCircle2, warning: AlertTriangle, info: Info }[type];
  return (
    <div className={`alert alert-${type}`} role="alert">
      <Icon size={18} />
      <div className="alert-body">{children}</div>
      {onClose && (
        <button className="icon-btn" onClick={onClose} aria-label="Dismiss">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, subtitle, actions, children, className = "", flush }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="card-head">
          {title && (
            <div>
              <h2>{title}</h2>
              {subtitle && <p className="muted small" style={{ margin: "2px 0 0" }}>{subtitle}</p>}
            </div>
          )}
          {actions && <div className="card-actions">{actions}</div>}
        </div>
      )}
      <div className={flush ? "" : "card-body"}>{children}</div>
    </section>
  );
}

export function StatCard({ label, value, sub, icon: Icon, tone = "accent" }) {
  return (
    <div className={`stat tone-${tone}`}>
      <div className="stat-top">
        {Icon && (
          <span className="stat-icon">
            <Icon size={17} />
          </span>
        )}
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

const STATUS_TONE = {
  PROVIDER_PENDING: "warning",
  LEDGER_POSTED: "success",
  FAILED: "danger",
  SETTLEMENT_SIMULATED_ONLY: "info",
  PENDING_SETTLEMENT: "warning",
  NOT_ELIGIBLE: "neutral",
  MATCHED: "success",
  BALANCED: "success",
  SIMULATED_ONLY: "info",
  UNBALANCED: "danger",
  MISMATCH: "danger",
  PASS: "success",
  FAIL: "danger",
  ONLINE: "success",
  ACTIVE: "success",
  INACTIVE: "danger",
  OFFLINE: "danger",
};

const STATUS_LABEL = {
  NOT_ELIGIBLE: "NOT ELIGIBLE",
  PENDING_SETTLEMENT: "PENDING SETTLEMENT",
};

export function StatusBadge({ status }) {
  if (!status) return <span className="muted">—</span>;
  return (
    <span className={`badge badge-${STATUS_TONE[status] || "neutral"}`}>
      <span className="dot" />
      {STATUS_LABEL[status] || status}
    </span>
  );
}

export function ConfirmDialog({ open, title, children, confirmText = "Confirm", tone = "primary", busy, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onCancel]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={() => !busy && onCancel()}>
      <div className="modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div className="modal-body">{children}</div>
        <div className="modal-actions">
          <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button className={`btn btn-${tone}`} onClick={onConfirm} disabled={busy}>
            {busy && <Spinner size={16} />} {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- toasts
const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, type = "success") => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts">
        {toasts.map((t) => (
          <Alert key={t.id} type={t.type} onClose={() => setToasts((x) => x.filter((y) => y.id !== t.id))}>
            {t.message}
          </Alert>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

export function FilterBar({ children }) {
  return <div className="filter-bar">{children}</div>;
}

export function Tabs({ value, onChange, options }) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          className={`tab ${value === o.value ? "active" : ""}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined && <span className="tab-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
