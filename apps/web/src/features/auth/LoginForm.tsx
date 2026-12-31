import { getRoleLabel } from "../../app/navigation.js";
import React, { useState } from "react";
import { AlertCircle, Phone } from "../../shared/icons/index.js";
import maktabLogo from "../../shared/assets/maktab-logo.png";
import { Card } from "../../shared/ui/Card.js";
import { Input } from "../../shared/ui/Input.js";
import { PasswordInput } from "../../shared/ui/PasswordInput.js";
import { Button } from "../../shared/ui/Button.js";
import { useAuth } from "./AuthContext.js";
import {
  getLocalQuickLoginConfig,
  type LocalQuickLoginUser,
} from "./local-quick-login.js";
import { isDemoMode } from "../demo/demo-mode.js";
import { getDemoPersonas } from "../demo/demo-store.js";
import "./maktab-login.css";

type LoginError = { message: string; field?: "phoneNumber" | "password" };

export const LoginForm: React.FC = () => {
  const { login, loginDemo } = useAuth();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<LoginError | null>(null);
  const [loading, setLoading] = useState(false);
  const localHostname =
    typeof window === "undefined" ? "" : window.location.hostname;
  const demoMode = isDemoMode();
  const demoPersonas = demoMode ? getDemoPersonas() : [];
  const isLoopbackHost = ["localhost", "127.0.0.1", "::1"].includes(
    localHostname.toLowerCase(),
  );
  const quickLoginConfig =
    import.meta.env.DEV && isLoopbackHost
      ? getLocalQuickLoginConfig({
          isDevelopment: true,
          enabled: import.meta.env.VITE_LOCAL_TEST_LOGIN,
          hostname: localHostname,
          password: import.meta.env.VITE_LOCAL_TEST_PASSWORD,
          usersJson: import.meta.env.VITE_LOCAL_TEST_USERS,
        })
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);

    if (!/^09\d{9}$/.test(phone)) {
      setError({
        field: "phoneNumber",
        message: "شماره همراه باید با 09 آغاز شده و ۱۱ رقم باشد.",
      });
      return;
    }
    if (password.length < 6) {
      setError({
        field: "password",
        message: "گذرواژه باید حداقل ۶ کاراکتر باشد.",
      });
      return;
    }

    setLoading(true);
    try {
      await login(phone, password);
    } catch (err: unknown) {
      setError({
        message:
          err instanceof Error
            ? err.message
            : "شماره همراه یا گذرواژه واردشده نادرست است",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (user: LocalQuickLoginUser) => {
    if (!quickLoginConfig || loading) return;
    setError(null);
    setLoading(true);
    try {
      await login(user.phoneNumber, quickLoginConfig.password);
    } catch (err: unknown) {
      setError({
        message:
          err instanceof Error ? err.message : "ورود سریع محلی انجام نشد",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (personaId: string) => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await loginDemo(personaId);
    } catch (err: unknown) {
      setError({
        message:
          err instanceof Error ? err.message : "ورود به حساب نمایشی انجام نشد",
      });
    } finally {
      setLoading(false);
    }
  };

  const errorMessage = error && (
    <p id="login-error" role="alert" className="maktab-login__error">
      <AlertCircle size={17} aria-hidden="true" />
      <span>{error.message}</span>
    </p>
  );

  return (
    <main className="maktab-green maktab-login">
      <Card variant="solid" padding="none" className="maktab-login__card">
        <header className="maktab-login__heading">
          <img src={maktabLogo} alt="مکتب" width={512} height={238} />
          <h1>ورود به سامانه</h1>
        </header>

        {demoMode ? (
          <section className="space-y-3" aria-label="حساب‌های نمایشی">
            <div className="maktab-login__demo-note">
              یک حساب نمایشی انتخاب کنید. داده‌ها ساختگی‌اند و تغییرات در همین
              مرورگر ذخیره می‌شوند.
            </div>
            {errorMessage}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {demoPersonas.map((persona) => (
                <button
                  key={persona.id}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleDemoLogin(persona.id)}
                  className="maktab-login__test-account"
                >
                  <span className="block text-sm font-semibold">
                    {persona.label}
                  </span>
                  <span className="mt-1 block text-xs font-medium">
                    {persona.status}
                  </span>
                  <span className="mt-1 block text-xs text-[var(--maktab-muted)]">
                    {persona.summary}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="maktab-login__form"
            aria-busy={loading}
          >
            <Input
              label="شماره همراه"
              name="phoneNumber"
              type="tel"
              dir="ltr"
              autoComplete="username"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={error?.field === "phoneNumber" || undefined}
              aria-describedby={
                error?.field === "phoneNumber" ? "login-error" : undefined
              }
              icon={<Phone size={18} aria-hidden="true" />}
              required
            />

            <PasswordInput
              label="گذرواژه"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={error?.field === "password" || undefined}
              aria-describedby={
                error?.field === "password" ? "login-error" : undefined
              }
              required
            />

            {errorMessage}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="maktab-login__submit"
              loading={loading}
            >
              {loading ? "در حال ورود…" : "ورود"}
            </Button>
          </form>
        )}

        {!demoMode && quickLoginConfig && (
          <section
            className="mt-5 border-t border-[#214E3A]/15 pt-4"
            aria-label="ورود سریع محلی"
          >
            <h2 className="mb-3 text-sm font-semibold text-[#214031]">
              ورود سریع برای تست محلی
            </h2>
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {quickLoginConfig.users.map((user) => (
                <button
                  key={`${user.phoneNumber}-${user.role}`}
                  type="button"
                  disabled={loading}
                  onClick={() => void handleQuickLogin(user)}
                  className="maktab-login__test-account"
                >
                  <span className="block text-xs font-semibold text-[#214031]">
                    {user.label}
                  </span>
                  <span className="mt-1 block text-xs text-[var(--maktab-muted)]">
                    {getRoleLabel(user.role)} ·{" "}
                    <bdi dir="ltr">{user.phoneNumber}</bdi>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </Card>
    </main>
  );
};
