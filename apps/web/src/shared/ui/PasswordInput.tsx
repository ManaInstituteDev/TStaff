import React, { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface PasswordInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
  inputClassName?: string;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({
  label,
  className = "",
  inputClassName = "",
  id,
  ...props
}) => {
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const input = (
    <div className={`relative ${label ? "mt-1.5" : ""}`}>
      <input
        id={inputId}
        type={visible ? "text" : "password"}
        dir="ltr"
        {...props}
        className={`w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] py-2.5 pl-10 pr-3 text-sm text-[#162F48] focus:border-[#087674] focus:outline-none ${inputClassName}`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"}
        className="absolute left-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#496479] transition hover:bg-[#087674]/10 hover:text-[#162F48]"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );

  if (!label) return input;

  return (
    <div className={`block text-xs font-medium text-[#162F48] ${className}`}>
      <label htmlFor={inputId}>{label}</label>
      {input}
    </div>
  );
};
