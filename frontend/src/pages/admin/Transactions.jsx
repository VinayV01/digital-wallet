import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, RefreshCw, Search, Store, Tag, XCircle } from "lucide-react";
import Select, { CATEGORY_OPTIONS } from "../../components/Select";
import { api } from "../../api";
import { Alert, Card, ConfirmDialog, FilterBar, Loading, PageHeader, Spinner, Tabs, useToast } from "../../components/ui";
import TransactionTable from "../../components/TransactionTable";
import { POLL_MS, formatMoney, qs, useApi } from "../../utils";

export default function AdminTransactions() {
  const toast = useToast();
  const [params] = useSearchParams();
  const [status, setStatus] = useState(params.get("status") || "ALL");
  const [category, setCategory] = useState("ALL");
  const [merchantId, setMerchantId] = useState("ALL");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [action, setAction] = useState(null); // {txn, result}
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const { data, error, loading, reload } = useApi(
    `/admin/transactions/${qs({ status, category, merchant_id: merchantId, search, date_from: dateFrom, date_to: dateTo })}`,
    { interval: POLL_MS }
  );
  const merchants = useApi("/admin/merchants/");
  const counts = data?.status_counts;

  const tabs = [
    { value: "ALL", label: "All", count: counts?.total_count },
    { value: "PROVIDER_PENDING", label: "Pending", count: counts?.pending_count },
    { value: "LEDGER_POSTED", label: "Ledger posted", count: counts?.posted_count },
    { value: "FAILED", label: "Failed", count: counts?.failed_count },
  ];

  const run = async () => {
    setBusy(true);
    try {
      const res = await api(`/admin/transactions/${action.txn.transaction_id}/simulate/`, {
        method: "POST",
        body: { result: action.result, reason },
      });
      toast(res.detail, action.result === "SUCCESS" ? "success" : "warning");
      reload(true);
    } catch (e) {
      toast(e.message, "error");
      reload(true);
    } finally {
      setBusy(false);
      setAction(null);
      setReason("");
    }
  };

  const actions = (t) =>
    t.status === "PROVIDER_PENDING" ? (
      <div className="row-actions">
        <button className="btn btn-success btn-sm" onClick={() => setAction({ txn: t, result: "SUCCESS" })}>
          <CheckCircle2 size={14} /> Success
        </button>
        <button className="btn btn-danger-ghost btn-sm" onClick={() => setAction({ txn: t, result: "FAILED" })}>
          <XCircle size={14} /> Fail
        </button>
      </div>
    ) : (
      <span className="muted small">Done</span>
    );

  return (
    <>
      <PageHeader
        title="Transaction management"
        subtitle="All customer payments. Simulate the provider callback for pending payments."
        actions={
          <button className="btn btn-ghost" onClick={() => reload()}>
            {loading ? <Spinner size={16} /> : <RefreshCw size={16} />} Refresh
          </button>
        }
      />
      <Card flush>
        <div className="toolbar">
          <Tabs value={status} onChange={setStatus} options={tabs} />
          <FilterBar>
            <div className="search">
              <Search size={16} />
              <input placeholder="Search ID, customer, mobile or merchant" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={category} onChange={setCategory} options={CATEGORY_OPTIONS} icon={Tag} ariaLabel="Category" />
            <Select
              value={merchantId}
              onChange={setMerchantId}
              icon={Store}
              ariaLabel="Merchant"
              minWidth={190}
              options={[
                { value: "ALL", label: "All merchants" },
                ...(merchants.data || []).map((m) => ({ value: String(m.id), label: m.business_name, hint: m.merchant_code })),
              ]}
            />
            <label className="date-filter">
              <span>From</span> <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </label>
            <label className="date-filter">
              <span>To</span> <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </label>
          </FilterBar>
        </div>
        {error && <div className="card-body"><Alert>{error}</Alert></div>}
        {loading && !data ? (
          <Loading />
        ) : (
          <TransactionTable rows={data?.results} show={{ customer: true, merchant: true, settlement: true }} actions={actions} />
        )}
      </Card>

      <ConfirmDialog
        open={!!action}
        title={action?.result === "SUCCESS" ? "Simulate SUCCESS?" : "Simulate FAILURE?"}
        confirmText={action?.result === "SUCCESS" ? "Confirm success" : "Mark as failed"}
        tone={action?.result === "SUCCESS" ? "success" : "danger"}
        busy={busy}
        onCancel={() => {
          setAction(null);
          setReason("");
        }}
        onConfirm={run}
      >
        {action && (
          <>
            <p>
              <code>{action.txn.transaction_id}</code> — {formatMoney(action.txn.amount)} ({action.txn.category}) from{" "}
              <strong>{action.txn.customer_name}</strong> to <strong>{action.txn.merchant_name}</strong>.
            </p>
            {action.result === "SUCCESS" ? (
              <ul className="bullets">
                <li>Status becomes <strong>LEDGER_POSTED</strong></li>
                <li>Customer wallet is debited {formatMoney(action.txn.amount)}</li>
                <li>Merchant payable balance increases {formatMoney(action.txn.amount)}</li>
                <li>Two balanced ledger entries (debit + credit) are created</li>
              </ul>
            ) : (
              <>
                <ul className="bullets">
                  <li>Status becomes <strong>FAILED</strong></li>
                  <li>No wallet debit, no merchant credit, no ledger posting</li>
                </ul>
                <label className="field">
                  <span>Failure reason (optional)</span>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Provider declined (simulated)" />
                </label>
              </>
            )}
            <p className="muted small">This cannot be undone. A transaction can only be processed once.</p>
          </>
        )}
      </ConfirmDialog>
    </>
  );
}
