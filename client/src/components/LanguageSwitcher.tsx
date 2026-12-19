import { useTranslation } from "react-i18next";
import {
  SUPPORTED_LANGUAGES,
  normalizeLanguage,
  type SupportedLanguage,
} from "@/i18n";
import { cn } from "@/lib/utils";

interface LanguageSwitcherProps {
  variant?: "light" | "dark";
  showLabel?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  className?: string;
}

export function LanguageSwitcher({
  variant = "light",
  showLabel = false,
  fullWidth = false,
  compact = false,
  className,
}: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation("ui");
  const activeLanguage: SupportedLanguage = normalizeLanguage(
    i18n.resolvedLanguage ?? i18n.language,
  );

  const isDark = variant === "dark";

  const handleSelect = (code: SupportedLanguage) => {
    if (code !== activeLanguage) {
      void i18n.changeLanguage(code);
    }
  };

  return (
    <div className={cn("inline-flex flex-col gap-1.5", fullWidth && "w-full", className)}>
      {showLabel && (
        <span
          className={cn(
            "text-[0.65rem] font-bold uppercase tracking-[0.09em]",
            isDark ? "text-white/75" : "text-[#263A5B]",
          )}
        >
          {t("languageSwitcher.label")}
        </span>
      )}
      <div
        role="group"
        aria-label={t("languageSwitcher.ariaLabel")}
        dir="ltr"
        className={cn(
          "inline-flex items-stretch overflow-hidden rounded-[0.2rem] border text-[0.7rem] leading-none",
          fullWidth && "w-full",
          isDark
            ? "border-white/25 bg-[#1d2d47]"
            : "border-[#263A5B]/30 bg-white",
        )}
      >
        {SUPPORTED_LANGUAGES.map((code, index) => {
          const isActive = activeLanguage === code;
          const isArabic = code === "ar";
          return (
            <button
              key={code}
              type="button"
              lang={code}
              dir={isArabic ? "rtl" : "ltr"}
              aria-pressed={isActive}
              title={t(`languageSwitcher.names.${code}`)}
              onClick={() => handleSelect(code)}
              className={cn(
                compact ? "px-2 py-1.5 min-h-[34px] text-[0.66rem]" : "px-2.5 py-1.5",
                "font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#287C78]",
                fullWidth && "flex-1 text-center",
                index > 0 &&
                  (isDark
                    ? "border-s border-white/20"
                    : "border-s border-[#263A5B]/20"),
                isArabic
                  ? "font-['IBM_Plex_Sans_Arabic',sans-serif] tracking-normal"
                  : "font-['DM_Sans',sans-serif] tracking-[0.06em]",
                isActive
                  ? isDark
                    ? "bg-[#287C78] text-white"
                    : "bg-[#263A5B] text-white"
                  : isDark
                    ? "text-white/85 hover:bg-white/12 hover:text-white"
                    : "text-[#263A5B] hover:bg-[#F7F5EF] hover:text-[#287C78]",
              )}
            >
              {t(`languageSwitcher.options.${code}`)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
