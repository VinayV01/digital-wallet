import { useState } from "react";
import { Search } from "lucide-react";
import { Alert, Card, EmptyState, FilterBar, Loading, PageHeader, StatusBadge } from "../../components/ui";
import { POLL_MS, formatMoney, qs, useApi } from "../../utils";

export default function AdminMerchants() {
  const [search, setSearch] = useState("");
  const { data, error, loading } = useApi(`/admin/merchants/${qs({ search })}`, { interval: POLL_MS * 2 });

  return (
    <>
      <PageHeader title="Merchants" subtitle="Registered merchants, POS status and payable balances." />
      <Card flush>
        <div className="toolbar">
          <FilterBar>
            <div className="search">
              <Search size={16} />
              <input placeholder="Search merchant name or ID" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </FilterBar>
        </div>
        {error && <div className="card-body"><Alert>{error}</Alert></div>}
        {loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <EmptyState title="No merchants found" />
        ) : (
          <div className="table-wrap">
            <table className="table table-wide">
              <thead>
                <tr>
                  <th>Merchant</th>
                  <th>Location</th>
                  <th>POS</th>
                  <th className="num">Transactions</th>
                  <th className="num">Payable balance</th>
                  <th className="num">Pending settlement</th>
                  <th className="num">Settled (simulated)</th>
                </tr>
              </thead>
              <tbody>
                {data.map((m) => (
                  <tr key={m.id}>
                    <td data-label="Merchant">
                      <div className="cell-main">{m.business_name}</div>
                      <div className="cell-sub">{m.merchant_code}</div>
                    </td>
                    <td data-label="Location">{m.location}</td>
                    <td data-label="POS"><StatusBadge status={m.pos_status} /></td>
                    <td data-label="Transactions" className="num">{m.txn_count}</td>
                    <td data-label="Payable balance" className="num strong">{formatMoney(m.payable_balance)}</td>
                    <td data-label="Pending settlement" className="num">{formatMoney(m.pending_settlement)}</td>
                    <td data-label="Settled (simulated)" className="num">{formatMoney(m.settled_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
