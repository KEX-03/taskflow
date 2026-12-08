import React, { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../components/Shared/Toast.jsx";
import api from "../utils/api.js";
import { validatePassword } from "../utils/validation.js";
import PasswordInput from "../components/Shared/PasswordInput.jsx";
import usePageTitle from "../utils/usePageTitle.js";

const Profile = () => {
  const { user, updateLocalUser } = useAuth();
  const { addToast } = useToast();

  const [form, setForm] = useState({
    name: user?.name || "",
    bio: user?.bio || "",
    avatar: user?.avatar || "",
  });
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "", confirmNew: "" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);

  usePageTitle("Profile");

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setErrors((prev) => ({ ...prev, [e.target.name]: "" }));
  };

  const handlePwChange = (e) => {
    setPwForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setErrors((prev) => ({ ...prev, [e.target.name]: "" }));
  };

  // ── Save profile ─────────────────────
  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (!form.name || form.name.trim().length < 2) {
      setErrors({ name: "Name must be at least 2 characters." });
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.put("/me", { name: form.name, bio: form.bio, avatar: form.avatar });
      updateLocalUser(data.user);
      addToast("Profile updated!", "success");
    } catch (err) {
      addToast(err.response?.data?.message || "Update failed.", "error");
    } finally {
      setLoading(false);
    }
  };

  // ── Change password ──────────────────
  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (!pwForm.currentPassword) { setErrors({ currentPassword: "Current password is required." }); return; }
    if (!pwForm.newPassword) {
      setErrors({ newPassword: "New password is required." });
      return;
    }

    const passwordErrors = validatePassword(pwForm.newPassword);

    if (passwordErrors.length > 0) {
      setErrors({ newPassword: passwordErrors[0] });
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmNew) { setErrors({ confirmNew: "Passwords do not match." }); return; }

    setPwLoading(true);
    try {
      await api.put("/me", { currentPassword: pwForm.currentPassword, newPassword: pwForm.newPassword });
      setPwForm({ currentPassword: "", newPassword: "", confirmNew: "" });
      addToast("Password changed!", "success");
    } catch (err) {
      addToast(err.response?.data?.message || "Failed.", "error");
    } finally {
      setPwLoading(false);
    }
  };

  const avatarUrl = form.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || "U")}&backgroundColor=3b82f6`;

  return (
    <div className="flex-1 p-6 overflow-y-auto">
      <h1 className="text-xl font-bold text-text mb-6">Profile</h1>

      <div className="max-w-xl space-y-6">
        {/* ── Avatar + Name Header ────── */}
        <div className="bg-surface-card border border-border-subtle rounded-xl p-6 flex items-center gap-5">
          <img src={avatarUrl} alt="avatar" className="w-16 h-16 rounded-full object-cover border-2 border-border" />
          <div>
            <p className="text-lg font-semibold text-text">{form.name || "—"}</p>
            <p className="text-sm text-text-muted">{user?.email}</p>
          </div>
        </div>

        {/* ── Edit Profile ──────────── */}
        <div className="bg-surface-card border border-border-subtle rounded-xl p-6">
          <h2 className="text-sm font-semibold text-text mb-4 uppercase tracking-wide">Edit Profile</h2>
          <form onSubmit={handleProfileSave} noValidate className="space-y-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wide">Full Name</label>
              <input
                id="profile-name"
                name="name"
                value={form.name}
                onChange={handleChange}
                className={`w-full px-3 py-2 text-sm rounded-lg ${errors.name ? "border-red-500 ring-1 ring-red-500" : ""}`}
              />
              {errors.name && <p className="text-red-400 text-xs mt-1">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="profile-bio" className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wide">Bio</label>
              <textarea
                id="profile-bio"
                name="bio"
                value={form.bio}
                maxLength={300}
                onChange={handleChange}
                rows={3}
                placeholder="Tell us about yourself…"
                aria-describedby="profile-bio-counter"
                className="w-full px-3 py-2 text-sm rounded-lg resize-none"
              />
              <p
                id="profile-bio-counter"
                className={`text-xs mt-1 ${
                  form.bio.length >= 280 ? "text-amber-400" : "text-text-muted"
                }`}
              >
                {form.bio.length} / 300<span className="sr-only"> characters used</span>
              </p>
            </div>
            <div>
              <label htmlFor="profile-avatar" className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wide">Avatar URL</label>
              <input
                id="profile-avatar"
                name="avatar"
                value={form.avatar}
                onChange={handleChange}
                placeholder="https://…"
                className="w-full px-3 py-2 text-sm rounded-lg"
              />
              <p className="text-xs text-text-muted mt-1">Leave blank to use auto-generated avatar.</p>
            </div>
            <button type="submit" disabled={loading} className="w-full bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white font-semibold py-2 rounded-lg text-sm transition-colors flex items-center justify-center gap-2">
              {loading ? <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving…</> : "Save Profile"}
            </button>
          </form>
        </div>

        {/* ── Change Password ────────── */}
        <div className="bg-surface-card border border-border-subtle rounded-xl p-6">
          <h2 className="text-sm font-semibold text-text mb-4 uppercase tracking-wide">Change Password</h2>
          <form onSubmit={handlePasswordSave} noValidate className="space-y-4">
            <div>
              <label htmlFor="profile-current-password" className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wide">Current Password</label>
              <PasswordInput
                id="profile-current-password"
                name="currentPassword"
                value={pwForm.currentPassword}
                onChange={handlePwChange}
                placeholder="••••••••"
                hasError={!!errors.currentPassword}
                className="px-3 py-2"
              />
              {errors.currentPassword && <p className="text-red-400 text-xs mt-1">{errors.currentPassword}</p>}
            </div>
            <div>
              <label htmlFor="profile-new-password" className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wide">New Password</label>
              <PasswordInput
                id="profile-new-password"
                name="newPassword"
                value={pwForm.newPassword}
                onChange={handlePwChange}
                placeholder="••••••••"
                hasError={!!errors.newPassword}
                className="px-3 py-2"
              />
              {errors.newPassword && <p className="text-red-400 text-xs mt-1">{errors.newPassword}</p>}
            </div>
            <div>
              <label htmlFor="profile-confirm-new-password" className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wide">Confirm New Password</label>
              <PasswordInput
                id="profile-confirm-new-password"
                name="confirmNew"
                value={pwForm.confirmNew}
                onChange={handlePwChange}
                placeholder="••••••••"
                hasError={!!errors.confirmNew}
                className="px-3 py-2"
              />
              {errors.confirmNew && <p className="text-red-400 text-xs mt-1">{errors.confirmNew}</p>}
            </div>
            <button type="submit" disabled={pwLoading} className="w-full bg-surface-raised hover:bg-surface-hover disabled:opacity-50 text-text font-semibold py-2 rounded-lg text-sm transition-colors flex items-center justify-center gap-2">
              {pwLoading ? <><div className="w-3.5 h-3.5 border-2 border-border border-t-primary-500 rounded-full animate-spin" /> Saving…</> : "Update Password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Profile;
