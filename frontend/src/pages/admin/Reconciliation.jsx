import { useState } from "react";
import { AlertTriangle, CheckCircle2, PlayCircle } from "lucide-react";
import { api } from "../../api";
import { Alert, Card, EmptyState, Loading, PageHeader, Spinner, StatusBadge, useToast } from "../../components/ui";
import { formatDate, formatMoney, useApi } from "../../utils";

export default function AdminReconciliation() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi("/admin/reconciliation/");
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const r = await api("/admin/reconciliation/", { method: "POST" });
      toast(
        r.overall_status === "MATCHED" ? "Reconciliation complete: everything matches." : "Reconciliation found mismatches.",
        r.overall_status === "MATCHED" ? "success" : "error"
      );
      reload(true);
    } catch (e) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;
  const latest = data[0];
  const ok = latest?.overall_status === "MATCHED";

  return (
    <>
      <PageHeader
        title="Reconciliation"
        subtitle="Compare successful transactions, ledger entries, debit/credit totals and settlement batches."
        actions={
          <button className="btn btn-primary" onClick={run} disabled={busy}>
            {busy ? <Spinner size={16} /> : <PlayCircle size={16} />} Run reconciliation
          </button>
        }
      />

      {!latest ? (
        <Card>
          <EmptyState title="No reconciliation yet" text="Run a reconciliation to verify transaction, ledger and settlement consistency." />
        </Card>
      ) : (
        <>
          <div className={`recon-banner ${ok ? "ok" : "bad"} mb`}>
            {ok ? <CheckCircle2 size={28} /> : <AlertTriangle size={28} />}
            <div>
              <strong>{ok ? "All records reconcile" : "Mismatch detected — review the issues below"}</strong>
              <div className="small">
                <code>{latest.run_ref}</code> · {formatDate(latest.created_at)} · by {latest.run_by}
              </div>
            </div>
          </div>

          <div className="stats mb">
            <div className="stat">
              <span className="stat-label">Transactions vs ledger</span>
              <div className="stat-value"><StatusBadge status={latest.transaction_status} /></div>
              <div className="stat-sub">{latest.posted_txn_count} posted · {formatMoney(latest.posted_txn_total)}</div>
            </div>
            <div className="stat">
              <span className="stat-label">Debit / credit</span>
              <div className="stat-value"><StatusBadge status={latest.ledger_status} /></div>
              <div className="stat-sub">Dr {formatMoney(latest.total_debit)} · Cr {formatMoney(latest.total_credit)}</div>
            </div>
            <div className="stat">
              <span className="stat-label">Settlement</span>
              <div className="stat-value"><StatusBadge status={latest.settlement_status} /></div>
              <div className="stat-sub">Settled {formatMoney(latest.settled_total)}</div>
            </div>
            <div className="stat">
              <span className="stat-label">Merchant payable total</span>
              <div className="stat-value small-value">{formatMoney(latest.merchant_payable_total)}</div>
            </div>
          </div>

          {latest.issues.length > 0 && (
            <Alert type="error">
              <strong>{latest.issues.length} issue(s) found:</strong>
              <ul className="bullets">
                {latest.issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </Alert>
          )}

          <Card title="Checks performed" flush className="mb">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Check</th>
                    <th>Expected</th>
                    <th>Actual</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {latest.checks.map((c) => (
                    <tr key={c.name}>
                      <td data-label="Check" className="wrap">{c.name}</td>
                      <td data-label="Expected">{c.expected}</td>
                      <td data-label="Actual">{c.actual}</td>
                      <td data-label="Result"><StatusBadge status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Reconciliation history" flush>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Run</th>
                    <th>Overall</th>
                    <th>Ledger</th>
                    <th>Settlement</th>
                    <th className="num">Posted volume</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((r) => (
                    <tr key={r.run_ref}>
                      <td data-label="Run"><code>{r.run_ref}</code></td>
                      <td data-label="Overall"><StatusBadge status={r.overall_status} /></td>
                      <td data-label="Ledger"><StatusBadge status={r.ledger_status} /></td>
                      <td data-label="Settlement"><StatusBadge status={r.settlement_status} /></td>
                      <td data-label="Posted volume" className="num">{formatMoney(r.posted_txn_total)}</td>
                      <td data-label="Date">{formatDate(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
