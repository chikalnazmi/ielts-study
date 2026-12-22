"use client";

import { useEffect, useState } from "react";
import Sheet from "./Sheet";
import FlexibleProgressForm from "./dashboard/FlexibleProgressForm";
import { apiFetch } from "@/lib/api";
import { invalidateCachePrefix } from "@/lib/cache";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  BookOpenText,
  ChartColumn,
  Home,
  Library,
  LogOut,
  Mic,
  NotebookPen,
  Plus,
  Target,
  Users,
} from "lucide-react";
import { useAIProvider } from "@/context/AIProviderContext";
import { useAuth } from "@/context/AuthContext";
import { AIProviderName } from "@/lib/api";
import ColdStartBanner from "@/components/ColdStartBanner";
import CompactHealthBadge from "@/components/dashboard/CompactHealthBadge";

const baseNavItems = [
  {
    href: "/",
    label: "Beranda",
    shortLabel: "Home",
    icon: Home,
  },
  {
    href: "/grammar",
    label: "Grammar",
    shortLabel: "Grammar",
    icon: BookOpenText,
  },
  {
    href: "/errors",
    label: "Bedah Soal",
    shortLabel: "Errors",
    icon: Target,
  },
  {
    href: "/vocab",
    label: "Vocabulary",
    shortLabel: "Vocab",
    icon: Library,
  },
  { href: "/speaking", label: "Speaking", shortLabel: "Speak", icon: Mic },
  {
    href: "/journal",
    label: "Jurnal",
    shortLabel: "Journal",
    icon: NotebookPen,
  },
  {
    href: "/progress",
    label: "Progress",
    shortLabel: "Progress",
    icon: ChartColumn,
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
        aria-label="Pilih model"
        className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-0.5"
      >
        {(
          [
            { id: "gemini" as const, label: "Gemini" },
            { id: "openai" as const, label: "ChatGPT" },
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
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                selected
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{opt.label}</span>
              <span
                title={
                  ready === null
                    ? "Memeriksa"
                    : ready
                      ? "Siap"
                      : "Belum diatur"
                }
                className={`h-1.5 w-1.5 rounded-full ${
                  ready === null
                    ? "bg-slate-300"
                    : ready
                      ? "bg-emerald-600"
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
    <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">
          Model bahasa
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
            activeReady === null
              ? "bg-slate-200 text-slate-600"
              : activeReady
                ? "bg-emerald-50 text-emerald-800"
                : "bg-amber-50 text-amber-800"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              activeReady === null
                ? "bg-slate-400"
                : activeReady
                  ? "bg-emerald-600"
                  : "bg-amber-500"
            }`}
          />
          {activeReady === null
            ? "Memeriksa"
            : activeReady
              ? "Siap"
              : "Belum diatur"}
        </span>
      </div>

      <div
        role="group"
        aria-label="Pilih model"
        className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/60 p-1"
      >
        {(
          [
            {
              id: "gemini" as const,
              label: "Gemini",
              modelHint: "Gemini 3.5 Flash-Lite",
            },
            {
              id: "openai" as const,
              label: "ChatGPT",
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
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
                selected
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <span>{opt.label}</span>
              {ready !== null && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    ready ? "bg-emerald-600" : "bg-amber-400"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-xs text-slate-500">
        {provider === "openai" ? "GPT-4o mini" : "Gemini 3.5 Flash-Lite"}
      </p>
    </div>
  );
}

function Greeting({ name }: { name: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 60000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const hour = now.getHours();
  const period = hour < 4 || hour >= 18 ? "malam" : hour < 11 ? "pagi" : hour < 15 ? "siang" : "sore";
  return (
    <div>
      <h1>Selamat {period}{name ? ", " + name.trim().split(/\s+/)[0] : ""}</h1>
      <p>{now.toLocaleDateString("id-ID", { dateStyle: "full" })}</p>
    </div>
  );
}

const descriptions = [
  "", "Materi dan catatan tata bahasa", "Bahas soal dan pelajari kesalahan",
  "Kumpulan kata dan latihan mengingat", "Rekam dan dengarkan jawabanmu",
  "Tulis cerita atau refleksi", "",
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    { user, logout } = useAuth();
  const [panel, setPanel] = useState(""),
    [toast, setToast] = useState("");
  const name = user?.name || user?.username || "";
  const active = baseNavItems.findIndex((x) => x.href === path);
  const SectionIcon = baseNavItems[active]?.icon;
  const section = active === 6 ? "Perkembangan" : active >= 4 ? "Latihan" : "Belajar";
  const nav = (i: number) => {
    const { icon: Icon, label, href } = baseNavItems[i];
    return (
      <button
        key={href}
        className={active === i ? "on" : ""}
        aria-current={active === i ? "page" : undefined}
        onClick={() => {
          setPanel("");
          router.push(href);
        }}
      >
        <Icon />
        {panel === "Belajar" || panel === "Latihan" ? (
          <span>{label}<small>{descriptions[i]}</small></span>
        ) : label}
      </button>
    );
  };
  const router = useRouter();
  const brand = (
    <Link className="brand" href="/">
      <Image
        src="/logo.jpg"
        alt="English Journal"
        width={32}
        height={32}
        priority
        className="h-8 w-8 shrink-0 rounded-xl object-cover"
      />
      English Journal
    </Link>
  );
  const avatar = <span className="avatar">{name[0]?.toUpperCase()}</span>;
  const catat = () => setPanel("Catat aktivitas");
  const activeTab = [0, 1, 1, 1, 3, 3, 4][active];
  const mobile = [Home, BookOpen, Plus, Mic, ChartColumn];
  return (
    <div className="study min-h-dvh">
      <div className="room">
        <aside>
          {brand}
          <nav>
            {nav(0)}
            <div className="tag">Belajar</div>
            {[1, 3, 2].map(nav)}
            <div className="tag">Latihan</div>
            {[4, 5].map(nav)}
            <div className="line">{nav(6)}</div>
          </nav>
          <button
            className="profile"
            onClick={() => setPanel("Pengaturan")}
            aria-label="Pengaturan"
          >
            {avatar}
            <span>
              <b>{name}</b>
              <small>Pengaturan</small>
            </span>
          </button>
        </aside>
        <footer aria-label="Navigasi utama">
          {["Beranda", "Belajar", "Catat", "Latihan", "Progress"].map(
            (label, i) => {
              const Icon = mobile[i];
              return (
                <button
                  key={i}
                  className={activeTab === i ? "active" : ""}
                  aria-current={activeTab === i ? "page" : undefined}
                  aria-haspopup={i > 0 && i < 4 ? "dialog" : undefined}
                  aria-label={i === 2 ? "Catat aktivitas" : label}
                  onClick={() =>
                    i === 0
                      ? router.push("/")
                      : i === 4
                        ? router.push("/progress")
                        : setPanel(i === 2 ? "Catat aktivitas" : label)
                  }
                >
                  <Icon />
                  {label}
                </button>
              );
            },
          )}
        </footer>
      </div>
      <main>
        <div className="frame">
          <div className="room">
            <div id="mobile" className="spread">
              {brand}
              <button aria-label="Pengaturan" onClick={() => setPanel("Pengaturan")}>
                {avatar}
              </button>
            </div>
            {path === "/" && (
              <header>
                <Greeting name={name} />
                <button className="ghost add" onClick={catat}>
                  <Plus />
                  Catat
                </button>
              </header>
            )}
          </div>
          <ColdStartBanner />
          {toast && (
            <button className="ej-card mb-3" onClick={() => setToast("")}>
              {toast} ×
            </button>
          )}
          <div className={path === "/" ? "" : "module-body"} data-page={path}>
            {active > 0 && SectionIcon && (
              <div className="section-path">
                <Link href="/">Beranda</Link>
                <span aria-hidden="true">/</span>
                <SectionIcon size={17} aria-hidden="true" />
                {section}
              </div>
            )}
            {children}
          </div>
        </div>
      </main>
      {panel && (
        <Sheet title={panel} close={() => setPanel("")}>
          {panel === "Pengaturan" ? (
            <div className="space-y-5">
              <div>
                <h2 className="font-serif text-xl font-medium text-slate-900">
                  {name}
                </h2>
                {user?.username && (
                  <p className="text-sm text-slate-500">@{user.username}</p>
                )}
              </div>
              <AIProviderSwitcher />
              <div className="border-t border-slate-200 pt-4">
                <p className="mb-2 text-xs font-semibold text-slate-500">
                  Status koneksi
                </p>
                <CompactHealthBadge compact />
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
                {user?.role === "admin" && (
                  <button
                    className="ej-action"
                    onClick={() => {
                      setPanel("");
                      router.push("/users");
                    }}
                  >
                    <Users className="h-4 w-4" />
                    Kelola pengguna
                  </button>
                )}
                <button
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={logout}
                >
                  <LogOut className="h-4 w-4" />
                  Keluar
                </button>
              </div>
            </div>
          ) : panel === "Catat aktivitas" ? (
            <FlexibleProgressForm
              onSubmit={async (payload) => {
                await apiFetch("/api/progress/append", {
                  method: "POST",
                  body: JSON.stringify(payload),
                });
                invalidateCachePrefix("dashboard:");
                setPanel("");
                setToast("Aktivitas tersimpan");
                window.dispatchEvent(new Event("ej-activity"));
                if (path === "/progress" || path === "/journal")
                  window.location.reload();
              }}
            />
          ) : (
            <div className="room">
              <nav className="mobile-links">{(panel === "Belajar" ? [1, 3, 2] : [4, 5]).map(nav)}</nav>
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
