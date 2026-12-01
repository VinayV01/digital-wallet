import { useState } from "react";
import { RefreshCw, Search, Tag } from "lucide-react";
import Select, { CATEGORY_OPTIONS } from "../../components/Select";
import { Alert, Card, FilterBar, Loading, PageHeader, Spinner, Tabs } from "../../components/ui";
import TransactionTable from "../../components/TransactionTable";
import { POLL_MS, qs, useApi } from "../../utils";

export const STATUS_TABS = [
  { value: "ALL", label: "All" },
  { value: "PROVIDER_PENDING", label: "Pending" },
  { value: "LEDGER_POSTED", label: "Successful" },
  { value: "FAILED", label: "Failed" },
];

export default function CustomerTransactions() {
  const [status, setStatus] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const { data, error, loading, reload } = useApi(
    `/customer/transactions/${qs({ status, category, search })}`,
    { interval: POLL_MS }
  );

  return (
    <>
      <PageHeader
        title="Transaction history"
        subtitle="Track the status of every payment you made. Refreshes automatically."
        actions={
          <button className="btn btn-ghost" onClick={() => reload()}>
            {loading ? <Spinner size={16} /> : <RefreshCw size={16} />} Refresh
          </button>
        }
      />
      <Card flush>
        <div className="toolbar">
          <Tabs value={status} onChange={setStatus} options={STATUS_TABS} />
          <FilterBar>
            <div className="search">
              <Search size={16} />
              <input placeholder="Search by transaction ID or merchant" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={category} onChange={setCategory} options={CATEGORY_OPTIONS} icon={Tag} ariaLabel="Category" />
          </FilterBar>
        </div>
        {error && <div className="card-body"><Alert>{error}</Alert></div>}
        {loading && !data ? <Loading /> : <TransactionTable rows={data} show={{ customer: false, merchant: true }} />}
      </Card>
    </>
  );
}
