import React, { useState } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { canViewUserCredentials, type UserCredentialsDto } from "@tstaff/contracts";
import { getRoleLabel } from "../../app/navigation.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";
import { useOptionalAuth } from "./AuthContext.js";

export interface UserCredentialsButtonProps {
  userId: string;
  userName?: string;
  targetRoles?: readonly string[];
  size?: "sm" | "md";
  className?: string;
}

export const UserCredentialsButton: React.FC<UserCredentialsButtonProps> = ({
  userId,
  userName,
  targetRoles,
  size = "sm",
  className = "",
}) => {
  const currentUser = useOptionalAuth()?.currentUser ?? null;
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [credentials, setCredentials] = useState<UserCredentialsDto | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!currentUser) return null;
  const viewerRoles = currentUser.roles?.length ? currentUser.roles : [currentUser.role];
  if (targetRoles && !canViewUserCredentials(viewerRoles, targetRoles)) {
    return null;
  }

  const loadCredentials = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(true);
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.get<UserCredentialsDto>(
        `/users/${encodeURIComponent(userId)}/credentials`,
      );
      setCredentials(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت اطلاعات ورود ناموفق بود.");
    } finally {
      setLoading(false);
    }
  };

  const copyValue = async (field: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1800);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size={size}
        icon={<KeyRound className="h-3.5 w-3.5" />}
        className={className}
        onClick={(e) => void loadCredentials(e)}
      >
        اطلاعات ورود
      </Button>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={`اطلاعات ورود ${credentials?.fullName ?? userName ?? "کاربر"}`}
        maxWidth="md"
      >
        {loading ? (
          <p className="py-4 text-center text-sm text-[#496479]">در حال دریافت اطلاعات...</p>
        ) : error ? (
          <p role="alert" className="rounded-xl border border-[#B43A31]/30 bg-[#B43A31]/10 p-3 text-xs text-[#B43A31]">
            {error}
          </p>
        ) : credentials ? (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-[#EAF3FA]/60 px-3 py-2">
              <span className="text-xs text-[#496479]">نقش حساب</span>
              <Badge variant="info" size="sm">
                {getRoleLabel(credentials.role)}
              </Badge>
            </div>

            <div className="rounded-xl border border-[#087674]/15 bg-white p-3">
              <div className="text-xs text-[#496479]">نام کاربری (شماره همراه)</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <bdi dir="ltr" className="font-mono text-sm font-bold text-[#162F48]">
                  {credentials.phoneNumber}
                </bdi>
                <button
                  type="button"
                  onClick={() => void copyValue("phone", credentials.phoneNumber)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#087674]/20 px-2 py-1 text-xs text-[#087674] hover:bg-[#087674]/10"
                >
                  {copiedField === "phone" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === "phone" ? "کپی شد" : "کپی"}
                </button>
              </div>
            </div>

            {credentials.userCode && (
              <div className="rounded-xl border border-[#087674]/15 bg-white p-3">
                <div className="text-xs text-[#496479]">کد کاربری</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <bdi dir="ltr" className="font-mono text-sm font-bold text-[#162F48]">
                    {credentials.userCode}
                  </bdi>
                  <button
                    type="button"
                    onClick={() => void copyValue("code", credentials.userCode!)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#087674]/20 px-2 py-1 text-xs text-[#087674] hover:bg-[#087674]/10"
                  >
                    {copiedField === "code" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedField === "code" ? "کپی شد" : "کپی"}
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#087674]/15 bg-white p-3">
              <div className="text-xs text-[#496479]">رمز عبور</div>
              {credentials.initialPassword ? (
                <>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <bdi dir="ltr" className="select-all font-mono text-sm font-bold text-[#162F48]">
                      {credentials.initialPassword}
                    </bdi>
                    <button
                      type="button"
                      onClick={() => void copyValue("password", credentials.initialPassword!)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#087674]/20 px-2 py-1 text-xs text-[#087674] hover:bg-[#087674]/10"
                    >
                      {copiedField === "password" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedField === "password" ? "کپی شد" : "کپی"}
                    </button>
                  </div>
                  {credentials.mustChangePassword && (
                    <p className="mt-2 text-[11px] text-[#7A4B07]">
                      این رمز موقت است و کاربر پس از اولین ورود هشدار تغییر رمز دریافت خواهد کرد.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-xs text-[#496479]">
                  {credentials.mustChangePassword
                    ? "رمز عبور موقت این حساب در دسترس نیست. در صورت نیاز، برای حساب‌های مدیریتی از گزینهٔ «ویرایش» رمز جدید تعیین کنید."
                    : "کاربر رمز عبور شخصی خود را تنظیم کرده است و به‌دلیل حفظ محرمانگی قابل مشاهده نیست."}
                </p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
};
