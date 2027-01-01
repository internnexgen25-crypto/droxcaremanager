"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Plus } from "lucide-react";
import type { WorkspaceSection } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ModuleIcon } from "@/components/layout/module-icon";

interface WorkspaceHubProps {
  firstName: string;
  roleLabel: string;
  sections: WorkspaceSection[];
  canCreateTasks: boolean;
}

export function WorkspaceHub({
  firstName,
  roleLabel,
  sections,
  canCreateTasks,
}: WorkspaceHubProps) {
  const [activeId, setActiveId] = React.useState<WorkspaceSection["id"] | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);
  const containerRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const triggerRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const menuLinkRefs = React.useRef<Record<string, HTMLAnchorElement | null>>({});

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  // Close open menu on outside pointer press or Escape anywhere
  React.useEffect(() => {
    if (!activeId) return;

    function handlePointerDown(event: PointerEvent) {
      const container = activeId ? containerRefs.current[activeId] : null;
      if (container && !container.contains(event.target as Node)) {
        setActiveId(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && activeId) {
        event.preventDefault();
        const currentTrigger = triggerRefs.current[activeId];
        setActiveId(null);
        currentTrigger?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeId]);

  function handlePointerEnter(e: React.PointerEvent, id: WorkspaceSection["id"]) {
    if (e.pointerType === "touch") return;
    clearCloseTimer();
    setActiveId(id);
  }

  function handlePointerLeave(e: React.PointerEvent, id: WorkspaceSection["id"]) {
    if (e.pointerType === "touch") return;
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setActiveId((prev) => (prev === id ? null : prev));
    }, 110);
  }

  function handleCardClick(id: WorkspaceSection["id"]) {
    clearCloseTimer();
    setActiveId((prev) => (prev === id ? null : id));
  }

  function handleTriggerKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    section: WorkspaceSection
  ) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      clearCloseTimer();
      setActiveId(section.id);
      const firstItem = section.items[0];
      if (firstItem) {
        window.requestAnimationFrame(() => {
          menuLinkRefs.current[`${section.id}:${firstItem.id}`]?.focus();
        });
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setActiveId(null);
    }
  }

  function handleContainerBlur(
    event: React.FocusEvent<HTMLDivElement>,
    id: WorkspaceSection["id"]
  ) {
    const nextFocused = event.relatedTarget as Node | null;
    if (!nextFocused || !event.currentTarget.contains(nextFocused)) {
      clearCloseTimer();
      setActiveId((prev) => (prev === id ? null : prev));
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl pb-48 pt-2 sm:pt-6">
      {/* Minimal Workspace Header */}
      <div className="mb-8 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF5800]">
              Workspace
            </span>
            <span className="text-muted-foreground/40">·</span>
            <span className="text-[11px] font-medium text-muted-foreground">
              {roleLabel}
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground">
            Hover or select any area below to open its tools.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button variant="outline" size="sm" asChild>
            <Link href="/tasks">Open All Tasks</Link>
          </Button>
          {canCreateTasks && (
            <Button size="sm" asChild>
              <Link href="/tasks?new=1">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Create / Assign Task
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Balanced 2x2 Section Grid with Connected Hover & Accessible Submenus */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
        {sections.map((section) => {
          const isOpen = activeId === section.id;
          const menuId = `workspace-submenu-${section.id}`;
          const triggerId = `workspace-trigger-${section.id}`;
          const isPrimaryOrange = section.accent === "orange";

          return (
            <div
              key={section.id}
              ref={(el) => {
                containerRefs.current[section.id] = el;
              }}
              onPointerEnter={(e) => handlePointerEnter(e, section.id)}
              onPointerLeave={(e) => handlePointerLeave(e, section.id)}
              onBlur={(e) => handleContainerBlur(e, section.id)}
              className={cn("relative", isOpen ? "z-30" : "z-10")}
            >
              <button
                ref={(el) => {
                  triggerRefs.current[section.id] = el;
                }}
                id={triggerId}
                type="button"
                aria-expanded={isOpen}
                aria-haspopup="true"
                aria-controls={menuId}
                onClick={() => handleCardClick(section.id)}
                onKeyDown={(e) => handleTriggerKeyDown(e, section)}
                className={cn(
                  "group flex w-full flex-col justify-between rounded-xl border bg-card p-5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6",
                  isOpen
                    ? "border-[#FF5800] ring-1 ring-[#FF5800]/20"
                    : "border-border hover:border-foreground/25"
                )}
              >
                <div className="flex w-full items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors",
                        isPrimaryOrange
                          ? "border-[#FFAC80]/60 bg-[#FFF2EA] text-[#FF5800] dark:border-[#FF5800]/30 dark:bg-[#FF5800]/15 dark:text-[#FF7A33]"
                          : isOpen
                            ? "border-foreground/15 bg-muted text-foreground"
                            : "border-border bg-muted/50 text-muted-foreground group-hover:text-foreground"
                      )}
                    >
                      <ModuleIcon name={section.icon} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 space-y-1">
                      <h2 className="text-base font-semibold tracking-tight text-foreground">
                        {section.title}
                      </h2>
                      <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
                        {section.description}
                      </p>
                    </div>
                  </div>

                  <ChevronDown
                    aria-hidden="true"
                    className={cn(
                      "mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150",
                      isOpen && "rotate-180 text-[#FF5800]"
                    )}
                  />
                </div>
              </button>

              {/* Connected Floating Panel (Desktop overlay with seamless hover bridge; inline below on touch/mobile) */}
              <div
                id={menuId}
                role="region"
                aria-labelledby={triggerId}
                className={cn(
                  "md:absolute md:left-0 md:right-0 md:top-full md:pt-1.5",
                  "transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none",
                  isOpen
                    ? "mt-1.5 block opacity-100 translate-y-0 md:mt-0 pointer-events-auto"
                    : "hidden opacity-0 -translate-y-1 pointer-events-none"
                )}
              >
                <nav
                  aria-label={`${section.title} options`}
                  className="overflow-hidden rounded-xl border border-border bg-popover p-1.5 shadow-elevated"
                >
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {section.title} · {section.items.length} Tools
                  </div>
                  <ul className="space-y-0.5">
                    {section.items.map((item) => (
                      <li key={item.id}>
                        <Link
                          ref={(el) => {
                            menuLinkRefs.current[`${section.id}:${item.id}`] = el;
                          }}
                          href={item.href}
                          onClick={() => setActiveId(null)}
                          className="group/link flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors group-hover/link:border-[#FF5800]/40 group-hover/link:text-[#FF5800]">
                            <ModuleIcon name={item.icon} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-foreground sm:text-[13px]">
                              {item.label}
                            </p>
                            <p className="line-clamp-1 text-[11px] text-muted-foreground">
                              {item.description}
                            </p>
                          </div>
                          <ArrowRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition-transform group-hover/link:translate-x-0.5 group-hover/link:text-foreground"
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
