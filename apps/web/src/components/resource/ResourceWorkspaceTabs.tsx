import { cn } from "@larness/ui";
import { FileCode2, GitCompare, Globe2, Server, SquareTerminal } from "lucide-react";
import type { ResourceTab } from "@/stores/resourceWorkspaceStore";

export const RESOURCE_TAB_ITEMS: Array<{
  id: ResourceTab;
  label: string;
  icon: typeof FileCode2;
}> = [
  { id: "files", label: "文件", icon: FileCode2 },
  { id: "git", label: "Git", icon: GitCompare },
  { id: "terminal", label: "终端", icon: SquareTerminal },
  { id: "preview", label: "预览", icon: Globe2 },
  { id: "services", label: "服务", icon: Server },
];

export function ResourceWorkspaceTabs({
  activeTab,
  tabs,
  onSelect,
  variant,
}: {
  activeTab: ResourceTab;
  tabs: ResourceTab[];
  onSelect: (tab: ResourceTab) => void;
  variant: "desktop" | "mobile";
}) {
  const items = RESOURCE_TAB_ITEMS.filter((item) => tabs.includes(item.id));
  if (variant === "mobile") {
    return (
      <nav className="res321-mobile-tabbar" aria-label="工作空间资源">
        {items.map(({ id, label, icon: Icon }) => {
          const active = id === activeTab;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`resource-panel-${id}`}
              aria-label={label}
              className={cn("res321-mobile-tab", active && "is-active")}
              onClick={() => onSelect(id)}
              onKeyDown={(event) => {
                if (
                  event.key !== "ArrowLeft" &&
                  event.key !== "ArrowRight" &&
                  event.key !== "Home" &&
                  event.key !== "End"
                )
                  return;
                event.preventDefault();
                const current = items.findIndex((item) => item.id === id);
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? items.length - 1
                      : (current + (event.key === "ArrowRight" ? 1 : -1) + items.length) %
                        items.length;
                const target = items[next];
                if (target) {
                  onSelect(target.id);
                  document
                    .querySelector<HTMLButtonElement>(
                      `.res321-mobile-tab[aria-controls="resource-panel-${target.id}"]`,
                    )
                    ?.focus();
                }
              }}
            >
              <span className="res321-mobile-tab-icon" aria-hidden="true">
                <Icon size={20} strokeWidth={1.75} />
              </span>
              <span className="res321-mobile-tab-label">{label}</span>
            </button>
          );
        })}
      </nav>
    );
  }
  return (
    <div className="res321-tabs" role="tablist" aria-label="工作空间视图">
      {items.map(({ id, label, icon: Icon }) => {
        const active = id === activeTab;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`resource-panel-${id}`}
            aria-label={label}
            title={label}
            className={cn("res321-tab", active && "is-active")}
            onClick={() => onSelect(id)}
            onKeyDown={(event) => {
              if (
                event.key !== "ArrowLeft" &&
                event.key !== "ArrowRight" &&
                event.key !== "Home" &&
                event.key !== "End"
              )
                return;
              event.preventDefault();
              const current = tabs.indexOf(id);
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? tabs.length - 1
                    : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
              const target = tabs[next];
              if (target) {
                onSelect(target);
                document
                  .querySelector<HTMLButtonElement>(
                    `.res321-tab[aria-controls="resource-panel-${target}"]`,
                  )
                  ?.focus();
              }
            }}
          >
            <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
            <span className="res321-tab-label">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
