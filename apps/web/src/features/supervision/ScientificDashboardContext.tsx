import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import type { ApplicantItem } from "../../shared/types.js";
import {
  summarizeScientificDashboard,
  type ScientificDashboardData,
} from "./scientific-dashboard.js";

type DashboardState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: ScientificDashboardData };

const ScientificDashboardContext = createContext<{
  state: DashboardState;
  retry: () => void;
} | null>(null);

export function useScientificDashboard() {
  return useContext(ScientificDashboardContext);
}

export function ScientificDashboardProvider({
  supervisorId,
  onError,
  children,
}: {
  supervisorId: string;
  onError: (message: string) => void;
  children: ReactNode;
}) {
  const [state, setState] = useState<DashboardState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [workspace, applicants] = await Promise.all([
          apiClient.get<{ users: SupervisorWorkspaceUser[] }>(
            "/scientific-supervisors/me/workspace",
          ),
          apiClient.get<ApplicantItem[]>("/applicants"),
        ]);
        if (active) {
          setState({
            status: "ready",
            data: summarizeScientificDashboard(
              workspace.users,
              applicants,
              supervisorId,
            ),
          });
        }
      } catch (error) {
        if (active) {
          const message =
            error instanceof Error ? error.message : "دریافت آمار ناموفق بود.";
          setState({ status: "error", message });
          onError(message);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [attempt, onError, supervisorId]);

  function retry() {
    setState({ status: "loading" });
    setAttempt((previous) => previous + 1);
  }

  return (
    <ScientificDashboardContext.Provider value={{ state, retry }}>
      {children}
    </ScientificDashboardContext.Provider>
  );
}
