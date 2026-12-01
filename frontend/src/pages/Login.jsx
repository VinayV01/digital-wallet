import { useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowRight,
  BookOpenCheck,
  Building2,
  Droplets,
  Eye,
  EyeOff,
  Landmark,
  RefreshCw,
  Send,
  ShieldCheck,
  Store,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { useAuth } from "../auth";
import { Alert, Spinner } from "../components/ui";

const ROLES = {
  CUSTOMER: {
    label: "Customer",
    icon: Wallet,
    idLabel: "Mobile Number",
    idPlaceholder: "+231770000001",
    pwLabel: "PIN",
    demo: ["+231770000001", "1234"],
  },
  MERCHANT: {
    label: "Merchant",
    icon: Store,
    idLabel: "Merchant ID",
    idPlaceholder: "mer_demo_001",
    pwLabel: "PIN",
    demo: ["mer_demo_001", "1234"],
  },
  ADMIN: {
    label: "Admin",
    icon: Building2,
    idLabel: "Username",
    idPlaceholder: "admin",
    pwLabel: "Password",
    demo: ["admin", "admin123"],
  },
};

function Logo() {
  return (
    <span className="auth-logo" aria-hidden="true">
      <span />
      <span />
    </span>
  );
}

const BASE_ROWS = [
  { id: "m", name: "Market Stall", cat: "Food", amt: "-100.00", posted: true },
  { id: "w", name: "Water Kiosk", cat: "Water", amt: "-50.00", posted: false },
];
const NEW_ROW = { id: "n", name: "Food Shop", cat: "Food", amt: "-25.00", isNew: true };
// step 0: idle · 1: Pay tapped · 2: new payment pending · 3: payment posted, balance updated
const STEP_MS = [2200, 700, 1600, 2600];

/** Phone mockup of the wallet app that loops through a short payment story. */
function PhoneMockup() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const t = setTimeout(() => setStep((s) => (s + 1) % STEP_MS.length), STEP_MS[step]);
    return () => clearTimeout(t);
  }, [step]);

  const rows = step >= 2 ? [{ ...NEW_ROW, posted: step === 3 }, BASE_ROWS[0]] : BASE_ROWS;
  const balance = step === 3 ? "9,875.00" : "9,900.00";

  return (
    <div className="phone" aria-hidden="true">
      <div className="phone-notch" />
      <div className="phone-screen">
        <div className="ph-balance">
          <small>Available balance</small>
          <strong key={balance} className={step === 3 ? "ph-tick" : ""}>{balance}</strong>
          <span>LRD · WAL-231770000001</span>
          <i className="ph-shine" />
        </div>

        <div className="ph-actions">
          <div className={step === 1 ? "tap" : ""}><span><Send size={15} /></span>Pay</div>
          <div><span><ArrowLeftRight size={15} /></span>History</div>
          <div><span><Landmark size={15} /></span>Settle</div>
        </div>

        <div className="ph-label">Recent payments</div>
        {rows.map((r) => (
          <div key={r.id} className={`ph-txn ${r.isNew ? "ph-enter" : ""}`}>
            <span className={`ph-ic ${r.cat === "Food" ? "food" : "water"}`}>
              {r.cat === "Food" ? <UtensilsCrossed size={14} /> : <Droplets size={14} />}
            </span>
            <div className="ph-txn-main"><b>{r.name}</b><small>{r.cat}</small></div>
            <div className="ph-txn-amt">
              <b>{r.amt}</b>
              <em key={String(r.posted)} className={r.posted ? "ok" : "wait"}>
                {r.posted ? "Posted" : <><i className="ph-dot" />Pending</>}
              </em>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Login({ presetRole }) {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initialRole = presetRole || (ROLES[params.get("role")] ? params.get("role") : "CUSTOMER");
  const [role, setRole] = useState(initialRole);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState(params.get("expired") ? "Your session expired. Please sign in again." : "");
  const [busy, setBusy] = useState(false);

  useEffect(() => setRole(initialRole), [initialRole]);

  if (user) return <Navigate to={user.landing} replace />;

  const cfg = ROLES[role];

  const switchRole = (key) => {
    setRole(key);
    setError("");
    setPassword("");
    setIdentifier("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!identifier.trim() || !password) {
      setError(`Please enter your ${cfg.idLabel.toLowerCase()} and ${cfg.pwLabel.toLowerCase()}.`);
      return;
    }
    setBusy(true);
    try {
      const u = await login(identifier.trim(), password, role);
      const next = params.get("next");
      navigate(next && next.startsWith(`/${u.role.toLowerCase()}/`) ? next : u.landing, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-frame">
        {/* ---------- Left: form ---------- */}
        <div className="auth-left">
          <form className="auth-form" onSubmit={submit} noValidate>
            <div className="auth-brand">
              <Logo />
              <h1>Welcome</h1>
              <p>Please enter your details</p>
            </div>

            <div className="auth-roles" role="tablist" aria-label="Choose portal">
              {Object.entries(ROLES).map(([key, r]) => {
                const Icon = r.icon;
                return (
                  <button
                    type="button"
                    key={key}
                    role="tab"
                    aria-selected={role === key}
                    className={role === key ? "active" : ""}
                    onClick={() => switchRole(key)}
                  >
                    <Icon size={15} />
                    {r.label}
                  </button>
                );
              })}
            </div>

            {error && <Alert type="error">{error}</Alert>}

            <label className="auth-field">
              <span>{cfg.idLabel}</span>
              <input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={cfg.idPlaceholder}
                autoComplete="username"
                autoFocus
              />
            </label>

            <label className="auth-field">
              <span>{cfg.pwLabel}</span>
              <div className="auth-pw">
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={role === "ADMIN" ? "Enter your password" : "Enter your PIN"}
                  autoComplete="current-password"
                  inputMode={role === "ADMIN" ? "text" : "numeric"}
                />
                <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? "Hide" : "Show"}>
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <button className="auth-submit" disabled={busy}>
              {busy ? <Spinner size={16} /> : null}
              {busy ? "Signing in..." : "Sign in"}
              {!busy && <ArrowRight size={16} />}
            </button>

            <p className="auth-demo">
              Demo {cfg.label.toLowerCase()}: <code>{cfg.demo[0]}</code> / <code>{cfg.demo[1]}</code>{" "}
              <button
                type="button"
                className="auth-link strong"
                onClick={() => {
                  setIdentifier(cfg.demo[0]);
                  setPassword(cfg.demo[1]);
                  setError("");
                }}
              >
                Use demo
              </button>
            </p>
          </form>
        </div>

        {/* ---------- Right: showcase ---------- */}
        <div className="auth-right">
          <div className="auth-showcase">
            <div className="auth-stage">
              <div className="auth-glow" aria-hidden="true" />
              <PhoneMockup />
            </div>
            <div className="auth-copy">
              <h2>Seamless payment experience</h2>
              <p>Customers, merchants and operations on one secure platform.</p>
              <div className="auth-chips">
                <span><ShieldCheck size={13} /> Role-based security</span>
                <span><BookOpenCheck size={13} /> Double-entry ledger</span>
                <span><RefreshCw size={13} /> Live updates</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
