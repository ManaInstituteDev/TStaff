import { NotificationBell } from "./NotificationBell.js";
import { MyAccount } from "../features/auth/MyAccount.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import {
  Menu,
  UserRound,
  X,
} from "../shared/icons/index.js";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type { SystemRole } from "@tstaff/contracts";
import { useAuth } from "../features/auth/AuthContext.js";
import { Modal } from "../shared/ui/Modal.js";
import maktabLogo from "../shared/assets/maktab-logo.png";
import { NavIcon } from "./NavIcon.js";
import { WorkspaceAccount } from "./WorkspaceAccount.js";
import {
  getHomePath,
  getNavigation,
  isNavigationItemActive,
  type NavigationItem,
} from "./navigation.js";
import "./atlas.css";
import "./workspace-sidebar.css";
import "./maktab-workspace.css";

const bottomNavSize = 4;

export function AppHeader() {
  const { currentUser, chooseRole } = useAuth();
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
  const isScientificHome = role === "SCIENTIFIC_SUPERVISOR" &&
    pathname.replace(/\/$/, "") === getHomePath(role);
  const hasBottomNav = mobile && isScientificHome;
  const hasMenu = hasBottomNav ? items.length > bottomNavSize : mobile || visibleCount < items.length;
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
      let activeLink: Element | undefined;
      for (const link of links) {
        used += link.getBoundingClientRect().width + (count ? gap : 0);
        if (used > available) break;
        if (link.getAttribute("aria-current") === "page" && !activeLink) activeLink = link;
        count += 1;
      }
      setVisibleCount(count);
      nav.dataset.active = String(Boolean(activeLink));
      if (activeLink) {
        const bounds = activeLink.getBoundingClientRect();
        nav.style.setProperty("--navbar-active-left", `${bounds.left - nav.getBoundingClientRect().left}px`);
        nav.style.setProperty("--navbar-active-width", `${bounds.width}px`);
      }
    };

    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    links.forEach((link) => observer.observe(link));
    measure();
    return () => observer.disconnect();
  }, [mobile, role, pathname]);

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
        event.preventDefault();
        setMenuOpen(false);
        menuButton.current?.focus();
      }
      if (mobile && event.key === "Tab") {
        const controls = drawer.current?.querySelectorAll<HTMLElement>("a[href], button");
        const first = controls?.[0];
        const last = controls?.[controls.length - 1];
        if (first && last && document.activeElement === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawerOpen, mobile]);

  if (!currentUser) return null;
  const canToggleActivist = Boolean(
    currentUser.roles?.includes("INTERN") &&
      currentUser.roles?.includes("ACTIVIST") &&
      (currentUser.role === "INTERN" || currentUser.role === "ACTIVIST"),
  );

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

  function renderLink(item: NavigationItem, overflow = false, hidden = false, compact = false) {
    const label = compact && item.to === "/supervision/research" ? "پژوهش‌ها" : item.label;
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
        <span className="workspace-sidebar__link-label">{label}</span>
      </Link>
    );
  }

  const menuTrigger = (
    <button
      type="button"
      className={hasBottomNav ? "workspace-sidebar__link" : "workspace-sidebar__menu workspace-sidebar__icon-button"}
      aria-label={hasBottomNav ? undefined : mobile ? "فهرست بخش‌ها" : "بخش‌های بیشتر"}
      aria-expanded={drawerOpen}
      aria-controls="workspace-menu-panel"
      ref={menuButton}
      data-empty={!hasMenu || undefined}
      onClick={() => setMenuOpen((previous) => !previous)}
    >
      {hasBottomNav ? (
        <><Ellipsis size={21} aria-hidden="true" /><span>بیشتر</span></>
      ) : drawerOpen ? <X size={21} /> : <Menu size={21} />}
    </button>
  );

  return (
    <>
      <header className="workspace-sidebar">
        <Link
          className="workspace-navbar__brand"
          to={getHomePath(currentUser.role)}
          aria-label="مکتب، کارنما"
        >
          <img src={maktabLogo} alt="" width={512} height={238} />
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
          {canToggleActivist && !mobile && (
            <div
              className="workspace-role-toggle"
              role="group"
              aria-label="تغییر فضای کاری پژوهشگر و کنشگر"
            >
              <button
                type="button"
                className="workspace-role-toggle__option"
                aria-pressed={currentUser.role === "INTERN"}
                onClick={() => switchRole("INTERN")}
              >
                پژوهشگر
              </button>
              <button
                type="button"
                className="workspace-role-toggle__option"
                aria-pressed={currentUser.role === "ACTIVIST"}
                onClick={() => switchRole("ACTIVIST")}
              >
                کنشگر
              </button>
            </div>
          )}
          <NotificationBell key={currentUser.id} />
          <WorkspaceAccount
            onOpenProfile={openProfile}
            onSwitchRole={switchRole}
          />
        </div>

        {hasBottomNav ? (
          <nav className="maktab-bottom-nav" aria-label="منوی اصلی">
            {items.slice(0, bottomNavSize).map((item) => renderLink(item, false, false, true))}
            {hasMenu && menuTrigger}
          </nav>
        ) : menuTrigger}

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
          role={mobile ? "dialog" : undefined}
          aria-modal={mobile && drawerOpen ? true : undefined}
          aria-labelledby={mobile ? "workspace-menu-title" : undefined}
          ref={(panel) => {
            drawer.current = panel;
            if (panel) panel.inert = !drawerOpen;
          }}
        >
          {mobile && (
            <div className="workspace-sidebar__drawer-heading">
              <h2 id="workspace-menu-title">{hasBottomNav ? "بخش‌های بیشتر" : "فهرست بخش‌ها"}</h2>
              <button
                type="button"
                className="workspace-sidebar__icon-button"
                aria-label="بستن فهرست بخش‌ها"
                onClick={closeDrawer}
              >
                <X size={24} />
              </button>
            </div>
          )}
          <nav
            aria-label={mobile && !hasBottomNav ? "منوی اصلی" : "بخش‌های بیشتر"}
            className="workspace-sidebar__navigation"
          >
            {mobile && canToggleActivist && (
              <div
                className="workspace-role-toggle workspace-role-toggle--mobile"
                role="group"
                aria-label="تغییر فضای کاری پژوهشگر و کنشگر"
              >
                <button
                  type="button"
                  className="workspace-role-toggle__option"
                  aria-pressed={currentUser.role === "INTERN"}
                  onClick={() => switchRole("INTERN")}
                >
                  پژوهشگر
                </button>
                <button
                  type="button"
                  className="workspace-role-toggle__option"
                  aria-pressed={currentUser.role === "ACTIVIST"}
                  onClick={() => switchRole("ACTIVIST")}
                >
                  کنشگر
                </button>
              </div>
            )}
            {(hasBottomNav ? items.slice(bottomNavSize) : mobile ? items : items.slice(visibleCount)).map((item) =>
              renderLink(item, true),
            )}
            {mobile && !hasBottomNav && (
              <button
                type="button"
                className="workspace-sidebar__link"
                aria-haspopup="dialog"
                onClick={openProfile}
              >
                <UserRound size={17} />
                <span>حساب من</span>
              </button>
            )}
          </nav>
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
