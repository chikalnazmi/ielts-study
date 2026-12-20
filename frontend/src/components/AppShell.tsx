"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpenText,
  ClipboardCheck,
  LayoutDashboard,
  Library,
  LogOut,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useAIProvider } from "@/context/AIProviderContext";
import { useAuth } from "@/context/AuthContext";
import { AIProviderName } from "@/lib/api";
import ColdStartBanner from "@/components/ColdStartBanner";

const baseNavItems = [
  {
    href: "/",
    label: "Dashboard",
    shortLabel: "Home",
    icon: LayoutDashboard,
  },
  {
    href: "/grammar",
    label: "Grammar Notes",
    shortLabel: "Grammar",
    icon: BookOpenText,
  },
  {
    href: "/errors",
    label: "Error Insights",
    shortLabel: "Errors",
    icon: ClipboardCheck,
  },
  {
    href: "/vocab",
    label: "Vocab Notes",
    shortLabel: "Vocab",
    icon: Library,
  },
];

function AIProviderSwitcher({ compact = false }: { compact?: boolean }) {
  const { provider, setProvider, status, loadingStatus } = useAIProvider();

  const isReady = (target: AIProviderName): boolean | null => {
    if (loadingStatus || !status) return null;
    return target === "gemini" ? status.gemini_ready : status.openai_ready;
  };

  const activeReady = isReady(provider);

  if (compact) {
    return (
      <div
        role="group"
        aria-label="Pilih Provider AI"
        className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5"
      >
        {(
          [
            { id: "gemini" as const, label: "✨ Gemini" },
            { id: "openai" as const, label: "🤖 ChatGPT" },
          ] as const
        ).map((opt) => {
          const selected = provider === opt.id;
          const ready = isReady(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              data-compact
              onClick={() => setProvider(opt.id)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors sm:gap-1.5 sm:px-2.5 sm:text-xs ${
                selected
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{opt.label}</span>
              <span
                title={
                  ready === null
                    ? "Memeriksa status"
                    : ready
                      ? "API key aktif"
                      : "API key belum diset"
                }
                className={`h-1.5 w-1.5 rounded-full ${
                  ready === null
                    ? "bg-slate-300"
                    : ready
                      ? "bg-emerald-500"
                      : "bg-amber-400"
                }`}
              />
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Model AI Aktif
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            activeReady === null
              ? "bg-slate-200 text-slate-600"
              : activeReady
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              activeReady === null
                ? "bg-slate-400"
                : activeReady
                  ? "bg-emerald-500"
                  : "bg-amber-500"
            }`}
          />
          {activeReady === null
            ? "Cek..."
            : activeReady
              ? "Siap"
              : "Key Kosong"}
        </span>
      </div>

      <div
        role="group"
        aria-label="Pilih Provider AI"
        className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/60 p-1"
      >
        {(
          [
            {
              id: "gemini" as const,
              label: "✨ Gemini",
              modelHint: "Gemini 3.5 Flash-Lite",
            },
            {
              id: "openai" as const,
              label: "🤖 ChatGPT",
              modelHint: "GPT-4o mini",
            },
          ] as const
        ).map((opt) => {
          const selected = provider === opt.id;
          const ready = isReady(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              data-compact
              title={opt.modelHint}
              onClick={() => setProvider(opt.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                selected
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{opt.label}</span>
              {ready !== null && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    ready ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-[11px] font-medium text-slate-500">
        {provider === "openai" ? "GPT-4o mini" : "Gemini 3.5 Flash-Lite"}
      </p>
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const visibleNavItems =
    user?.role === "admin"
      ? [
          ...baseNavItems,
          {
            href: "/users",
            label: "Kelola User",
            shortLabel: "Users",
            icon: Users,
          },
        ]
      : baseNavItems;

  const userInitial = (user?.name || user?.username || "U")
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (ramping & kalem) */}
      <aside className="hidden md:fixed md:inset-y-0 md:flex md:w-60 md:flex-col border-r border-slate-200/90 bg-white">
        <div className="flex h-full flex-col justify-between px-4 py-6">
          <div>
            <Link
              href="/"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-slate-50"
            >
              <Image
                src="/logo.jpg"
                alt="English Journal Hub Logo"
                width={40}
                height={40}
                priority
                className="h-10 w-10 shrink-0 rounded-xl object-cover shadow-sm"
              />
              <div>
                <p className="text-[15px] font-semibold tracking-tight text-slate-900">
                  Journal Hub
                </p>
                <p className="text-xs text-slate-500">Active Recall Studio</p>
              </div>
            </Link>

            <nav
              aria-label="Primary Navigation"
              className="mt-8 space-y-1.5"
            >
              {visibleNavItems.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition-colors ${
                      isActive
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        isActive ? "text-indigo-600" : "text-slate-400"
                      }`}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3">
            <AIProviderSwitcher />

            {user && (
              <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-sm font-bold text-indigo-700">
                    {userInitial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {user.name}
                      </p>
                      {user.role === "admin" && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          <ShieldCheck className="h-3 w-3" />
                          Admin
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      @{user.username}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={logout}
                  className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                >
                  <LogOut className="h-3.5 w-3.5 text-slate-500" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar (ringan tanpa blur GPU) */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/90 bg-white px-3 py-2 md:hidden">
        <Link href="/" className="flex min-w-0 items-center gap-2">
          <Image
            src="/logo.jpg"
            alt="English Journal Hub Logo"
            width={32}
            height={32}
            priority
            className="h-8 w-8 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight text-slate-900">
              Journal Hub
            </p>
            {user && (
              <p className="truncate text-[11px] leading-tight text-slate-500">
                @{user.username}
              </p>
            )}
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5">
          <AIProviderSwitcher compact />
          {user && (
            <button
              type="button"
              data-compact
              onClick={logout}
              title={`Keluar (@${user.username})`}
              aria-label="Keluar akun"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="md:pl-60">
        <div className="mx-auto max-w-6xl px-3.5 py-4 pb-24 text-[15px] leading-relaxed sm:px-6 sm:py-6 md:px-8 md:py-7 lg:pb-10 sm:text-[16px]">
          <ColdStartBanner />
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_10px_rgba(38,48,38,0.05)] md:hidden"
      >
        <div
          className={`grid h-16 ${
            visibleNavItems.length === 5 ? "grid-cols-5" : "grid-cols-4"
          }`}
        >
          {visibleNavItems.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? "text-indigo-700"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    isActive ? "bg-indigo-100" : ""
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span>{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
