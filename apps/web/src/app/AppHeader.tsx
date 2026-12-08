import { NotificationBell } from "./NotificationBell.js";
import { MyAccount } from "../features/auth/MyAccount.js";
import { useEffect, useRef, useState } from "react";
import { LogOut, Menu, PanelRightClose, PanelRightOpen, RotateCcw, Settings, UserRound, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { SystemRole } from "@tstaff/contracts";
import { useAuth } from "../features/auth/AuthContext.js";
import {
  ProfileAvatar,
} from "../features/auth/ProfileAvatar.js";
import { isDemoMode } from "../features/demo/demo-mode.js";
import { resetDemoData } from "../features/demo/demo-store.js";
import { Modal } from "../shared/ui/Modal.js";
import { NavIcon } from "./NavIcon.js";
import {
  getHomePath,
  getNavigation,
  getRoleLabel,
  isNavigationItemActive,
} from "./navigation.js";
import "./atlas.css";
import "./workspace-sidebar.css";

export interface AppHeaderProps {
  onNotify: (type: "info", title: string, message?: string) => void;
}

const roleInitials: Record<SystemRole, string | undefined> = {
  APPRENTICE: "کر",
  INTERN: "کا",
  SCIENTIFIC_SUPERVISOR: undefined,
  PROVINCIAL_DIRECTOR: "اس",
  TRACKING_DIRECTOR: "پی",
  EXECUTIVE_DIRECTOR: "اج",
  SUPPORT_DIRECTOR: "پش",
  SYSTEM_ADMIN: "سا",
};

export function AppHeader({ onNotify }: AppHeaderProps) {
  const { currentUser, logout, chooseRole } = useAuth();
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 899px)").matches);
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== "undefined" && window.localStorage.getItem("tstaff-sidebar-collapsed") === "true",
  );
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 899px)");
    const sync = () => {
      setMobile(query.matches);
      if (!query.matches) setMenuOpen(false);
    };
    query.addEventListener("change", sync);
    sync();
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    function close(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menuOpen]);

  if (!currentUser) return null;
  const scientific = currentUser.role === "SCIENTIFIC_SUPERVISOR";
  const isScientificHome = scientific && pathname.replace(/\/$/, "") === getHomePath(currentUser.role);
  const items = getNavigation(currentUser.role);
  const roles = currentUser.roles?.length
    ? currentUser.roles
    : [currentUser.role];

  function openProfile() {
    setMenuOpen(false);
    setProfileOpen(true);
  }

  function switchRole(role: SystemRole) {
    chooseRole(role);
    setMenuOpen(false);
    navigate(getHomePath(role));
  }

  return (
    <>
      <header className="workspace-sidebar" data-collapsed={sidebarCollapsed}>
        <button
          type="button"
          className="workspace-sidebar__collapse workspace-sidebar__icon-button"
          aria-label={sidebarCollapsed ? "بازکردن منوی کناری" : "جمع‌کردن منوی کناری"}
          aria-expanded={!sidebarCollapsed}
          onClick={() => {
            const nextCollapsed = !sidebarCollapsed;
            setSidebarCollapsed(nextCollapsed);
            window.localStorage.setItem("tstaff-sidebar-collapsed", String(nextCollapsed));
          }}
        >
          {sidebarCollapsed ? <PanelRightOpen size={18} aria-hidden="true" /> : <PanelRightClose size={18} aria-hidden="true" />}
        </button>
        <div className="workspace-sidebar__account">
          <button
            type="button"
            className="workspace-sidebar__profile"
            aria-label="پروفایل من"
            aria-haspopup="dialog"
            onClick={openProfile}
          >
            <ProfileAvatar
              src={currentUser.avatarUrl}
              initials={roleInitials[currentUser.role]}
              large
            />
            <span className="workspace-sidebar__identity">
              <strong>{currentUser.fullName || "پروفایل من"}</strong>
            </span>
          </button>
          <NotificationBell key={currentUser.id} />
        </div>

        <button
          type="button"
          className="workspace-sidebar__menu workspace-sidebar__icon-button"
          aria-label="فهرست بخش‌ها"
          aria-expanded={menuOpen}
          aria-controls="workspace-menu-panel"
          ref={menuButton}
          onClick={() => setMenuOpen((previous) => !previous)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>

        <div className="workspace-sidebar__backdrop" data-open={menuOpen} aria-hidden="true" onClick={() => {
          setMenuOpen(false);
          menuButton.current?.focus();
        }} />
        <div
          id="workspace-menu-panel"
          className="workspace-sidebar__drawer"
          data-open={menuOpen}
          ref={(drawer) => { if (drawer) drawer.inert = mobile && !menuOpen; }}
        >
        <nav
          id="workspace-navigation"
          aria-label="منوی اصلی"
          className="workspace-sidebar__navigation"
          data-open={menuOpen}
        >
          {items.map((item) => {
            const label =
              isScientificHome && item.to === "/supervision/people"
                ? "کاربران"
                : item.label;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="workspace-sidebar__link"
                aria-current={
                  isNavigationItemActive(pathname, item) ? "page" : undefined
                }
                aria-label={label}
                title={label}
                onClick={() => {
                  setMenuOpen(false);
                  if (mobile) menuButton.current?.focus();
                }}
              >
                <NavIcon path={item.to} />
                <span>{label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            className="workspace-sidebar__link"
            title={isScientificHome ? "تنظیمات" : "حساب من"}
            aria-haspopup="dialog"
            onClick={openProfile}
          >
            {isScientificHome ? (
              <Settings size={19} aria-hidden="true" />
            ) : (
              <UserRound size={17} aria-hidden="true" />
            )}
            <span>{isScientificHome ? "تنظیمات" : "حساب من"}</span>
          </button>
        </nav>


        <div className="workspace-sidebar__actions">
          {!isScientificHome && (
            <span className="workspace-sidebar__product">سامانه پژوهش</span>
          )}
          {roles.length > 1 && (
            <select
              aria-label="تغییر نقش کاری"
              value={currentUser.role}
              onChange={(event) => switchRole(event.target.value as SystemRole)}
            >
              {roles.map((role) => (
                <option key={role} value={role}>
                  {getRoleLabel(role)}
                </option>
              ))}
            </select>
          )}
          {isDemoMode() && (
            <button
              type="button"
              className="workspace-sidebar__icon-button"
              aria-label="بازنشانی داده‌های نمایشی"
              title="بازنشانی داده‌های نمایشی"
              onClick={() => {
                resetDemoData();
                logout();
                onNotify("info", "داده‌های نمونه بازنشانی شد");
              }}
            >
              <RotateCcw size={17} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="workspace-sidebar__icon-button"
            aria-label="خروج"
            title="خروج"
            onClick={logout}
          >
            <LogOut size={17} aria-hidden="true" />
          </button>
        </div>
        </div>
      </header>

      <Modal
        title="حساب من"
        maxWidth="2xl"
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
      >
        {profileOpen && <MyAccount key={currentUser.id} />}
      </Modal>
    </>
  );
}
