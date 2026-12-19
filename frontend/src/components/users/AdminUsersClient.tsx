"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { apiFetch, formatIndonesianDate } from "@/lib/api";
import { AuthUser, UserRole, UserWithStats } from "@/types/auth";

export default function AdminUsersClient() {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<UserWithStats[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form Tambah User Baru
  const [newName, setNewName] = useState<string>("");
  const [newUsername, setNewUsername] = useState<string>("");
  const [newPassword, setNewPassword] = useState<string>("");
  const [newRole, setNewRole] = useState<UserRole>("user");
  const [creating, setCreating] = useState<boolean>(false);

  // Reset Password Inline per User ID
  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [resetPasswordText, setResetPasswordText] = useState<string>("");
  const [savingReset, setSavingReset] = useState<boolean>(false);

  // Konfirmasi Hapus 2 Klik
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await apiFetch<UserWithStats[]>("/api/admin/users");
      setUsers(list ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat daftar pengguna."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (currentUser?.role !== "admin") {
      Promise.resolve().then(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const list = await apiFetch<UserWithStats[]>("/api/admin/users");
        if (!active) return;
        setUsers(list ?? []);
        setErrorMsg(null);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : "Gagal memuat daftar pengguna."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [currentUser?.role]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  if (currentUser?.role !== "admin") {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-950">
        <div className="flex items-center gap-2 font-bold">
          <Shield className="h-5 w-5 text-amber-700" />
          <span>Halaman Khusus Admin</span>
        </div>
        <p className="mt-1.5 text-sm">
          Hanya akun berstatus Admin yang dapat mengelola daftar pengguna.
        </p>
      </div>
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!newName.trim() || !newUsername.trim() || !newPassword.trim()) {
      setErrorMsg("Nama, username, dan password wajib diisi.");
      return;
    }

    setCreating(true);
    try {
      const created = await apiFetch<AuthUser>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          name: newName.trim(),
          username: newUsername.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      setNewName("");
      setNewUsername("");
      setNewPassword("");
      setNewRole("user");
      setToastMsg(`Akun @${created.username} (${created.name}) berhasil dibuat!`);
      await fetchUsers();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menambahkan pengguna baru."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async (targetUser: UserWithStats) => {
    if (resetPasswordText.trim().length < 4) {
      setErrorMsg("Password baru minimal 4 karakter.");
      return;
    }

    setSavingReset(true);
    setErrorMsg(null);
    try {
      await apiFetch<AuthUser>(`/api/admin/users/${targetUser.id}`, {
        method: "PATCH",
        body: JSON.stringify({ password: resetPasswordText }),
      });
      setResetUserId(null);
      setResetPasswordText("");
      setToastMsg(`Password untuk @${targetUser.username} berhasil diperbarui!`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal mereset password."
      );
    } finally {
      setSavingReset(false);
    }
  };

  const handleToggleRole = async (targetUser: UserWithStats) => {
    const nextRole: UserRole = targetUser.role === "admin" ? "user" : "admin";
    setErrorMsg(null);
    try {
      await apiFetch<AuthUser>(`/api/admin/users/${targetUser.id}`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      setToastMsg(
        `Role @${targetUser.username} diubah menjadi ${nextRole.toUpperCase()}.`
      );
      await fetchUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal mengubah role.");
    }
  };

  const handleDeleteUser = async (targetUser: UserWithStats) => {
    if (confirmDeleteId !== targetUser.id) {
      setConfirmDeleteId(targetUser.id);
      return;
    }

    setDeletingId(targetUser.id);
    setErrorMsg(null);
    try {
      await apiFetch<{ deleted_id: number }>(
        `/api/admin/users/${targetUser.id}`,
        { method: "DELETE" }
      );
      setConfirmDeleteId(null);
      setToastMsg(`Akun @${targetUser.username} beserta datanya telah dihapus.`);
      await fetchUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus user.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Panel Admin (@{currentUser.username})</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Kelola Pengguna
          </h1>
          <p className="mt-1 text-[15px] text-slate-600">
            Tambahkan akun teman belajar, reset password bila teman lupa, atau
            kelola akses pengguna. Data belajar tiap akun terisolasi penuh.
          </p>
        </div>

        <div className="self-start rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-center sm:self-center">
          <span className="block text-xs font-semibold uppercase tracking-wide text-indigo-700">
            Total Akun
          </span>
          <span className="text-2xl font-bold tabular-nums text-indigo-950">
            {users.length}
          </span>
        </div>
      </header>

      {toastMsg && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 shadow-xs"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <span>{toastMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Form Tambah User Baru */}
      <form
        onSubmit={handleCreateUser}
        className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3.5">
          <UserPlus className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">
            Tambah Akun Teman Baru
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="admin-new-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Nama
            </label>
            <input
              id="admin-new-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nama teman"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-new-username"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Username
            </label>
            <input
              id="admin-new-username"
              type="text"
              autoCapitalize="none"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="username_teman"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-new-password"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Password
            </label>
            <input
              id="admin-new-password"
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 4 karakter"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="admin-new-role"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Role
            </label>
            <select
              id="admin-new-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="user">User (Teman Belajar)</option>
              <option value="admin">Admin</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-[15px] font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
          >
            {creating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>{creating ? "Menyimpan..." : "＋ Buat Akun"}</span>
          </button>
        </div>
      </form>

      {/* Daftar Seluruh Pengguna */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-indigo-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Daftar Akun Terdaftar
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void fetchUsers()}
            aria-label="Muat ulang daftar pengguna"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12 text-slate-600">
            <Loader2 className="mr-2.5 h-5 w-5 animate-spin text-indigo-600" />
            <span>Memuat daftar pengguna...</span>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            {users.map((u) => {
              const isSelf = u.id === currentUser.id;
              const joinedDate = u.created_at
                ? formatIndonesianDate(u.created_at.slice(0, 10))
                : "";

              return (
                <article
                  key={u.id}
                  className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {u.name}
                        </h3>
                        <span className="font-mono text-xs font-semibold text-slate-500">
                          @{u.username}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            u.role === "admin"
                              ? "bg-indigo-100 text-indigo-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {u.role === "admin" ? "Admin" : "User"}
                        </span>
                        {isSelf && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                            Akunmu
                          </span>
                        )}
                      </div>

                      {joinedDate && (
                        <p className="mt-1 text-xs text-slate-500">
                          Terdaftar: {joinedDate}
                        </p>
                      )}

                      {/* Ringkasan Aktivitas Belajar */}
                      <div className="mt-2.5 flex flex-wrap gap-2 text-xs font-medium text-slate-600">
                        <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                          📅 {u.progress_days} hari progress
                        </span>
                        <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                          ✍️ {u.grammar_notes} grammar
                        </span>
                        <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                          📈 {u.error_insights} insights
                        </span>
                        <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                          📚 {u.vocab_notes} vocab
                        </span>
                      </div>
                    </div>

                    {/* Aksi Admin */}
                    <div className="flex flex-wrap items-center gap-2 self-start">
                      <button
                        type="button"
                        onClick={() => {
                          setResetUserId(resetUserId === u.id ? null : u.id);
                          setResetPasswordText("");
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                        <span>Reset Password</span>
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {u.role === "admin"
                            ? "Jadikan User"
                            : "Jadikan Admin"}
                        </button>
                      )}

                      {!isSelf && (
                        <>
                          {confirmDeleteId === u.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u)}
                                disabled={deletingId === u.id}
                                className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                {deletingId === u.id
                                  ? "Menghapus..."
                                  : "Ya, Hapus"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Form Inline Reset Password */}
                  {resetUserId === u.id && (
                    <div className="mt-3 flex flex-col gap-2 border-t border-slate-200/80 pt-3 sm:flex-row">
                      <input
                        type="text"
                        value={resetPasswordText}
                        onChange={(e) => setResetPasswordText(e.target.value)}
                        placeholder={`Password baru untuk @${u.username}...`}
                        className="w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[16px] text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleResetPassword(u)}
                          disabled={savingReset}
                          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                        >
                          {savingReset ? "Menyimpan..." : "Simpan Password"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setResetUserId(null)}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
