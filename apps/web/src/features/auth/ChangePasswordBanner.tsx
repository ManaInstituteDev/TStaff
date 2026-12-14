import React, { useState } from "react";
import { AlertTriangle, KeyRound } from "lucide-react";
import { ChangePasswordDtoSchema } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PasswordInput } from "../../shared/ui/PasswordInput.js";
import type { CurrentUser } from "../../shared/types.js";
import { useAuth } from "./AuthContext.js";

interface PasswordChangeFormProps {
  requireCurrentPassword: boolean;
  onSuccess: () => void;
  onNotify?: (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;
}

export const PasswordChangeForm: React.FC<PasswordChangeFormProps> = ({
  requireCurrentPassword,
  onSuccess,
  onNotify,
}) => {
  const { currentUser, setUser } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword !== confirmPassword) {
      setError("رمز عبور جدید و تکرار آن یکسان نیستند.");
      return;
    }
    const payload = requireCurrentPassword
      ? { currentPassword, newPassword }
      : { newPassword };
    const parsed = ChangePasswordDtoSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "مقادیر رمز عبور معتبر نیست.");
      return;
    }
    setBusy(true);
    try {
      const response = await apiClient.post<{ user: CurrentUser }>(
        "/auth/change-password",
        parsed.data,
      );
      if (currentUser) {
        setUser({ ...currentUser, ...response.user, mustChangePassword: false });
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onNotify?.("success", "رمز عبور تغییر یافت", "رمز عبور جدید با موفقیت به صورت امن ذخیره شد.");
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تغییر رمز عبور انجام نشد.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="space-y-3" onSubmit={(e) => void handleSubmit(e)}>
      {error && (
        <p role="alert" className="rounded-xl border border-[#B43A31]/30 bg-[#B43A31]/10 px-3 py-2 text-xs font-medium text-[#B43A31]">
          {error}
        </p>
      )}
      {requireCurrentPassword && (
        <PasswordInput
          label="رمز عبور فعلی"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      )}
      <PasswordInput
        label="رمز عبور جدید (حداقل ۸ کاراکتر)"
        required
        minLength={8}
        autoComplete="new-password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
      />
      <PasswordInput
        label="تکرار رمز عبور جدید"
        required
        minLength={8}
        autoComplete="new-password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
      />
      <div className="flex justify-end pt-1">
        <Button type="submit" variant="primary" size="sm" loading={busy}>
          ثبت رمز عبور جدید
        </Button>
      </div>
    </form>
  );
};

export const ChangePasswordBanner: React.FC<{
  onNotify?: (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;
}> = ({ onNotify }) => {
  const { currentUser } = useAuth();
  const [open, setOpen] = useState(false);

  if (!currentUser?.mustChangePassword) return null;

  return (
    <>
      <div
        role="alert"
        className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C67D1A]/40 bg-[#FFF7E6] px-4 py-3 text-sm text-[#7A4B07] shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[#C67D1A]" aria-hidden="true" />
          <p className="text-xs font-medium leading-relaxed sm:text-sm">
            <strong>هشدار امنیتی:</strong> شما با رمز عبور اولیه وارد شده‌اید. لطفاً برای حفظ امنیت حساب خود، رمز عبور را تغییر دهید.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          icon={<KeyRound className="h-4 w-4" />}
          onClick={() => setOpen(true)}
        >
          تغییر رمز عبور
        </Button>
      </div>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="تغییر رمز عبور اولیه"
        subtitle="پس از ثبت، رمز جدید به صورت هش امن در پایگاه داده ذخیره می‌شود."
        maxWidth="md"
      >
        <PasswordChangeForm
          requireCurrentPassword={false}
          onSuccess={() => setOpen(false)}
          onNotify={onNotify}
        />
      </Modal>
    </>
  );
};
