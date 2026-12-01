import { Fragment, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { EmptyState, StatusBadge } from "./ui";
import { formatDate, formatMoney } from "../utils";

export default function BatchList({ batches, showMerchant = false }) {
  const [open, setOpen] = useState(null);
  if (!batches?.length)
    return <EmptyState title="No settlement batches yet" text="Batches appear here once operations runs a settlement." />;
  return (
    <div className="table-wrap">
      <table className={`table ${showMerchant ? "table-wide" : ""}`}>
        <thead>
          <tr>
            <th />
            <th>Batch reference</th>
            {showMerchant && <th>Merchant</th>}
            <th className="num">Transactions</th>
            <th className="num">Settlement amount</th>
            <th>Status</th>
            <th>Created</th>
          </tr>
        </thead>
        <tbody>
          {batches.map((b) => (
            <Fragment key={b.batch_ref}>
              <tr className="clickable" onClick={() => setOpen(open === b.batch_ref ? null : b.batch_ref)}>
                <td data-label="Details">{open === b.batch_ref ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                <td data-label="Batch reference"><code>{b.batch_ref}</code></td>
                {showMerchant && (
                  <td data-label="Merchant">
                    <div className="cell-main">{b.merchant_name}</div>
                    <div className="cell-sub">{b.merchant_code}</div>
                  </td>
                )}
                <td data-label="Transactions" className="num">{b.transaction_count}</td>
                <td data-label="Settlement amount" className="num strong">{formatMoney(b.total_amount, b.currency)}</td>
                <td data-label="Status"><StatusBadge status={b.status} /></td>
                <td data-label="Created">{formatDate(b.created_at)}</td>
              </tr>
              {open === b.batch_ref && (
                <tr className="sub-row">
                  <td colSpan={showMerchant ? 7 : 6}>
                    <div className="sub-list">
                      {b.transactions.map((t) => (
                        <div key={t.transaction_id} className="sub-item">
                          <code>{t.transaction_id}</code>
                          <span>{t.category}</span>
                          <span className="muted">{formatDate(t.created_at)}</span>
                          <strong>{formatMoney(t.amount)}</strong>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
