import React, { useId } from "react";
import { AlertCircle } from "../icons/index.js";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  icon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  hint,
  icon,
  className = "",
  id,
  ...props
}) => {
  const generatedId = useId();
  const inputId = id || props.name || generatedId;

  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 text-start">
      {label && (
        <label
          htmlFor={inputId}
          className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 break-words text-xs font-semibold text-[#162F48]"
        >
          <span>{label}</span>
          {props.required && <span className="text-[11px] text-[#B43A31]">* الزامی</span>}
        </label>
      )}
      <div className="relative flex items-center">
        {icon && (
          <span className="pointer-events-none absolute right-3.5 flex items-center justify-center text-[#50677A] [&_.animated-icon]:min-h-5 [&_.animated-icon]:min-w-5">
            {icon}
          </span>
        )}
        <input
          id={inputId}
          className={`w-full min-w-0 rounded-apple-md border bg-white text-base text-[#162F48] placeholder-[#5B7182] sm:text-sm ${
            error
              ? "border-[#B43A31] focus:ring-[#B43A31]/25"
              : "border-[#087674]/20 hover:border-[#087674]/40 focus:border-[#087674] focus:ring-[#087674]/20"
          } px-3.5 py-2.5 outline-none motion-control focus:ring-2 ${
            icon ? "pr-10" : ""
          } ${className}`}
          {...props}
        />
      </div>
      {error ? (
        <span className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[#B43A31]">
          <AlertCircle size={16} />
          {error}
        </span>
      ) : hint ? (
        <span className="text-[11px] text-[#50677A]">{hint}</span>
      ) : null}
    </div>
  );
};
