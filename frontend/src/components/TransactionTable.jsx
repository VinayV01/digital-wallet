import { EmptyState, StatusBadge } from "./ui";
import { formatMoney } from "../utils";

function DateCell({ value }) {
  const d = new Date(value);
  return (
    <>
      <div className="cell-main" style={{ fontWeight: 500 }}>
        {d.toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" })}
      </div>
      <div className="cell-sub">{d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</div>
    </>
  );
}

/** Small line under the payment status that says where the money is in settlement. */
function SettlementLine({ t }) {
  if (t.settlement_status === "PENDING_SETTLEMENT")
    return <div className="settle-line s-wait">Pending settlement</div>;
  if (t.settlement_status === "SETTLEMENT_SIMULATED_ONLY")
    return (
      <>
        <div className="settle-line s-done" title="SETTLEMENT_SIMULATED_ONLY">Settled (simulated)</div>
        <code className="batch-ref">{t.settlement_batch}</code>
      </>
    );
  return null;
}

/**
 * Responsive transaction table.
 * `show.settlement` adds the settlement state under each status.
 * `actions(txn)` renders an extra action cell (admin portal).
 */
export default function TransactionTable({
  rows,
  show = { customer: true, merchant: true, settlement: false },
  actions,
  emptyText = "No transactions match your filters.",
}) {
  if (!rows?.length) return <EmptyState title="No transactions" text={emptyText} />;
  // When both parties are shown (admin), merge them into one column to keep the table narrow.
  const both = show.customer && show.merchant;
  return (
    <div className="table-wrap">
      <table className={`table ${actions || both ? "table-wide" : ""}`}>
        <thead>
          <tr>
            <th>Transaction ID</th>
            {both ? (
              <th>Customer → Merchant</th>
            ) : (
              <>
                {show.customer && <th>Customer</th>}
                {show.merchant && <th>Merchant</th>}
              </>
            )}
            <th className="num">Amount</th>
            <th>Category</th>
            <th>Date</th>
            <th>Status</th>
            {actions && <th className="num">Action</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.transaction_id}>
              <td data-label="Transaction ID">
                <code>{t.transaction_id}</code>
              </td>
              {both && (
                <td data-label="Customer → Merchant">
                  <div className="cell-main" title={t.customer_mobile}>{t.customer_name}</div>
                  <div className="cell-sub">→ {t.merchant_name}</div>
                </td>
              )}
              {!both && show.customer && (
                <td data-label="Customer">
                  <div className="cell-main">{t.customer_name}</div>
                  <div className="cell-sub">{t.customer_mobile}</div>
                </td>
              )}
              {!both && show.merchant && (
                <td data-label="Merchant">
                  <div className="cell-main">{t.merchant_name}</div>
                  <div className="cell-sub">{t.merchant_code}</div>
                </td>
              )}
              <td data-label="Amount" className="num strong">
                {formatMoney(t.amount, t.currency)}
              </td>
              <td data-label="Category">
                <span className={`cat cat-${t.category_code?.toLowerCase()}`}>{t.category}</span>
              </td>
              <td data-label="Date">
                <DateCell value={t.created_at} />
              </td>
              <td data-label="Status">
                <div className="status-cell">
                  <StatusBadge status={t.status} />
                  {t.status === "FAILED" && t.failure_reason && <div className="cell-sub">{t.failure_reason}</div>}
                  {show.settlement && <SettlementLine t={t} />}
                </div>
              </td>
              {actions && (
                <td data-label="Action" className="num">
                  {actions(t)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
