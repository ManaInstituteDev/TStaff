import { ChevronLeft, LayoutGrid } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import type { SystemRole } from "@tstaff/contracts";
import { getHomePath, getNavigation } from "./navigation.js";

export function WorkspaceBar({ role }: { role: SystemRole }) {
  const { pathname } = useLocation();
  const home = getHomePath(role);
  const current = getNavigation(role).find(
    (item) => pathname === item.to || pathname.startsWith(item.to + "/"),
  );
  return (
    <div className="workspace-bar">
      <nav aria-label="موقعیت در پنل">
        <Link to={home} aria-current={pathname === home ? "page" : undefined}>
          <LayoutGrid size={16} aria-hidden="true" />
          {role === "INTERN" ? "مسئله‌پژوهی" : "داشبورد"}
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
