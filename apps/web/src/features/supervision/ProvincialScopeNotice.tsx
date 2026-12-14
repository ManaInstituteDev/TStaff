import React from "react";
import { MapPin } from "lucide-react";

interface ProvincialScopeNoticeProps {
  compact?: boolean;
  description?: string;
}

export const ProvincialScopeNotice: React.FC<ProvincialScopeNoticeProps> = ({
  compact = false,
  description = "هنوز استانی برای حساب مدیریت استانی شما ثبت نشده است. لطفاً منتظر تعیین قلمرو توسط مدیر پیگیری باشید؛ پس از ثبت قلمرو، امکانات استان شما به‌صورت خودکار فعال می‌شود.",
}) => (
  <div
    role="status"
    className={`flex items-start gap-3 rounded-2xl border border-[#087674]/25 bg-[#EAF3FA]/70 text-[#162F48] ${
      compact ? "p-3.5" : "p-5"
    }`}
  >
    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#087674]/12 text-[#087674]">
      <MapPin className="h-5 w-5" aria-hidden="true" />
    </div>
    <div className="space-y-1 text-right">
      <h2 className="text-sm font-bold text-[#162F48]">
        قلمرو استانی شما هنوز مشخص نشده است
      </h2>
      <p className="text-xs leading-6 text-[#496479]">{description}</p>
    </div>
  </div>
);
