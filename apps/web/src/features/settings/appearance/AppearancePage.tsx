import {
  BottomSheet,
  cn,
  GroupedList,
  IconContainer,
  PageHeader,
  SectionHeader,
} from "@larness/ui";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useRef } from "react";
import { type ThemeSetting, useTheme } from "@/app/ThemeProvider";
import { useAppNavigation } from "@/navigation/useAppNavigation";

const OPTIONS: {
  value: ThemeSetting;
  label: string;
  icon: typeof Sun;
  tone: "amber" | "slate" | "blue";
}[] = [
  { value: "light", label: "浅色", icon: Sun, tone: "amber" },
  { value: "dark", label: "深色", icon: Moon, tone: "slate" },
  { value: "system", label: "跟随系统", icon: Monitor, tone: "blue" },
];

export function AppearanceOptions() {
  const { theme, setTheme } = useTheme();
  const refs = useRef<Record<ThemeSetting, HTMLInputElement | null>>({
    light: null,
    dark: null,
    system: null,
  });
  const selectedIndex = OPTIONS.findIndex((option) => option.value === theme);

  const selectAndFocus = (index: number): void => {
    const next = OPTIONS[(index + OPTIONS.length) % OPTIONS.length];
    if (next === undefined) return;
    setTheme(next.value);
    refs.current[next.value]?.focus();
  };

  return (
    <section>
      <SectionHeader title="主题" />
      <GroupedList>
        <div role="radiogroup" aria-label="主题">
          {OPTIONS.map((option, index) => {
            const Icon = option.icon;
            const selected = theme === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "ds-list-row relative flex min-h-[54px] w-full cursor-pointer items-center gap-3 px-3.5 py-2 text-left font-ds text-ds-ink transition-colors ds-focus-ring-within",
                  selected ? "bg-ds-selected hover:bg-ds-selected" : "hover:bg-ds-hover",
                )}
              >
                <input
                  ref={(node) => {
                    refs.current[option.value] = node;
                  }}
                  type="radio"
                  name="theme-preference"
                  value={option.value}
                  checked={selected}
                  aria-checked={selected}
                  tabIndex={selected || (selectedIndex === -1 && index === 0) ? 0 : -1}
                  onChange={() => setTheme(option.value)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
                      event.preventDefault();
                      selectAndFocus(index + 1);
                    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
                      event.preventDefault();
                      selectAndFocus(index - 1);
                    } else if (event.key === "Home") {
                      event.preventDefault();
                      selectAndFocus(0);
                    } else if (event.key === "End") {
                      event.preventDefault();
                      selectAndFocus(OPTIONS.length - 1);
                    }
                  }}
                  className="absolute inset-0 z-10 m-0 h-full w-full cursor-pointer opacity-0"
                />
                <IconContainer tone={option.tone}>
                  <Icon />
                </IconContainer>
                <span className="min-w-0 flex-1 ds-type-list text-current">{option.label}</span>
                {selected ? (
                  <Check size={17} aria-hidden="true" className="shrink-0 text-ds-brand" />
                ) : null}
              </label>
            );
          })}
        </div>
      </GroupedList>
    </section>
  );
}

export function AppearancePage() {
  const nav = useAppNavigation();
  return (
    <div
      data-testid="appearance-page"
      className="w-full max-w-[800px] px-4 pb-8 min-[900px]:px-8 min-[900px]:pb-12"
    >
      <PageHeader
        title="外观"
        variant="responsive"
        back={{
          label: nav.meta?.parent?.label ?? "设置",
          onClick: () => nav.goBack(),
        }}
      />
      <AppearanceOptions />
    </div>
  );
}

export function AppearanceSheet({ onClose }: { onClose: () => void }) {
  return (
    <BottomSheet
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="外观"
      closeLabel="关闭外观"
      contentClassName="max-h-[85dvh]"
    >
      <div className="pb-2">
        <AppearanceOptions />
      </div>
    </BottomSheet>
  );
}
