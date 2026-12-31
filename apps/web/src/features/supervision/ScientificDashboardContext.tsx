import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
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
  onError?: ((message: string) => void) | undefined;
  children: ReactNode;
}) {
  const [state, setState] = useState<DashboardState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const workspace = await apiClient.get<{ users: SupervisorWorkspaceUser[] }>("/scientific-supervisors/me/workspace");
        if (active) {
          setState({
            status: "ready",
            data: summarizeScientificDashboard(
              workspace.users,
              [],
            ),
          });
        }
      } catch (error) {
        if (active) {
          const message =
            error instanceof Error ? error.message : "دریافت آمار ناموفق بود.";
          setState({ status: "error", message });
          onError?.(message);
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
