import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Clock, Droplets, Inbox, Landmark, Power, UtensilsCrossed, Wallet } from "lucide-react";
import { api } from "../../api";
import { Alert, Card, ConfirmDialog, Loading, PageHeader, StatCard, StatusBadge, useToast } from "../../components/ui";
import TransactionTable from "../../components/TransactionTable";
import { POLL_MS, formatMoney, useApi } from "../../utils";

const CAT_ICON = { FOOD: UtensilsCrossed, WATER: Droplets };

export default function MerchantDashboard() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/merchant/dashboard/", { interval: POLL_MS });
  const [posDialog, setPosDialog] = useState(false);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;

  const { merchant: m, summary: s, settlement: st } = data;
  const nextPos = m.pos_status === "ONLINE" ? "OFFLINE" : "ONLINE";
  const catTotal = data.categories.reduce((a, c) => a + c.count, 0) || 1;

  const togglePos = async () => {
    setBusy(true);
    try {
      await api("/merchant/pos-status/", { method: "POST", body: { pos_status: nextPos } });
      toast(`POS is now ${nextPos}.`);
      reload(true);
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
      setPosDialog(false);
    }
  };

  return (
    <>
      <PageHeader
        title={m.business_name}
        subtitle={
          <>
            Merchant ID <code>{m.merchant_code}</code> · {m.location}
          </>
        }
        actions={
          <div className="pos">
            <span className="muted small">POS</span>
            <StatusBadge status={m.pos_status} />
            <button className="btn btn-ghost btn-sm" onClick={() => setPosDialog(true)}>
              <Power size={14} /> Go {nextPos.toLowerCase()}
            </button>
          </div>
        }
      />

      {error && <Alert type="warning">Live refresh failed: {error}</Alert>}

      {/* 1. Money owed + payment counts */}
      <div className="stats cols-4 mb">
        <StatCard label="Total payable amount" value={formatMoney(st.payable_balance)} icon={Wallet} tone="success" sub="Only ledger-posted payments" />
        <StatCard label="Successful payments" value={s.posted_count} icon={CheckCircle2} tone="success" sub={formatMoney(s.posted_amount)} />
        <StatCard label="Pending payments" value={s.pending_count} icon={Clock} tone="warning" sub={`${formatMoney(s.pending_amount)} · awaiting confirmation`} />
        <StatCard label="Total incoming payments" value={s.total_count} icon={Inbox} tone="neutral" sub={`${s.failed_count} failed · ${formatMoney(s.total_amount)}`} />
      </div>

      {/* 2. Settlement + categories */}
      <div className="grid-2 mb">
        <Card
          title="Settlement overview"
          subtitle="How much of your payable has been batched"
          actions={<Link to="/merchant/settlements" className="link">Details <ArrowRight size={14} /></Link>}
        >
          <div className="summary-row"><span>Waiting for settlement</span><strong>{formatMoney(st.pending_settlement_amount)}</strong></div>
          <div className="summary-row"><span>Included in settlement batches</span><strong>{formatMoney(st.settled_amount)}</strong></div>
          <div className="summary-row"><span>Settlement batches</span><strong>{st.batch_count}</strong></div>
          <div className="summary-row summary-total">
            <span><Landmark size={14} style={{ verticalAlign: -2 }} /> Total payable</span>
            <strong>{formatMoney(st.payable_balance)}</strong>
          </div>
        </Card>

        <Card title="Payment categories" subtitle="Share of payments by category">
          <div className="cat-stats">
            {["FOOD", "WATER"].map((code) => {
              const c = data.categories.find((x) => x.code === code) || {
                name: code === "FOOD" ? "Food" : "Water", count: 0, posted_amount: "0",
              };
              const Icon = CAT_ICON[code];
              return (
                <div key={code} className={`cat-stat cat-${code.toLowerCase()}`}>
                  <span className="cat-ico"><Icon size={19} /></span>
                  <div className="grow">
                    <strong>{c.name}</strong>
                    <div className="muted small">{c.count} payments</div>
                    <div className="progress"><i style={{ width: `${(c.count / catTotal) * 100}%` }} /></div>
                  </div>
                  <div className="amt">
                    {formatMoney(c.posted_amount)}
                    <div className="muted small" style={{ fontWeight: 500 }}>posted</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* 3. Recent activity */}
      <Card
        title="Recent payments"
        subtitle="Updates automatically when operations confirms a payment"
        flush
        actions={<Link to="/merchant/payments" className="link">View all <ArrowRight size={14} /></Link>}
      >
        <TransactionTable rows={data.recent_transactions} show={{ customer: true, merchant: false, settlement: true }} emptyText="No customer payments yet." />
      </Card>

      <ConfirmDialog
        open={posDialog}
        title={`Set POS ${nextPos.toLowerCase()}?`}
        confirmText={`Go ${nextPos.toLowerCase()}`}
        tone={nextPos === "OFFLINE" ? "danger" : "primary"}
        busy={busy}
        onCancel={() => setPosDialog(false)}
        onConfirm={togglePos}
      >
        {nextPos === "OFFLINE"
          ? "Customers will not be able to pay you while your POS is offline."
          : "Customers will be able to select you and make payments again."}
      </ConfirmDialog>
    </>
  );
}
