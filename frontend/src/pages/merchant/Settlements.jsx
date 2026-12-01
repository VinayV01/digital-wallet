import { Clock, Landmark, Layers, Wallet } from "lucide-react";
import { Alert, Card, Loading, PageHeader, StatCard } from "../../components/ui";
import TransactionTable from "../../components/TransactionTable";
import BatchList from "../../components/BatchList";
import { POLL_MS, formatMoney, useApi } from "../../utils";

export default function MerchantSettlements() {
  const { data, error, loading } = useApi("/merchant/settlements/", { interval: POLL_MS });
  if (loading && !data) return <Loading />;
  if (error && !data) return <Alert>{error}</Alert>;
  const t = data.totals;

  return (
    <>
      <PageHeader title="Settlements" subtitle="Simulated settlement of your payable balance. No real bank transfer takes place." />
      <div className="stats mb">
        <StatCard label="Total payable balance" value={formatMoney(t.payable_balance)} icon={Wallet} tone="success" />
        <StatCard label="Pending settlement" value={formatMoney(t.pending_settlement_amount)} icon={Clock} tone="warning" sub={`${data.pending_transactions.length} transactions`} />
        <StatCard label="Included in batches" value={formatMoney(t.settled_amount)} icon={Landmark} tone="info" />
        <StatCard label="Settlement batches" value={t.batch_count} icon={Layers} />
      </div>

      <Card title="Settlement history" flush className="mb">
        <BatchList batches={data.batches} />
      </Card>

      <Card title="Payments pending settlement" flush>
        <TransactionTable
          rows={data.pending_transactions}
          show={{ customer: true, merchant: false, settlement: true }}
          emptyText="All successful payments have been included in a settlement batch."
        />
      </Card>
    </>
  );
}
