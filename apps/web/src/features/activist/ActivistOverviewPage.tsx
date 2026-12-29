import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ClipboardCheck,
  FolderGit2,
  MessagesSquare,
  Sparkles,
  UserRound,
} from "../../shared/icons/index.js";
import { useAuth } from "../auth/AuthContext.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";

export const ActivistOverviewPage: React.FC = () => {
  const { currentUser, chooseRole } = useAuth();
  const navigate = useNavigate();
  const [researchCount, setResearchCount] = useState<number | null>(null);
  const [executionCount, setExecutionCount] = useState<number | null>(null);

  useEffect(() => {
    if (!currentUser?.id) return;
    let active = true;
    void apiClient
      .get<Array<{ id: string }>>(
        `/research-cases?researcherId=${encodeURIComponent(currentUser.id)}`,
      )
      .then((items) => {
        if (active && Array.isArray(items)) setResearchCount(items.length);
      })
      .catch(() => {
        if (active) setResearchCount(null);
      });
    void apiClient
      .get<Array<{ id: string }>>("/scenario-executions/my")
      .then((items) => {
        if (active && Array.isArray(items)) setExecutionCount(items.length);
      })
      .catch(() => {
        if (active) setExecutionCount(null);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  if (!currentUser) return null;

  const goToResearcher = () => {
    chooseRole("INTERN");
    navigate("/projects");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="نمای کلی کنشگر"
        subtitle={`خوش آمدید، ${currentUser.fullName || "کنشگر گرامی"}`}
      />

      <Card variant="elevated" className="border-[#355657]/20">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#355657]" />
              <h2 className="text-base font-bold text-[#294749]">
                فضای کاری کنشگری
              </h2>
              <Badge variant="success" size="sm">
                کنشگر فعال
              </Badge>
              <Badge variant="info" size="sm">
                پژوهشگر (کارورز)
              </Badge>
            </div>
            <p className="max-w-2xl text-sm leading-6 text-[#526e70]">
              شما با داشتن نقش پژوهشگر به فضای کنشگری ارتقا یافته‌اید. در هر زمان
              می‌توانید از دکمهٔ تغییر فضا در نوار بالا یا دکمهٔ روبه‌رو بین پنل
              پژوهشگر و پنل کنشگر جابه‌جا شوید.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            icon={<FolderGit2 className="h-4 w-4" />}
            onClick={goToResearcher}
          >
            رفتن به فضای پژوهشگر
          </Button>
        </div>
      </Card>

      <section
        aria-label="خلاصه وضعیت حساب"
        className="grid gap-3 sm:grid-cols-3"
      >
        <Card variant="default" className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#526e70]">
            <UserRound className="h-4 w-4 text-[#355657]" />
            <span>نقش‌های فعال حساب</span>
          </div>
          <p className="text-base font-bold text-[#294749]">
            پژوهشگر و کنشگر
          </p>
        </Card>

        <Card variant="default" className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#526e70]">
            <FolderGit2 className="h-4 w-4 text-[#355657]" />
            <span>پرونده‌های پژوهش متصل</span>
          </div>
          <p className="text-base font-bold text-[#294749]">
            {researchCount === null
              ? "—"
              : `${researchCount.toLocaleString("fa-IR")} پرونده`}
          </p>
        </Card>

        <Card variant="default" className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#526e70]">
            <ClipboardCheck className="h-4 w-4 text-[#355657]" />
            <span>سناریوهای اجرایی من</span>
          </div>
          <p className="text-base font-bold text-[#294749]">
            {executionCount === null
              ? "—"
              : `${executionCount.toLocaleString("fa-IR")} سناریو`}
          </p>
        </Card>
      </section>

      <section
        aria-label="بخش‌های پنل کنشگر"
        className="grid gap-4 md:grid-cols-2"
      >
        <Card variant="default" className="flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="h-5 w-5 text-[#355657]" />
                <h3 className="text-base font-bold text-[#294749]">
                  بانک سناریوها
                </h3>
              </div>
              <Badge variant="success" size="sm">
                فعال
              </Badge>
            </div>
            <p className="text-sm leading-6 text-[#526e70]">
              دسترسی به سناریوهای تدوین‌شده و ثبت‌شده برای بررسی و پیگیری در
              فاز کنشگری.
            </p>
          </div>
          <div>
            <Link
              to="/activist/scenarios"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#355657] hover:underline"
            >
              <span>ورود به بانک سناریوها</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        <Card variant="default" className="flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessagesSquare className="h-5 w-5 text-[#355657]" />
                <h3 className="text-base font-bold text-[#294749]">
                  تالار گفت‌وگو
                </h3>
              </div>
              <Badge variant="neutral" size="sm">
                در حال آماده‌سازی
              </Badge>
            </div>
            <p className="text-sm leading-6 text-[#526e70]">
              فضای هم‌فکری، تبادل نظر و هماهنگی میان کنشگران و پژوهشگران شبکه.
            </p>
          </div>
          <div>
            <Link
              to="/activist/forum"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#355657] hover:underline"
            >
              <span>ورود به تالار گفت‌وگو</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
};
