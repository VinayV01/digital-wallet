import { Link } from "react-router-dom";
import { ShieldX } from "lucide-react";
import { useAuth } from "../auth";

export default function AccessDenied({ required }) {
  const { user } = useAuth();
  return (
    <div className="center-page">
      <div className="center-card">
        <ShieldX size={48} className="text-danger" />
        <h1>Access denied</h1>
        <p className="muted">
          You are signed in as a <strong>{user?.role?.toLowerCase()}</strong>. The{" "}
          <strong>{required === "ADMIN" ? "admin / operations" : required?.toLowerCase()}</strong> portal is not
          available for your role.
        </p>
        <Link className="btn btn-primary" to={user?.landing || "/login"}>
          Go to my dashboard
        </Link>
      </div>
    </div>
  );
}
