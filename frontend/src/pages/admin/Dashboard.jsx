import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Coins,
  ListOrdered,
  Store,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { Alert, Card, EmptyState, Loading, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import TransactionTable from "../../components/TransactionTable";
import { POLL_MS, formatDate, formatMoney, useApi } from "../../utils";

const C = { posted: "#16a34a", pending: "#f59e0b", failed: "#ef4444", food: "#ea580c", water: "#0284c7" };
const tooltipStyle = { borderRadius: 10, border: "1px solid #eceef3", boxShadow: "0 8px 24px rgba(16,24,40,.08)", fontSize: 12 };

export default function AdminDashboard() {
  const { data, error, loading } = useApi("/admin/dashboard/", { interval: POLL_MS });
  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;

  const s = data.summary;
  const st = data.settlement;
  const recon = data.last_reconciliation;
  const pie = [
    { name: "Ledger posted", value: s.posted_count, color: C.posted },
    { name: "Pending", value: s.pending_count, color: C.pending },
    { name: "Failed", value: s.failed_count, color: C.failed },
  ].filter((x) => x.value > 0);
  const daily = data.daily.map((d) => ({
    ...d,
    label: new Date(d.date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }),
  }));

  return (
    <>
      <PageHeader title="Operations dashboard" subtitle="Follow the three steps below to move payments from pending to reconciled." />

      {/* 1. What needs to be done */}
      <h3 className="section-title">Payment workflow</h3>
      <div className="flow mb">
        <div className={`flow-step ${s.pending_count ? "attn" : ""}`}>
          <div className="flow-head"><span className="flow-num">1</span><strong>Process payments</strong></div>
          <div className="flow-value">{s.pending_count} <span className="muted small" style={{ fontWeight: 500 }}>pending</span></div>
          <p>Simulate the provider result (success or failure) for each pending payment.</p>
          <Link to="/admin/transactions?status=PROVIDER_PENDING" className={`btn btn-sm ${s.pending_count ? "btn-primary" : "btn-ghost"}`}>
            Open queue <ArrowRight size={14} />
          </Link>
        </div>
        <div className={`flow-step ${st.pending_settlement_count ? "attn" : ""}`}>
          <div className="flow-head"><span className="flow-num">2</span><strong>Settle merchants</strong></div>
          <div className="flow-value">
            {formatMoney(st.pending_settlement_amount)}
          </div>
          <p>{st.pending_settlement_count} posted payment(s) ready to be grouped into a settlement batch.</p>
          <Link to="/admin/settlements" className={`btn btn-sm ${st.pending_settlement_count ? "btn-primary" : "btn-ghost"}`}>
            Run settlement <ArrowRight size={14} />
          </Link>
        </div>
        <div className="flow-step">
          <div className="flow-head"><span className="flow-num">3</span><strong>Reconcile</strong></div>
          <div className="flow-value">
            {recon ? <StatusBadge status={recon.overall_status} /> : <span className="muted small">Not run yet</span>}
          </div>
          <p>{recon ? `Last run ${formatDate(recon.created_at)} · ${recon.issues.length} issue(s)` : "Verify transactions, ledger and settlements match."}</p>
          <Link to="/admin/reconciliation" className="btn btn-sm btn-ghost">
            Reconcile <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      {/* 2. Key numbers */}
      <h3 className="section-title">Overview</h3>
      <div className="stats cols-4 mb">
        <StatCard label="Total payment volume" value={formatMoney(s.total_amount)} icon={Coins} sub={`${s.total_count} transactions`} />
        <StatCard label="Merchant payable" value={formatMoney(data.merchant_payable_total)} icon={Wallet} tone="success" sub="Owed to merchants" />
        <StatCard label="Customers" value={data.counts.customers} icon={Users} tone="neutral" />
        <StatCard label="Merchants" value={data.counts.merchants} icon={Store} tone="neutral" />
        <StatCard label="Total transactions" value={s.total_count} icon={ListOrdered} tone="info" />
        <StatCard label="Successful" value={s.posted_count} icon={CheckCircle2} tone="success" sub={formatMoney(s.posted_amount)} />
        <StatCard label="Pending" value={s.pending_count} icon={Clock} tone="warning" sub={formatMoney(s.pending_amount)} />
        <StatCard label="Failed" value={s.failed_count} icon={XCircle} tone="danger" sub={formatMoney(s.failed_amount)} />
      </div>

      {/* 3. Trends */}
      <div className="grid-chart mb">
        <Card title="Payment volume" subtitle="Last 7 days, by status (LRD)">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={daily} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eceef3" />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#6b7280" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: "#6b7280" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => formatMoney(v)} contentStyle={tooltipStyle} cursor={{ fill: "#f5f6fa" }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="posted" name="Posted" stackId="a" fill={C.posted} maxBarSize={36} />
              <Bar dataKey="pending" name="Pending" stackId="a" fill={C.pending} maxBarSize={36} />
              <Bar dataKey="failed" name="Failed" stackId="a" fill={C.failed} radius={[6, 6, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Status split" subtitle="Share of all transactions">
          {pie.length ? (
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie data={pie} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={3} stroke="none">
                  {pie.map((p) => <Cell key={p.name} fill={p.color} />)}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No transactions yet" />
          )}
        </Card>
      </div>

      {/* 4. Health checks */}
      <div className="grid-3 mb">
        <Card title="Settlement summary" actions={<Link className="link" to="/admin/settlements">Open <ArrowRight size={14} /></Link>}>
          <div className="summary-row"><span>Batches created</span><strong>{st.batch_count}</strong></div>
          <div className="summary-row"><span>Settled (simulated)</span><strong>{formatMoney(st.settled_amount)}</strong></div>
          <div className="summary-row"><span>Waiting for settlement</span><strong>{formatMoney(st.pending_settlement_amount)}</strong></div>
          <div className="summary-row"><span>Last batch</span><strong>{st.last_batch_ref ? <code>{st.last_batch_ref}</code> : "—"}</strong></div>
        </Card>
        <Card title="Ledger" actions={<Link className="link" to="/admin/ledger">Inspect <ArrowRight size={14} /></Link>}>
          <div className="summary-row"><span>Status</span><strong><StatusBadge status={data.ledger.status} /></strong></div>
          <div className="summary-row"><span>Total debit</span><strong>{formatMoney(data.ledger.total_debit)}</strong></div>
          <div className="summary-row"><span>Total credit</span><strong>{formatMoney(data.ledger.total_credit)}</strong></div>
          <div className="summary-row"><span>Entries</span><strong>{data.ledger.entry_count}</strong></div>
        </Card>
        <Card title="By category">
          {data.categories.length ? (
            data.categories.map((c) => (
              <div key={c.code} className="summary-row">
                <span><span className={`cat cat-${c.code.toLowerCase()}`}>{c.name}</span> {c.count} payments</span>
                <strong>{formatMoney(c.amount)}</strong>
              </div>
            ))
          ) : (
            <p className="muted small">No payments yet.</p>
          )}
        </Card>
      </div>

      {/* 5. Queue */}
      <Card
        title="Awaiting provider result"
        subtitle="Most recent pending payments"
        flush
        actions={<Link className="link" to="/admin/transactions?status=PROVIDER_PENDING">Process all <ArrowRight size={14} /></Link>}
      >
        <TransactionTable rows={data.recent_pending} emptyText="No pending payments. 🎉" />
      </Card>
    </>
  );
}
