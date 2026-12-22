"use client";

import Image from "next/image";
import { Fragment, useState } from "react";
import {
  AlertCircle,
  KeyRound,
  Loader2,
  LogIn,
  Smile,
  User as UserIcon,
  UserPlus,
} from "lucide-react";
import ColdStartBanner from "@/components/ColdStartBanner";
import { useAuth } from "@/context/AuthContext";

type AuthMode = "login" | "register";

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loadingAuth, login, register } = useAuth();

  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState<string>("");
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (loadingAuth) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md">
          <ColdStartBanner />
        </div>
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-600 shadow-xs">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          <span>Memuat ruang belajarmu...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorMsg(null);

      const trimmedUsername = username.trim();
      const trimmedName = name.trim();
      if (mode === "register" && !trimmedName) {
        setErrorMsg("Isi nama panggilanmu terlebih dahulu.");
        return;
      }
      if (!trimmedUsername || !password.trim()) {
        setErrorMsg("Isi username dan password terlebih dahulu.");
        return;
      }

      setSubmitting(true);
      try {
        if (mode === "login") {
          await login(trimmedUsername, password);
        } else {
          await register(trimmedName, trimmedUsername, password);
        }
        setName("");
        setUsername("");
        setPassword("");
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Gagal memproses akun. Silakan coba lagi."
        );
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top_left,#386852,#123a30_65%)] px-4 py-8">
        <div className="w-full max-w-md">
          <ColdStartBanner />

          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col items-center text-center">
              <Image
                src="/logo.jpg"
                alt="English Journal Hub Logo"
                width={56}
                height={56}
                priority
                className="h-14 w-14 rounded-2xl object-cover shadow-sm"
              />
              <span className="ej-label mt-4">IELTS • Study Studio</span>
              <h1 className="mt-2 text-4xl font-serif tracking-tight text-indigo-900">
                English Journal
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Masuk untuk melanjutkan latihan, merekam sesi speaking, dan menulis jurnal.
              </p>
            </div>

            {/* Tab Masuk / Buat Akun Baru */}
            <div className="mt-6 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-all ${
                  mode === "login"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LogIn className="h-4 w-4" />
                <span>Masuk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-semibold transition-all ${
                  mode === "register"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <UserPlus className="h-4 w-4" />
                <span>Daftar Baru</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === "register" && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700"
                  >
                    <Smile className="h-4 w-4 text-indigo-600" />
                    <span>Nama Panggilan</span>
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Raka Pratama"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-username"
                  className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700"
                >
                  <UserIcon className="h-4 w-4 text-indigo-600" />
                  <span>Username</span>
                </label>
                <input
                  id="auth-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Contoh: chikalnazmi"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700"
                >
                  <KeyRound className="h-4 w-4 text-indigo-600" />
                  <span>Password</span>
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 4 karakter"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                ) : mode === "login" ? (
                  <LogIn className="h-4.5 w-4.5" />
                ) : (
                  <UserPlus className="h-4.5 w-4.5" />
                )}
                <span>
                  {submitting
                    ? "Memproses..."
                    : mode === "login"
                    ? "Masuk ke Ruang Belajar"
                    : "Buat Akun & Langsung Masuk"}
                </span>
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // Key berdasarkan user.id memastikan seluruh state halaman bersih saat ganti akun
  return <Fragment key={user.id}>{children}</Fragment>;
}
