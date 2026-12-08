import React from "react";

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  variant?: "glass" | "solid" | "elevated" | "default" | "outlined";
  padding?: "none" | "sm" | "md" | "lg";
}

export const Card: React.FC<CardProps> = ({
  children,
  title,
  subtitle,
  action,
  variant = "glass",
  padding = "md",
  className = "",
  ...props
}) => {
  const paddingStyle = {
    none: "p-0",
    sm: "p-3.5 md:p-4",
    md: "p-3.5 sm:p-5 md:p-6",
    lg: "p-4 sm:p-6 md:p-8",
  }[padding];

  const variantStyle = {
    glass: `apple-glass-card rounded-apple-xl ${paddingStyle}`,
    solid: `bg-[#FFFFFF] border border-[#087674]/15 rounded-apple-xl ${paddingStyle} shadow-apple-card`,
    default: `bg-[#FFFFFF] border border-[#087674]/15 rounded-apple-xl ${paddingStyle} shadow-apple-card`,
    outlined: `bg-[#FFFFFF] border border-[#087674]/25 rounded-apple-xl ${paddingStyle}`,
    elevated: `apple-glass-card shadow-apple-elevated border border-[#087674]/20 rounded-apple-2xl ${padding === "md" ? "p-3.5 sm:p-6" : paddingStyle}`,
  }[variant];

  return (
    <div data-card={variant} className={`min-w-0 ${variantStyle} ${className}`} {...props}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[#087674]/10 pb-2 sm:mb-4 sm:gap-4 sm:pb-3">
          <div className="min-w-0">
            {title && (
              <h3 className="flex items-center gap-2 break-words text-base font-bold text-[#162F48] [&>svg]:shrink-0">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-1 text-xs leading-relaxed text-[#3D576C]">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="max-w-full sm:shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
};
