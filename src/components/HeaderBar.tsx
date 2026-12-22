"use client";

import { useEffect, useState } from "react";
import { THEME_STORAGE_KEY } from "@/lib/storage";
import type { RuntimeCapabilities } from "@/lib/types";

interface HeaderBarProps {
  capabilities: RuntimeCapabilities;
  leadCount: number;
}

const NAV_LINKS = [
  { href: "#consultation", label: "Consultation" },
  { href: "#pipeline", label: "Pipeline" },
  { href: "#live-crm", label: "Live CRM" },
  { href: "#n8n-blueprint", label: "n8n Blueprint" },
];

export function HeaderBar({ capabilities, leadCount }: HeaderBarProps) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const current =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";
    setTheme(current);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage access restrictions
    }
  }

  const hasLiveIntegration =
    capabilities.ai === "live" ||
    capabilities.email === "live" ||
    capabilities.webhook === "live";

  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{
        backgroundColor: "var(--bg-page)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <a
            href="#consultation"
            className="flex min-h-[44px] items-center gap-2.5 text-left no-underline"
            style={{ color: "var(--text-primary)" }}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M4 19V5H13"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
              <path
                d="M11 19H20V10"
                stroke="var(--accent)"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
            <span className="flex flex-col leading-tight">
              <span
                className="text-lg font-medium tracking-tight"
                style={{ fontFamily: "var(--font-display), Georgia, serif" }}
              >
                Alder &amp; Loom
              </span>
              <span
                className="text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                Live Interactive Demo
              </span>
            </span>
          </a>

          <span
            className="hidden items-center gap-1.5 rounded-[2px] border px-2 py-1 text-xs font-medium md:inline-flex"
            style={{
              backgroundColor: hasLiveIntegration
                ? "var(--success-bg)"
                : "var(--bg-muted)",
              color: hasLiveIntegration
                ? "var(--success-fg)"
                : "var(--text-secondary)",
              borderColor: hasLiveIntegration
                ? "var(--success-border)"
                : "var(--border-subtle)",
            }}
          >
            <span
              className="h-2 w-2 rounded-full"
              aria-hidden="true"
              style={{
                backgroundColor: hasLiveIntegration
                  ? "var(--success-fg)"
                  : "var(--text-secondary)",
              }}
            />
            {hasLiveIntegration ? "Live Integrations" : "Simulation Mode"}
          </span>
        </div>

        <nav
          aria-label="Primary sections"
          className="hidden items-center gap-1 lg:flex"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="inline-flex min-h-[44px] items-center rounded-[4px] px-3 text-sm font-medium no-underline transition-colors hover:bg-[var(--bg-muted)] hover:underline active:opacity-80"
              style={{ color: "var(--text-primary)" }}
            >
              {item.label}
              {item.href === "#live-crm" && leadCount > 0 ? (
                <span
                  className="font-data ml-1.5 rounded-[2px] px-1.5 py-0.5 text-xs"
                  style={{
                    backgroundColor: "var(--bg-muted)",
                    color: "var(--text-primary)",
                  }}
                >
                  {leadCount}
                </span>
              ) : null}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-pressed={theme === "dark"}
            aria-label={
              theme === "light" ? "Switch to dark theme" : "Switch to light theme"
            }
            className="btn-secondary px-3 text-xs sm:text-sm"
          >
            {theme === "light" ? "Dark Mode" : "Light Mode"}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-section-nav"
            className="btn-secondary px-3 text-sm lg:hidden"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-section-nav"
          aria-label="Mobile navigation"
          className="border-t px-4 py-3 sm:px-6 lg:hidden"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="mb-2 flex items-center justify-between text-xs" style={{ color: "var(--text-secondary)" }}>
            <span>
              Runtime: {hasLiveIntegration ? "Live Integrations" : "Simulation Mode"}
            </span>
            <span>Session leads: {leadCount}</span>
          </div>
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[44px] items-center justify-between rounded-[4px] px-3 text-sm font-medium no-underline transition-colors hover:bg-[var(--bg-muted)] hover:underline active:opacity-80"
                  style={{
                    color: "var(--text-primary)",
                    backgroundColor: "var(--bg-page)",
                  }}
                >
                  <span>{item.label}</span>
                  {item.href === "#live-crm" ? (
                    <span className="font-data text-xs" style={{ color: "var(--text-secondary)" }}>
                      {leadCount}
                    </span>
                  ) : null}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
