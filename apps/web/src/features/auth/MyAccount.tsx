import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  AccountProfileDetailsSchema,
  IRAN_PROVINCES,
  PROVINCE_CITIES,
  citiesForProvince,
  getMissingAccountProfileFields,
  isAccountProfileComplete,
  type AccountProfile,
  type AccountProfileDetails,
} from "@tstaff/contracts";
import { getRoleLabel } from "../../app/navigation.js";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { JalaliDateInput } from "../../shared/ui/JalaliDateInput.js";
import { useAuth } from "./AuthContext.js";
import { ProfileAvatarEditor } from "./ProfileAvatar.js";
import { PasswordChangeForm } from "./ChangePasswordBanner.js";

const personalFields = [
  ["firstName", "نام", 100], ["lastName", "نام خانوادگی", 100],
  ["birthPlace", "محل تولد", 150], ["landline", "شماره تلفن", 25],
] as const;
const backgroundFields = [
  ["education", "تحصیلات", 500], ["experience", "سوابق اجرایی", 3000], ["skills", "توانمندی‌ها", 2000],
] as const;

type ProfileFieldErrors = Partial<Record<keyof AccountProfileDetails, string>>;

function verifyAccountProfileFields(details: AccountProfileDetails): {
  data?: AccountProfileDetails;
  errors: ProfileFieldErrors;
} {
  const parsed = AccountProfileDetailsSchema.safeParse(details);
  if (parsed.success) {
    return { data: parsed.data, errors: {} };
  }
  const errors: ProfileFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof AccountProfileDetails | undefined;
    if (field && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { errors };
}

export function MyAccount() {
  const { currentUser, setUser } = useAuth();
  const id = currentUser?.id;
  const role = currentUser?.role;
  const [profile, setProfile] = useState<AccountProfile>();
  const [stats, setStats] = useState<{ label: string; value: number }[]>([]);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void apiClient.get<AccountProfile>("/auth/profile").then(
      (data) => {
        if (active) setProfile({ ...data, reportedNationalId: data.reportedNationalId || data.nationalId || "" });
      },
      () => { if (active) setError("دریافت اطلاعات حساب انجام نشد."); },
    );
    const metrics = [
      apiClient.get<unknown[]>("/conversations").then((items) => [{ label: "گفت‌وگوها", value: items.length }]),
    ];
    if (role === "INTERN") {
      metrics.push(apiClient.get<{ status: string }[]>(`/research-cases?researcherId=${encodeURIComponent(id)}`).then((items) => {
        const archived = items.filter(({ status }) => status === "ARCHIVED").length;
        const completed = items.filter(({ status }) => status === "COMPLETED").length;
        return [
          { label: "پژوهش‌های فعال", value: items.length - archived - completed },
          { label: "تکمیل‌شده", value: completed }, { label: "بایگانی‌شده", value: archived },
        ];
      }));
    }
    if (role === "APPRENTICE") {
      metrics.push(apiClient.get<{ currentVersion: { isRead: boolean } }[]>("/users/study-documents").then((items) => [
        { label: "منابع الزامی", value: items.length },
        { label: "منابع مطالعه‌شده", value: items.filter(({ currentVersion }) => currentVersion.isRead).length },
      ]));
    }
    if (role === "SCIENTIFIC_SUPERVISOR") {
      metrics.push(apiClient.get<unknown[]>("/scientific-supervisors/me/trainees").then((items) => [
        { label: "کاربران منتسب", value: items.length },
      ]));
      metrics.push(apiClient.get<unknown[]>("/scientific-supervisors/me/reviews").then((items) => [
        { label: "مرحله‌های در انتظار بررسی", value: items.length },
      ]));
    }
    if (role === "PROVINCIAL_DIRECTOR") {
      metrics.push(apiClient.get<{ registeredPeople: number; reviewingPeople: number }>("/reporting/provincial-coverage").then((coverage) => [
        { label: "کاربران معرفی‌شده", value: coverage.registeredPeople },
        { label: "پذیرش در حال بررسی", value: coverage.reviewingPeople },
      ]));
    }
    void Promise.allSettled(metrics).then((results) => {
      if (active) setStats(results.flatMap((result) => result.status === "fulfilled" ? result.value : []));
    });
    return () => { active = false; };
  }, [id, role]);

  if (!currentUser) return null;
  const change = <K extends keyof AccountProfileDetails>(key: K, value: AccountProfileDetails[K]) => {
    setSaved(false);
    setProfile((previous) => {
      if (!previous) return previous;
      const next = { ...previous, [key]: value };
      const { nationalId: _nationalId, ...details } = next;
      const { errors } = verifyAccountProfileFields(details);
      setFieldErrors((prevErrors) => ({ ...prevErrors, [key]: errors[key] }));
      return next;
    });
  };
  const fieldError = (key: keyof AccountProfileDetails) =>
    fieldErrors[key] ? (
      <span role="alert" className="mt-1 block text-xs text-red-700">
        {fieldErrors[key]}
      </span>
    ) : null;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!profile || busy) return;
    setError("");
    setSaved(false);
    const { nationalId: _nationalId, ...details } = profile;
    const verification = verifyAccountProfileFields(details);
    setFieldErrors(verification.errors);
    if (!verification.data) {
      setError("لطفاً خطاهای مشخص‌شده در فرم را برطرف کنید.");
      return;
    }
    setBusy(true);
    try {
      const updated = await apiClient.patch<AccountProfile>("/auth/profile", verification.data);
      const normalized = {
        ...updated,
        reportedNationalId: updated.reportedNationalId || updated.nationalId || "",
      };
      setProfile(normalized);
      setUser({ ...currentUser, fullName: `${updated.firstName} ${updated.lastName}` });
      setSaved(true);
      window.dispatchEvent(new CustomEvent("tstaff:profile-updated", { detail: normalized }));
    } catch {
      setError("ذخیرهٔ اطلاعات انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  };

  const control = "mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-[var(--line)] bg-white p-2 text-base sm:text-sm";
  return (
    <div className="space-y-5">
      <ProfileAvatarEditor />
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt>کد کاربری</dt><dd><bdi>{currentUser.userCode ?? "ثبت نشده"}</bdi></dd></div>
        <div><dt>شماره همراه حساب</dt><dd><bdi>{currentUser.phoneNumber}</bdi></dd></div>
        <div><dt>نقش فعال</dt><dd>{role ? getRoleLabel(role) : "نامشخص"}</dd></div>
      </dl>
      {stats.length > 0 && (
        <section>
          <h3 className="mb-2 font-bold">آمار حساب</h3>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {stats.map(({ label, value }) => (
              <div key={label} className="rounded-xl border border-[var(--line)] p-3">
                <dt className="text-xs">{label}</dt><dd className="font-bold">{value.toLocaleString("fa-IR")}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!profile && !error && <p role="status">در حال دریافت اطلاعات…</p>}
      {profile && role === "APPRENTICE" && !isAccountProfileComplete(profile) && (
        <p className="rounded-xl border border-[#D49B2A]/35 bg-[#FFF8E8] px-3.5 py-2.5 text-xs leading-6 text-[#7A4B07]">
          برای درخواست ارتقا به کارورز، این موارد را هم تکمیل و ذخیره کنید:{" "}
          <strong>{getMissingAccountProfileFields(profile).join("، ")}</strong>
        </p>
      )}
      {profile && (
        <form className="space-y-4" onSubmit={(event) => void submit(event)}>
          <fieldset disabled={busy} className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
            <legend className="mb-2 font-bold">اطلاعات شخصی</legend>
            {personalFields.map(([key, label, max]) => (
              <label key={key}>{label}<input className={control} value={profile[key] ?? ""} maxLength={max}
                required={key === "firstName" || key === "lastName"} type={key === "landline" ? "tel" : "text"}
                onChange={(event) => change(key, event.target.value)} />{fieldError(key)}</label>
            ))}
            <label>شهر محل سکونت
              <select
                className={control}
                required={role === "APPRENTICE" || role === "INTERN"}
                value={profile.city ?? ""}
                onChange={(event) => change("city", event.target.value)}
              >
                <option value="">انتخاب شهر...</option>
                {(() => {
                  const scoped = currentUser.provinceId ? citiesForProvince(currentUser.provinceId) : [];
                  if (scoped.length > 0) {
                    return (
                      <>
                        {profile.city && !scoped.includes(profile.city) && (
                          <option value={profile.city}>{profile.city}</option>
                        )}
                        {scoped.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </>
                    );
                  }
                  const allCities = IRAN_PROVINCES.flatMap((p) => PROVINCE_CITIES[p.name as keyof typeof PROVINCE_CITIES] ?? []);
                  return (
                    <>
                      {profile.city && !allCities.includes(profile.city) && (
                        <option value={profile.city}>{profile.city}</option>
                      )}
                      {IRAN_PROVINCES.map((p) => (
                        <optgroup key={p.id} label={p.name}>
                          {(PROVINCE_CITIES[p.name as keyof typeof PROVINCE_CITIES] ?? []).map((c) => (
                            <option key={`${p.id}-${c}`} value={c}>{c}</option>
                          ))}
                        </optgroup>
                      ))}
                    </>
                  );
                })()}
              </select>
              {fieldError("city")}
            </label>
            <div>
              <JalaliDateInput label="تاریخ تولد" className={control} value={profile.birthDate}
                onChange={(isoDate) => change("birthDate", isoDate)} />
              {fieldError("birthDate")}
            </div>
            <label>وضعیت تأهل<select className={control} value={profile.maritalStatus}
              onChange={(event) => {
                const nextStatus = event.target.value as AccountProfile["maritalStatus"];
                change("maritalStatus", nextStatus);
                if (nextStatus !== "MARRIED") {
                  change("childrenCount", null);
                }
              }}>
              <option value="">انتخاب نشده</option><option value="SINGLE">مجرد</option><option value="MARRIED">متأهل</option><option value="OTHER">سایر</option>
            </select>{fieldError("maritalStatus")}</label>
            <label>جنسیت<select className={control} value={profile.gender}
              onChange={(event) => change("gender", event.target.value as AccountProfile["gender"])}>
              <option value="">انتخاب نشده</option><option value="FEMALE">زن</option><option value="MALE">مرد</option><option value="OTHER">سایر</option>
            </select>{fieldError("gender")}</label>
            {profile.maritalStatus === "MARRIED" && (
              <label>تعداد فرزند<input type="number" min={0} max={99} step={1} className={control}
                value={profile.childrenCount ?? ""} onChange={(event) => change("childrenCount", event.target.value === "" ? null : event.target.valueAsNumber)} />{fieldError("childrenCount")}</label>
            )}
            <label>کد ملی<input className={control} inputMode="numeric" dir="ltr" maxLength={10} pattern="[0-9]{10}"
              value={profile.reportedNationalId} onChange={(event) => change("reportedNationalId", event.target.value)} />{fieldError("reportedNationalId")}</label>
            <label className="sm:col-span-2">آدرس<textarea className={control} rows={2} maxLength={500}
              value={profile.address} onChange={(event) => change("address", event.target.value)} />{fieldError("address")}</label>
          </fieldset>
          <fieldset disabled={busy} className="space-y-3 text-sm">
            <legend className="mb-2 font-bold">اطلاعات تحصیلی و اجرایی</legend>
            {backgroundFields.map(([key, label, max]) => (
              <label key={key} className="block">{label}<textarea className={control} rows={2} maxLength={max}
                value={profile[key]} onChange={(event) => change(key, event.target.value)} />{fieldError(key)}</label>
            ))}
          </fieldset>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary" loading={busy}>ذخیرهٔ اطلاعات</Button>
            {saved && <span role="status" className="text-sm">اطلاعات ذخیره شد.</span>}
          </div>
        </form>
      )}
      <section className="rounded-2xl border border-[var(--line)] bg-white/70 p-4">
        <h3 className="mb-2 text-sm font-bold text-[#162F48]">تغییر رمز عبور</h3>
        <PasswordChangeForm
          requireCurrentPassword={!currentUser.mustChangePassword}
          onSuccess={() => setSaved(true)}
        />
      </section>
    </div>
  );
}
