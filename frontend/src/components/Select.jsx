import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

/**
 * Custom dropdown that matches the app design (replaces the browser's native <select>).
 * options: [{ value, label, hint?, dot? }]   dot = CSS colour for a small status dot
 */
export default function Select({ value, onChange, options, icon: Icon, ariaLabel, minWidth = 170 }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const selected = options.find((o) => String(o.value) === String(value)) || options[0];

  const place = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const menuH = Math.min(options.length * 40 + 12, 300);
    const below = window.innerHeight - r.bottom;
    const up = below < menuH + 12 && r.top > menuH + 12;
    const cs = getComputedStyle(btnRef.current); // carry the portal's role colours into the menu
    setPos({
      accent: cs.getPropertyValue("--accent"),
      accentSoft: cs.getPropertyValue("--accent-soft"),
      accentDark: cs.getPropertyValue("--accent-dark"),
      left: Math.min(r.left, window.innerWidth - Math.max(r.width, minWidth) - 8),
      width: Math.max(r.width, minWidth),
      top: up ? r.top - menuH - 6 : r.bottom + 6,
    });
  };

  useLayoutEffect(() => {
    if (open) place();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!btnRef.current?.contains(e.target) && !menuRef.current?.contains(e.target)) setOpen(false);
    };
    const reposition = () => place();
    document.addEventListener("mousedown", close);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (o) => {
    onChange(o.value);
    setOpen(false);
    btnRef.current?.focus();
  };

  const onKeyDown = (e) => {
    if (!open && ["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      setActive(Math.max(0, options.indexOf(selected)));
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === "Escape" || e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % options.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a - 1 + options.length) % options.length);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(options[active]);
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`select-btn ${open ? "open" : ""} ${String(value) !== String(options[0].value) ? "has-value" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => {
          setActive(Math.max(0, options.indexOf(selected)));
          setOpen((o) => !o);
        }}
        onKeyDown={onKeyDown}
        style={{ minWidth }}
      >
        {Icon && <Icon size={15} className="select-icon" />}
        {selected?.dot && <span className="select-dot" style={{ background: selected.dot }} />}
        <span className="select-label">{selected?.label}</span>
        <ChevronDown size={16} className="select-chevron" />
      </button>

      {open &&
        pos &&
        createPortal(
          <ul
            ref={menuRef}
            className="select-menu"
            role="listbox"
            style={{
              top: pos.top,
              left: pos.left,
              width: pos.width,
              "--accent": pos.accent,
              "--accent-soft": pos.accentSoft,
              "--accent-dark": pos.accentDark,
            }}
          >
            {options.map((o, i) => {
              const isSel = String(o.value) === String(value);
              return (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={isSel}
                  className={`select-option ${i === active ? "active" : ""} ${isSel ? "selected" : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(o)}
                >
                  {o.dot && <span className="select-dot" style={{ background: o.dot }} />}
                  <span className="select-option-text">
                    {o.label}
                    {o.hint && <small>{o.hint}</small>}
                  </span>
                  {isSel && <Check size={15} strokeWidth={2.5} className="select-check" />}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
    </>
  );
}

// Shared option lists
export const CATEGORY_OPTIONS = [
  { value: "ALL", label: "All categories" },
  { value: "FOOD", label: "Food", dot: "#ea580c" },
  { value: "WATER", label: "Water", dot: "#0284c7" },
];
