import React from "react";
import { useLocation } from "react-router-dom";
import { ExecutiveScenarioQueue } from "./executive-director/ExecutiveScenarioQueue.js";
import { useAuth } from "../features/auth/AuthContext.js";
import { ApprenticePortal } from "./apprentice/ApprenticePortal.js";
import { InternPortal } from "./intern/InternPortal.js";
import { ActivistPortal } from "./activist/ActivistPortal.js";
import { ScientificSupervisorPortal } from "./scientific-supervisor/ScientificSupervisorPortal.js";
import { ProvincialDirectorPortal } from "./provincial-director/ProvincialDirectorPortal.js";
import { SupportDirectorPortal } from "./support-director/SupportDirectorPortal.js";
import { TrackingDirectorPortal } from "./tracking-director/TrackingDirectorPortal.js";
import { SystemAdminPortal } from "./system-admin/SystemAdminPortal.js";

export interface AppPortalDispatcherProps {
  onNotify: (
    type: "success" | "error" | "info" | "warning",
    title: string,
    message?: string,
  ) => void;
}

export const AppPortalDispatcher: React.FC<AppPortalDispatcherProps> = ({ onNotify }) => {
  const { currentUser } = useAuth();
  const { pathname } = useLocation();
  if (!currentUser) return null;

  if (currentUser.role === "TRACKING_DIRECTOR" || currentUser.role === "EXECUTIVE_DIRECTOR") {
    if (pathname.startsWith("/executive/")) return <ExecutiveScenarioQueue onNotify={onNotify} />;
    if (pathname.startsWith("/supervision/") || pathname.startsWith("/library")) return <ScientificSupervisorPortal onNotify={onNotify} />;
    if (pathname.startsWith("/province/")) return <ProvincialDirectorPortal />;
    if (pathname.startsWith("/support/")) return <SupportDirectorPortal onNotify={onNotify} />;
    if (pathname.startsWith("/management/")) return <SystemAdminPortal onNotify={onNotify} />;
    return <TrackingDirectorPortal onNotify={onNotify} />;
  }

  switch (currentUser.role) {
    case "APPRENTICE":
      return <ApprenticePortal onNotify={onNotify} />;
    case "INTERN":
      return <InternPortal onNotify={onNotify} />;
    case "ACTIVIST":
      return <ActivistPortal onNotify={onNotify} />;
    case "SCIENTIFIC_SUPERVISOR":
      return <ScientificSupervisorPortal onNotify={onNotify} />;
    case "PROVINCIAL_DIRECTOR":
      return <ProvincialDirectorPortal />;
    case "SUPPORT_DIRECTOR":
      return <SupportDirectorPortal onNotify={onNotify} />;
    case "SYSTEM_ADMIN":
      return <SystemAdminPortal onNotify={onNotify} />;
    default:
      return (
        <section role="alert" className="rounded-2xl border border-[#B43A31]/35 bg-[#B43A31]/10 p-6 text-right">
          <h2 className="font-bold text-[#B53727]">دسترسی نامعتبر</h2>
          <p className="mt-2 text-sm text-[#162F48]">
            نقش این حساب در سامانه معتبر نیست. لطفاً خارج شوید و دوباره وارد شوید.
          </p>
        </section>
      );
  }
};
