import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ClipboardCheck, MessagesSquare } from "../../shared/icons/index.js";
import { EmptyState } from "../../shared/ui/StateFeedback.js";
import { ActivistOverviewPage } from "../../features/activist/ActivistOverviewPage.js";

export const ActivistPortal: React.FC = () => {
  const { pathname } = useLocation();

  if (pathname.startsWith("/activist/scenarios")) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="بانک سناریوها در حال آماده‌سازی است"
          description="این بخش در مرحلهٔ بعدی فاز دوم پیاده‌سازی خواهد شد."
          icon={<ClipboardCheck className="h-8 w-8 text-[#355657]" />}
        />
        <div className="text-center">
          <Link
            to="/activist/overview"
            className="text-sm font-semibold text-[#355657] hover:underline"
          >
            بازگشت به نمای کلی کنشگر
          </Link>
        </div>
      </div>
    );
  }

  if (pathname.startsWith("/activist/forum")) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="تالار گفت‌وگو در حال آماده‌سازی است"
          description="این بخش در مرحلهٔ بعدی فاز دوم پیاده‌سازی خواهد شد."
          icon={<MessagesSquare className="h-8 w-8 text-[#355657]" />}
        />
        <div className="text-center">
          <Link
            to="/activist/overview"
            className="text-sm font-semibold text-[#355657] hover:underline"
          >
            بازگشت به نمای کلی کنشگر
          </Link>
        </div>
      </div>
    );
  }

  return <ActivistOverviewPage />;
};
