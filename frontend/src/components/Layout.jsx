import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  BookOpenCheck,
  ChevronRight,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  Send,
  Store,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../auth";

// Menu groups are ordered the way each role actually works.
const NAV = {
  CUSTOMER: {
    title: "Customer Portal",
    groups: [
      {
        label: "Wallet",
        items: [
          { to: "/customer/dashboard", label: "Dashboard", icon: LayoutDashboard },
          { to: "/customer/pay", label: "Make Payment", icon: Send },
          { to: "/customer/transactions", label: "Transaction History", icon: ArrowLeftRight },
        ],
      },
    ],
  },
  MERCHANT: {
    title: "Merchant Portal",
    groups: [
      {
        label: "Business",
        items: [
          { to: "/merchant/dashboard", label: "Dashboard", icon: LayoutDashboard },
          { to: "/merchant/payments", label: "Incoming Payments", icon: ArrowLeftRight },
          { to: "/merchant/settlements", label: "Settlements", icon: Landmark },
        ],
      },
    ],
  },
  ADMIN: {
    title: "Operations Portal",
    groups: [
      { label: "Overview", items: [{ to: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
      {
        label: "Payment workflow",
        items: [
          { to: "/admin/transactions", label: "1. Transactions", icon: ArrowLeftRight },
          { to: "/admin/settlements", label: "2. Settlements", icon: Landmark },
          { to: "/admin/reconciliation", label: "3. Reconciliation", icon: Scale },
        ],
      },
      {
        label: "Records",
        items: [
          { to: "/admin/ledger", label: "Ledger Inspector", icon: BookOpenCheck },
          { to: "/admin/customers", label: "Customers", icon: Users },
          { to: "/admin/merchants", label: "Merchants", icon: Store },
        ],
      },
    ],
  },
};

function initials(name = "") {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "U";
}

export default function Layout({ role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const nav = NAV[role];
  const current = nav.groups.flatMap((g) => g.items).find((i) => pathname.startsWith(i.to));

  // Mobile menu: freeze the page behind it while open, close on Esc and on navigation.
  useEffect(() => {
    document.body.classList.toggle("menu-open", open);
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("menu-open");
    };
  }, [open]);

  // On every page change: close the mobile menu and start the new page at the top.
  const scrollRef = useRef(null);
  useEffect(() => {
    setOpen(false);
    scrollRef.current?.scrollTo(0, 0);
  }, [pathname]);

  const doLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="shell" data-role={role.toLowerCase()}>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <span className="auth-logo" aria-hidden="true">
            <span />
            <span />
          </span>
          <div>
            <strong>Digital Wallet</strong>
            <small>{nav.title}</small>
          </div>
          <button className="icon-btn only-mobile" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-scroll">
          {nav.groups.map((g) => (
            <div key={g.label}>
              <div className="nav-label">{g.label}</div>
              <nav>
                {g.items.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? "active" : "")}>
                    <Icon size={18} />
                    {label}
                  </NavLink>
                ))}
              </nav>
            </div>
          ))}
        </div>

        <div className="sidebar-user">
          <span className="avatar">{initials(user?.display_name)}</span>
          <div className="who-text">
            <strong>{user?.display_name}</strong>
            <small>{user?.username}</small>
          </div>
          <button className="icon-btn" onClick={doLogout} title="Sign out" aria-label="Sign out">
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="icon-btn only-mobile" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div className="crumbs">
            <span>{nav.title}</span>
            <ChevronRight size={15} />
            <strong>{current?.label.replace(/^\d\.\s/, "") || "Dashboard"}</strong>
          </div>
          <div className="topbar-right">
            <span className="live hide-sm" title="Data refreshes automatically">
              <i /> Live
            </span>
            <span className="role-pill">{role === "ADMIN" ? "ADMIN / OPS" : role}</span>
          </div>
        </header>
        {/* Only this area scrolls - the header and sidebar never move. */}
        <main className="content-scroll" ref={scrollRef}>
          <div className="content">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
