import { ChevronLeft, LayoutDashboard } from "../shared/icons/index.js";
import { Link, useLocation } from "react-router-dom";
import type { SystemRole } from "@tstaff/contracts";
import { getHomePath, getNavigation } from "./navigation.js";

export function WorkspaceBar({ role }: { role: SystemRole }) {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/messages" || path.startsWith("/messages/")) return null;

  const home = getHomePath(role);
  const items = getNavigation(role);
  if (path === home || items.some((item) => path === item.to)) return null;

  const current = items.find((item) => path.startsWith(item.to + "/"));
  return (
    <div className="workspace-bar">
      <nav aria-label="موقعیت در پنل">
        <Link to={home} aria-current={pathname === home ? "page" : undefined}>
          <LayoutDashboard size={16} aria-hidden="true" />
          کارنما
        </Link>
        {current && current.to !== home && (
          <>
            <ChevronLeft size={14} aria-hidden="true" />
            <Link
              to={current.to}
              aria-current={pathname === current.to ? "page" : undefined}
            >
              {current.label}
            </Link>
          </>
        )}
      </nav>
    </div>
  );
}
