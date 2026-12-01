import { useState } from "react";
import { Search } from "lucide-react";
import { Alert, Card, EmptyState, FilterBar, Loading, PageHeader, StatusBadge } from "../../components/ui";
import { POLL_MS, formatDate, formatMoney, qs, useApi } from "../../utils";

export default function AdminCustomers() {
  const [search, setSearch] = useState("");
  const { data, error, loading } = useApi(`/admin/customers/${qs({ search })}`, { interval: POLL_MS * 2 });

  return (
    <>
      <PageHeader title="Customers" subtitle="Registered customers and their wallets." />
      <Card flush>
        <div className="toolbar">
          <FilterBar>
            <div className="search">
              <Search size={16} />
              <input placeholder="Search name, mobile or wallet ID" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </FilterBar>
        </div>
        {error && <div className="card-body"><Alert>{error}</Alert></div>}
        {loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <EmptyState title="No customers found" />
        ) : (
          <div className="table-wrap">
            <table className="table table-wide">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Mobile</th>
                  <th>Wallet ID</th>
                  <th className="num">Wallet balance</th>
                  <th className="num">Transactions</th>
                  <th>Status</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Customer">
                      <div className="cell-main">{c.full_name}</div>
                      <div className="cell-sub">{c.email}</div>
                    </td>
                    <td data-label="Mobile">{c.mobile}</td>
                    <td data-label="Wallet ID"><code>{c.wallet_id}</code></td>
                    <td data-label="Wallet balance" className="num strong">{formatMoney(c.balance)}</td>
                    <td data-label="Transactions" className="num">{c.txn_count}</td>
                    <td data-label="Status"><StatusBadge status={c.is_active ? "ACTIVE" : "INACTIVE"} /></td>
                    <td data-label="Joined">{formatDate(c.created_at)}</td>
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
