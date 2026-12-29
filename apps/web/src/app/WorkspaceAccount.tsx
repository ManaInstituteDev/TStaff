import { useEffect, useRef, useState } from "react";
import type { SystemRole } from "@tstaff/contracts";
import { useAuth } from "../features/auth/AuthContext.js";
import { ProfileAvatar } from "../features/auth/ProfileAvatar.js";
import { ChevronDown, LogOut, UserRound } from "../shared/icons/index.js";
import { getRoleLabel } from "./navigation.js";
import "./workspace-account.css";

const roleInitials: Record<SystemRole, string | undefined> = {
  APPRENTICE: "کر",
  INTERN: "کا",
  ACTIVIST: "کن",
  SCIENTIFIC_SUPERVISOR: undefined,
  PROVINCIAL_DIRECTOR: "اس",
  TRACKING_DIRECTOR: "پی",
  EXECUTIVE_DIRECTOR: "اج",
  SUPPORT_DIRECTOR: "پش",
  SYSTEM_ADMIN: "سا",
};

export function WorkspaceAccount({
  onOpenProfile,
  onSwitchRole,
}: {
  onOpenProfile: () => void;
  onSwitchRole: (role: SystemRole) => void;
}) {
  const { currentUser, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const account = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: PointerEvent | FocusEvent) {
      if (
        event.target instanceof Node &&
        !account.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  if (!currentUser) return null;
  const { avatarUrl, fullName, role, roles } = currentUser;
  const initials = roleInitials[role];

  return (
    <div className="workspace-account" ref={account}>
      <button
        type="button"
        ref={trigger}
        className="workspace-account__trigger"
        aria-label="پروفایل من"
        aria-expanded={open}
        aria-controls="workspace-account-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <ProfileAvatar src={avatarUrl} initials={initials} />
        <ChevronDown size={14} />
      </button>

      <section
        id="workspace-account-panel"
        aria-label="حساب کاربری"
        className="workspace-account__panel"
        hidden={!open}
      >
        <div className="workspace-account__identity">
          <ProfileAvatar src={avatarUrl} initials={initials} />
          <div>
            <strong>{fullName || "حساب من"}</strong>
            <small>{getRoleLabel(role)}</small>
          </div>
        </div>
        {roles && roles.length > 1 && (
          <select
            className="workspace-account__role"
            aria-label="تغییر نقش کاری"
            value={role}
            onChange={(event) => {
              setOpen(false);
              trigger.current?.focus();
              onSwitchRole(event.target.value as SystemRole);
            }}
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
          className="workspace-account__action"
          onClick={() => {
            trigger.current?.focus();
            setOpen(false);
            onOpenProfile();
          }}
        >
          <UserRound size={20} />
          حساب من
        </button>
        <button
          type="button"
          className="workspace-account__action workspace-account__action--logout"
          onClick={() => {
            setOpen(false);
            logout();
          }}
        >
          <LogOut size={20} />
          خروج از حساب
        </button>
      </section>
    </div>
  );
}
