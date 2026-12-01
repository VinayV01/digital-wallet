import { Link } from "react-router-dom";
import { ArrowLeftRight, ArrowRight, CheckCircle2, Clock, ListOrdered, Send, XCircle } from "lucide-react";
import { Alert, Card, Loading, PageHeader, StatCard } from "../../components/ui";
import TransactionTable from "../../components/TransactionTable";
import { POLL_MS, formatDate, formatMoney, useApi } from "../../utils";

const fmt = (v) => Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function CustomerDashboard() {
  const { data, error, loading } = useApi("/customer/dashboard/", { interval: POLL_MS });

  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;

  const { customer: c, wallet: w, summary: s } = data;
  return (
    <>
      <PageHeader title={`Hello, ${c.full_name.split(" ")[0]} 👋`} subtitle="Here is your wallet at a glance. Everything updates automatically." />

      {/* 1. Balance + account */}
      <div className="grid-hero mb">
        <div className="balance-card">
          <div className="balance-label">Available balance</div>
          <div className="balance-value">
            {fmt(w.available_balance)}
            <small>{w.currency}</small>
          </div>
          <div className="balance-meta">
            <div>
              <small>Wallet balance</small>
              <strong>{fmt(w.balance)}</strong>
            </div>
            <div>
              <small>On hold (pending)</small>
              <strong>{fmt(w.pending_hold)}</strong>
            </div>
            <div>
              <small>Wallet ID</small>
              <strong>{w.wallet_id}</strong>
            </div>
          </div>
          <div className="balance-actions">
            <Link to="/customer/pay" className="btn btn-white">
              <Send size={16} /> Make payment
            </Link>
            <Link to="/customer/transactions" className="btn btn-glass">
              <ArrowLeftRight size={16} /> View history
            </Link>
          </div>
        </div>

        <Card title="Account details">
          <dl className="details">
            <dt>Name</dt>
            <dd>{c.full_name}</dd>
            <dt>Mobile number</dt>
            <dd>{c.mobile}</dd>
            <dt>Wallet ID</dt>
            <dd><code>{w.wallet_id}</code></dd>
            <dt>Email</dt>
            <dd>{c.email || "—"}</dd>
            <dt>KYC level</dt>
            <dd>{c.kyc_level.replace("_", " ")}</dd>
            <dt>Member since</dt>
            <dd>{formatDate(c.member_since).split(",").slice(0, 2).join(",")}</dd>
          </dl>
        </Card>
      </div>

      {/* 2. Payment counts */}
      <div className="stats cols-4 mb">
        <StatCard label="Total transactions" value={s.total_count} icon={ListOrdered} sub={formatMoney(s.total_amount)} />
        <StatCard label="Successful payments" value={s.posted_count} icon={CheckCircle2} tone="success" sub={formatMoney(s.posted_amount)} />
        <StatCard label="Pending payments" value={s.pending_count} icon={Clock} tone="warning" sub={formatMoney(s.pending_amount)} />
        <StatCard label="Failed payments" value={s.failed_count} icon={XCircle} tone="danger" sub={formatMoney(s.failed_amount)} />
      </div>

      {/* 3. Recent activity */}
      <Card
        title="Recent transactions"
        subtitle="Your latest payments and their current status"
        flush
        actions={
          <Link to="/customer/transactions" className="link">
            View all <ArrowRight size={14} />
          </Link>
        }
      >
        <TransactionTable
          rows={data.recent_transactions}
          show={{ customer: false, merchant: true }}
          emptyText="You have not made any payments yet."
        />
      </Card>
    </>
  );
}
