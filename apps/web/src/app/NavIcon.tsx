import {
  Activity,
  Archive,
  BookOpen,
  ClipboardCheck,
  FolderGit2,
  FolderOpen,
  LayoutDashboard,
  Library,
  MessagesSquare,
  Settings,
  ShieldCheck,
  Users,
} from "../shared/icons/index.js";

const icons = {
  dashboard: LayoutDashboard,
  users: Users,
  managers: ShieldCheck,
  research: FolderGit2,
  resources: FolderOpen,
  scenarios: ClipboardCheck,
  library: Library,
  magazine: BookOpen,
  messages: MessagesSquare,
  settings: Settings,
  archive: Archive,
  health: Activity,
};

export type NavigationIcon = keyof typeof icons;

export function NavIcon({ icon }: { icon: NavigationIcon }) {
  const Icon = icons[icon];
  return <Icon size={17} aria-hidden="true" className="atlas-nav-icon" />;
}
