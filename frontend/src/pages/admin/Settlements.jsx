import { useState } from "react";
import { Clock, Landmark, Layers, PlayCircle } from "lucide-react";
import { api } from "../../api";
import { Alert, Card, ConfirmDialog, EmptyState, Loading, PageHeader, StatCard, StatusBadge, useToast } from "../../components/ui";
import BatchList from "../../components/BatchList";
import { POLL_MS, formatMoney, useApi } from "../../utils";

export default function AdminSettlements() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/settlements/", { interval: POLL_MS });
  const [target, setTarget] = useState(null); // null = closed, {all:true} or merchant row
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;
  const s = data.summary;

  const run = async () => {
    setBusy(true);
    try {
      const res = await api("/admin/settlements/", {
        method: "POST",
        body: target.all ? {} : { merchant_id: target.merchant_id },
      });
      toast(res.detail);
    } catch (e) {
      toast(e.message, e.status === 409 ? "warning" : "error");
    } finally {
      setBusy(false);
      setTarget(null);
      reload(true);
    }
  };

  const eligibleTotal = data.eligible.reduce((a, r) => a + Number(r.total_amount), 0);

  return (
    <>
      <PageHeader
        title="Settlement batches"
        subtitle="Bundle LEDGER_POSTED payments into simulated settlement batches. No real bank transfer occurs."
        actions={
          <button className="btn btn-primary" onClick={() => setTarget({ all: true })}>
            <PlayCircle size={16} /> Run settlement (all merchants)
          </button>
        }
      />

      <div className="stats mb">
        <StatCard label="Batches created" value={s.batch_count} icon={Layers} />
        <StatCard label="Settled (simulated)" value={formatMoney(s.settled_amount)} icon={Landmark} tone="info" sub={`${s.settled_txn_count} transactions`} />
        <StatCard label="Eligible for settlement" value={formatMoney(s.pending_settlement_amount)} icon={Clock} tone="warning" sub={`${s.pending_settlement_count} transactions`} />
      </div>

      <Card title="Eligible transactions by merchant" flush className="mb">
        {data.eligible.length === 0 ? (
          <EmptyState
            title="Nothing to settle"
            text="All LEDGER_POSTED transactions are already in a settlement batch. Pending and failed payments are never eligible."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Merchant</th>
                  <th className="num">Eligible transactions</th>
                  <th className="num">Settlement amount</th>
                  <th className="num">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.eligible.map((r) => (
                  <tr key={r.merchant_id}>
                    <td data-label="Merchant">
                      <div className="cell-main">{r.merchant_name}</div>
                      <div className="cell-sub">{r.merchant_code}</div>
                    </td>
                    <td data-label="Eligible transactions" className="num">{r.transaction_count}</td>
                    <td data-label="Settlement amount" className="num strong">{formatMoney(r.total_amount)}</td>
                    <td data-label="Action" className="num">
                      <button className="btn btn-ghost btn-sm" onClick={() => setTarget(r)}>
                        Create batch
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Batch history" flush>
        <BatchList batches={data.batches} showMerchant />
      </Card>

      <ConfirmDialog
        open={!!target}
        title="Create settlement batch?"
        confirmText="Create batch"
        busy={busy}
        onCancel={() => setTarget(null)}
        onConfirm={run}
      >
        {target?.all ? (
          <p>
            Creates one batch per merchant for <strong>all</strong> eligible transactions (
            {formatMoney(eligibleTotal)} across {data.eligible.length} merchant(s)).
          </p>
        ) : (
          <p>
            Settle <strong>{target?.transaction_count}</strong> transaction(s) for <strong>{target?.merchant_name}</strong> totalling{" "}
            <strong>{formatMoney(target?.total_amount)}</strong>.
          </p>
        )}
        <p className="muted small">
          Batch status will be <StatusBadge status="SETTLEMENT_SIMULATED_ONLY" />. Each transaction can only ever be in one batch.
        </p>
      </ConfirmDialog>
    </>
  );
}
