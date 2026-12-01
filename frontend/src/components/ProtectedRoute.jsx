import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import AccessDenied from "../pages/AccessDenied";

/** Frontend guard (UX only). The backend enforces the same role on every API call. */
export default function ProtectedRoute({ role, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    return <Navigate to={`/login?role=${role}&next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (user.role !== role) return <AccessDenied required={role} />;
  return children;
}
