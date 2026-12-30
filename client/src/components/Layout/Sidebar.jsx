import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import Logo from "../Shared/Logo.jsx";
import Tooltip from "../Shared/Tooltip.jsx";

const navItems = [
  {
    to: "/dashboard",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
    label: "Dashboard",
  },
  {
    to: "/tasks",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
    label: "Tasks",
  },
  {
    to: "/pomodoro",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l3 2M9 2h6M12 2v3" />
      </svg>
    ),
    label: "Focus Timer",
  },
  {
    to: "/profile",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="8" r="4" />
      </svg>
    ),
    label: "Profile",
  },
];

const Sidebar = ({ mobileOpen = false }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const logoutButton = (
    <button
      onClick={handleLogout}
      aria-label={collapsed ? "Logout" : undefined}
      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-text-secondary hover:text-red-400 hover:bg-red-400/10 transition-colors"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4" aria-hidden="true">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
      {!collapsed && <span>Logout</span>}
    </button>
  );

  const themeButton = (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
      }
      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-text-secondary hover:text-text hover:bg-surface-raised transition-colors"
    >
      {theme === "dark" ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4 shrink-0"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="w-4 h-4 shrink-0"
          aria-hidden="true"
        >
          <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.463.402.807a6.5 6.5 0 0 0 8.268 8.268c.344-.215.829-.003.803.397Z" />
        </svg>
      )}

      {!collapsed && (
        <span>{theme === "dark" ? "Light Theme" : "Dark Theme"}</span>
      )}
    </button>
  );

  return (
    <aside
      className={`flex flex-col bg-surface-card border-r border-border-subtle transition-all duration-300 ${mobileOpen ? "h-full" : ""} ${
        collapsed ? "w-16" : "w-64"
      }`}
    >
      {/* ── Logo ─────────────────────────── */}
      <div className="hidden md:block">
        <Logo collapsed={collapsed} />
      </div>

      {/* ── Nav Links ────────────────────── */}
      <nav className="flex-1 py-4 flex flex-col gap-1 px-2">
        {navItems.map((item) => {
          const navLink = (
            <NavLink
              to={item.to}
              aria-label={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? "bg-primary-600 text-white shadow-md shadow-primary-600/20"
                    : "text-text-secondary hover:text-text hover:bg-surface-raised"
                }`
              }
            >
              {item.icon}
              {!collapsed && <span>{item.label}</span>}
            </NavLink>
          );

          return collapsed ? (
            <Tooltip key={item.to} text={item.label} side="right">
              {navLink}
            </Tooltip>
          ) : (
            <React.Fragment key={item.to}>
              {navLink}
            </React.Fragment>
          );
        })}
      </nav>

      {/* ── User + Logout ────────────────── */}
      <div className="border-t border-border-subtle p-3">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg mb-2">
          <div className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center text-white text-sm font-bold shrink-0">
            {user?.name?.[0]?.toUpperCase() || "U"}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-sm font-medium text-text truncate">{user?.name}</p>
              <p className="text-xs text-text-muted truncate">{user?.email}</p>
            </div>
          )}
        </div>
        {/* Theme Toggle */}
        {collapsed ? (
          <Tooltip
            text={theme === "dark" ? "Light Theme" : "Dark Theme"}
            side="right"
          >
            {themeButton}
          </Tooltip>
        ) : (
          themeButton
        )}

        {/* Logout Button */}
        {collapsed ? (
          <Tooltip text="Logout" side="right">
            {logoutButton}
          </Tooltip>
        ) : (
          logoutButton
        )}
      </div>

      {/* ── Collapse toggle ──────────────── */}
      {/* The wrapper carries the positioning, so the tooltip sits next to the button. */}
      <Tooltip
        text={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        side="right"
        className="hidden md:block absolute top-1/2 -translate-y-1/2"
        style={{ left: collapsed ? "calc(4rem - 12px)" : "calc(16rem - 12px)" }}
      >
        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setCollapsed((prev) => !prev)}
          className="w-6 h-6 bg-surface-raised border border-border rounded-full flex items-center justify-center text-text-secondary hover:text-text hover:border-border-muted transition-colors"
        >
          {collapsed ? "›" : "‹"}
        </button>
      </Tooltip>
    </aside>
  );
};

export default Sidebar;
