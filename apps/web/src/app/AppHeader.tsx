import { NotificationBell } from "./NotificationBell.js";
import { MyAccount } from "../features/auth/MyAccount.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UserRound,
  X,
} from "../shared/icons/index.js";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { SystemRole } from "@tstaff/contracts";
import { useAuth } from "../features/auth/AuthContext.js";
import { ProfileAvatar } from "../features/auth/ProfileAvatar.js";
import { Modal } from "../shared/ui/Modal.js";
import { NavIcon } from "./NavIcon.js";
import {
  getHomePath,
  getNavigation,
  getRoleLabel,
  isNavigationItemActive,
  type NavigationItem,
} from "./navigation.js";
import "./atlas.css";
import "./workspace-sidebar.css";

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

export function AppHeader() {
  const { currentUser, logout, chooseRole } = useAuth();
  const [mobile, setMobile] = useState(
    () => window.matchMedia("(max-width: 899px)").matches,
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const menuButton = useRef<HTMLButtonElement>(null);
  const navbar = useRef<HTMLElement>(null);
  const drawer = useRef<HTMLDivElement | null>(null);
  const role = currentUser?.role;
  const items = role ? getNavigation(role) : [];
  const hasMenu = mobile || visibleCount < items.length;
  const drawerOpen = menuOpen && hasMenu;

  useLayoutEffect(() => {
    const nav = navbar.current;
    if (mobile || !nav) return;

    const links = Array.from(nav.children);
    const measure = () => {
      const gap =
        Number.parseFloat(window.getComputedStyle(nav).columnGap) || 0;
      const available = nav.getBoundingClientRect().width;
      let used = 0;
      let count = 0;
      for (const link of links) {
        used += link.getBoundingClientRect().width + (count ? gap : 0);
        if (used > available) break;
        count += 1;
      }
      setVisibleCount(count);
    };

    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    links.forEach((link) => observer.observe(link));
    measure();
    return () => observer.disconnect();
  }, [mobile, role]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 899px)");
    const sync = () => {
      setMobile(query.matches);
      setMenuOpen(false);
    };
    query.addEventListener("change", sync);
    sync();
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    drawer.current?.querySelector<HTMLElement>("a, button")?.focus();
    function close(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawerOpen]);

  if (!currentUser) return null;
  const scientific = currentUser.role === "SCIENTIFIC_SUPERVISOR";
  const isScientificHome =
    scientific && pathname.replace(/\/$/, "") === getHomePath(currentUser.role);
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

  function closeDrawer() {
    setMenuOpen(false);
    menuButton.current?.focus();
  }

  function renderLink(item: NavigationItem, overflow = false, hidden = false) {
    return (
      <Link
        key={item.to}
        to={item.to}
        className="workspace-sidebar__link"
        aria-current={
          isNavigationItemActive(pathname, item) ? "page" : undefined
        }
        aria-hidden={hidden || undefined}
        tabIndex={hidden ? -1 : undefined}
        data-overflow={hidden || undefined}
        title={item.label}
        onClick={overflow ? closeDrawer : undefined}
      >
        <NavIcon icon={item.icon} />
        <span className="workspace-sidebar__link-label">{item.label}</span>
      </Link>
    );
  }

  const accountActions = (
    <div className="workspace-sidebar__actions">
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
  );

  return (
    <>
      <header className="workspace-sidebar">
        <Link
          className="workspace-navbar__brand"
          to={getHomePath(currentUser.role)}
          aria-label="مکتب، کارنما"
        >
          <ShieldCheck size={30} />
          <span>مکتب</span>
        </Link>

        <nav
          ref={navbar}
          className="workspace-navbar__links"
          aria-label="منوی اصلی"
        >
          {!mobile &&
            items.map((item, index) =>
              renderLink(item, false, index >= visibleCount),
            )}
        </nav>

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

        {!mobile && accountActions}

        <button
          type="button"
          className="workspace-sidebar__menu workspace-sidebar__icon-button"
          aria-label={mobile ? "فهرست بخش‌ها" : "بخش‌های بیشتر"}
          aria-expanded={drawerOpen}
          aria-controls="workspace-menu-panel"
          ref={menuButton}
          data-empty={!hasMenu || undefined}
          onClick={() => setMenuOpen((previous) => !previous)}
        >
          {drawerOpen ? <X size={21} /> : <Menu size={21} />}
        </button>

        <div
          className="workspace-sidebar__backdrop"
          data-open={drawerOpen}
          aria-hidden="true"
          onClick={closeDrawer}
        />
        <div
          id="workspace-menu-panel"
          className="workspace-sidebar__drawer"
          data-open={drawerOpen}
          ref={(panel) => {
            drawer.current = panel;
            if (panel) panel.inert = !drawerOpen;
          }}
        >
          <nav
            aria-label={mobile ? "منوی اصلی" : "بخش‌های بیشتر"}
            className="workspace-sidebar__navigation"
          >
            {(mobile ? items : items.slice(visibleCount)).map((item) =>
              renderLink(item, true),
            )}
            {mobile && (
              <button
                type="button"
                className="workspace-sidebar__link"
                aria-haspopup="dialog"
                onClick={openProfile}
              >
                {isScientificHome ? (
                  <Settings size={19} />
                ) : (
                  <UserRound size={17} />
                )}
                <span>{isScientificHome ? "تنظیمات" : "حساب من"}</span>
              </button>
            )}
          </nav>
          {mobile && accountActions}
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
