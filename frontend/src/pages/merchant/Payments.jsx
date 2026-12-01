import { useState } from "react";
import { Landmark, RefreshCw, Search, Tag } from "lucide-react";
import Select, { CATEGORY_OPTIONS } from "../../components/Select";
import { Alert, Card, FilterBar, Loading, PageHeader, Spinner, Tabs } from "../../components/ui";
import TransactionTable from "../../components/TransactionTable";
import { POLL_MS, qs, useApi } from "../../utils";
import { STATUS_TABS } from "../customer/Transactions";

export default function MerchantPayments() {
  const [status, setStatus] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [settlement, setSettlement] = useState("ALL");
  const [search, setSearch] = useState("");
  const { data, error, loading, reload } = useApi(
    `/merchant/transactions/${qs({ status, category, search, settlement_status: settlement })}`,
    { interval: POLL_MS }
  );

  return (
    <>
      <PageHeader
        title="Incoming payments"
        subtitle="Payments initiated by customers. Status updates appear automatically after operations processes them."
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
              <input placeholder="Search transaction ID or customer" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={category} onChange={setCategory} options={CATEGORY_OPTIONS} icon={Tag} ariaLabel="Category" />
            <Select
              value={settlement}
              onChange={setSettlement}
              icon={Landmark}
              ariaLabel="Settlement state"
              minWidth={200}
              options={[
                { value: "ALL", label: "Any settlement state" },
                { value: "PENDING_SETTLEMENT", label: "Pending settlement", dot: "#d97706" },
                { value: "SETTLEMENT_SIMULATED_ONLY", label: "In settlement batch", dot: "#0284c7" },
                { value: "NOT_ELIGIBLE", label: "Not eligible", hint: "Pending or failed payments", dot: "#9ca3af" },
              ]}
            />
          </FilterBar>
        </div>
        {error && <div className="card-body"><Alert>{error}</Alert></div>}
        {loading && !data ? <Loading /> : <TransactionTable rows={data} show={{ customer: true, merchant: false, settlement: true }} />}
      </Card>
    </>
  );
}
