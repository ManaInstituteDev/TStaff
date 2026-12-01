import { usePortalSection } from "../../app/usePortalSection.js";
import React from "react";
import { useLocation } from "react-router-dom";
import { DailyCalendar } from "../../shared/ui/DailyCalendar.js";
import type { UserNavigationTab } from "../../app/UserNavigation.js";
import { DirectChatView } from "../../features/messaging/DirectChatView.js";
import { LibraryDocumentsView } from "../../features/documents/LibraryDocumentsView.js";

interface ApprenticePortalProps {
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

export const ApprenticePortal: React.FC<ApprenticePortalProps> = ({
  onNotify,
}) => {
  const { pathname } = useLocation();
  const activeTab = usePortalSection<UserNavigationTab>(
    { "/library": "resources", "/messages": "chat" },
    "resources",
  );
  if (pathname.replace(/\/$/, "") === "/apprentice/dashboard") return <DailyCalendar title="داشبورد کارآموز" />;
  if (activeTab === "chat") return <DirectChatView onNotify={onNotify} />;
  const isStudy = pathname.replace(/\/$/, "") === "/apprentice/study";
  return <LibraryDocumentsView key={String(isStudy)} isApprentice={isStudy} onNotify={onNotify} />;
};
