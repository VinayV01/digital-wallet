import { useState } from "react";
import { Scale, Search, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import Select from "../../components/Select";
import { Alert, Card, EmptyState, FilterBar, Loading, PageHeader, StatCard, StatusBadge } from "../../components/ui";
import { POLL_MS, formatMoney, qs, useApi } from "../../utils";

export default function AdminLedger() {
  const [accountType, setAccountType] = useState("ALL");
  const [search, setSearch] = useState("");
  const { data, error, loading } = useApi(`/admin/ledger/${qs({ account_type: accountType, search })}`, { interval: POLL_MS });

  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;
  const t = data.totals;

  return (
    <>
      <PageHeader
        title="Ledger inspector"
        subtitle="Double-entry journal. Every successful payment debits the customer wallet and credits the merchant payable."
      />

      <div className="stats mb">
        <StatCard label="Total debit" value={formatMoney(t.total_debit)} icon={TrendingDown} />
        <StatCard label="Total credit" value={formatMoney(t.total_credit)} icon={TrendingUp} />
        <StatCard label="Difference" value={formatMoney(t.difference)} icon={Scale} tone={t.status === "BALANCED" ? "success" : "danger"} />
        <div className={`stat tone-${t.status === "BALANCED" ? "success" : "danger"}`}>
          <div className="stat-top"><span className="stat-label">Ledger status</span></div>
          <div className="stat-value"><StatusBadge status={t.status} /></div>
          <div className="stat-sub">{t.entry_count} entries</div>
        </div>
      </div>

      <Card flush>
        <div className="toolbar">
          <FilterBar>
            <div className="search">
              <Search size={16} />
              <input placeholder="Search transaction, journal or account" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select
              value={accountType}
              onChange={setAccountType}
              icon={Wallet}
              ariaLabel="Account type"
              minWidth={190}
              options={[
                { value: "ALL", label: "All accounts" },
                { value: "CUSTOMER_WALLET", label: "Customer wallet", hint: "Debited on success" },
                { value: "MERCHANT_PAYABLE", label: "Merchant payable", hint: "Credited on success" },
              ]}
            />
            <span className="muted small">
              Filtered: Dr {formatMoney(data.filtered_totals.total_debit)} · Cr {formatMoney(data.filtered_totals.total_credit)}
            </span>
          </FilterBar>
        </div>
        {!data.results.length ? (
          <EmptyState title="No ledger entries" text="Entries are created when operations simulates a successful payment." />
        ) : (
          <div className="table-wrap">
            <table className="table table-wide">
              <thead>
                <tr>
                  <th>Entry</th>
                  <th>Transaction &amp; description</th>
                  <th>Account</th>
                  <th className="num">Debit</th>
                  <th className="num">Credit</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((e) => {
                  const d = new Date(e.created_at);
                  return (
                    <tr key={e.id}>
                      <td data-label="Entry">
                        <code>{e.entry_id}</code>
                        <div className="cell-sub">{e.journal_ref}</div>
                      </td>
                      <td data-label="Transaction" className="wrap">
                        <code>{e.transaction_ref}</code>
                        <div className="cell-sub ledger-desc">{e.description}</div>
                      </td>
                      <td data-label="Account">
                        <div className="cell-main">{e.account_name.split(" - ")[0]}</div>
                        <div className="cell-sub">{e.account_name.split(" - ")[1]} · {e.account_ref}</div>
                      </td>
                      <td data-label="Debit" className="num">
                        {Number(e.debit) ? <span className="dr">{formatMoney(e.debit, e.currency)}</span> : <span className="muted">—</span>}
                      </td>
                      <td data-label="Credit" className="num">
                        {Number(e.credit) ? <span className="cr">{formatMoney(e.credit, e.currency)}</span> : <span className="muted">—</span>}
                      </td>
                      <td data-label="Date">
                        <div className="cell-main" style={{ fontWeight: 500 }}>
                          {d.toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" })}
                        </div>
                        <div className="cell-sub">{d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</div>
                      </td>
                    </tr>
                  );
                })}
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
