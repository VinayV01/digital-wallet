import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";

import CustomerDashboard from "./pages/customer/Dashboard";
import CustomerPay from "./pages/customer/Pay";
import CustomerTransactions from "./pages/customer/Transactions";

import MerchantDashboard from "./pages/merchant/Dashboard";
import MerchantPayments from "./pages/merchant/Payments";
import MerchantSettlements from "./pages/merchant/Settlements";

import AdminDashboard from "./pages/admin/Dashboard";
import AdminTransactions from "./pages/admin/Transactions";
import AdminCustomers from "./pages/admin/Customers";
import AdminMerchants from "./pages/admin/Merchants";
import AdminSettlements from "./pages/admin/Settlements";
import AdminLedger from "./pages/admin/Ledger";
import AdminReconciliation from "./pages/admin/Reconciliation";

function Portal({ role }) {
  return (
    <ProtectedRoute role={role}>
      <Layout role={role} />
    </ProtectedRoute>
  );
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={user ? user.landing : "/login"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/customer/login" element={<Login presetRole="CUSTOMER" />} />
      <Route path="/merchant/login" element={<Login presetRole="MERCHANT" />} />
      <Route path="/admin/login" element={<Login presetRole="ADMIN" />} />

      <Route path="/customer" element={<Portal role="CUSTOMER" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<CustomerDashboard />} />
        <Route path="pay" element={<CustomerPay />} />
        <Route path="transactions" element={<CustomerTransactions />} />
      </Route>

      <Route path="/merchant" element={<Portal role="MERCHANT" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<MerchantDashboard />} />
        <Route path="payments" element={<MerchantPayments />} />
        <Route path="settlements" element={<MerchantSettlements />} />
      </Route>

      <Route path="/admin" element={<Portal role="ADMIN" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="transactions" element={<AdminTransactions />} />
        <Route path="customers" element={<AdminCustomers />} />
        <Route path="merchants" element={<AdminMerchants />} />
        <Route path="settlements" element={<AdminSettlements />} />
        <Route path="ledger" element={<AdminLedger />} />
        <Route path="reconciliation" element={<AdminReconciliation />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
