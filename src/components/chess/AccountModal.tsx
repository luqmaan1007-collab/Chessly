import { useState } from "react";
import { X, Trophy, Upload, LogOut, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { compressProfileImage } from "@/lib/profile-image";
import { COUNTRIES, getCountryFlag } from "@/lib/chess/countries";

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
}

export function AccountModal({ open, onClose }: AccountModalProps) {
  const { user, isGuest, profile, signIn, signUp, signOut, updateProfile } = useAuth();
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [country, setCountry] = useState(profile.country);
  const [avatarUrl, setAvatarUrl] = useState<string>(profile.avatar_url ?? "");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleAvatarFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      setAvatarUrl(await compressProfileImage(file));
      toast.success("Profile picture ready. Save your profile to apply it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not compress this image.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { toast.error("Enter your email address."); return; }
    setBusy(true);
    const { error } = await signIn(email.trim());
    setBusy(false);
    if (error) toast.error(error);
    else toast.success("Sign-in link sent. Check your email.");
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !displayName.trim()) {
      toast.error("Provide your name and email address.");
      return;
    }
    setBusy(true);
    const { error } = await signUp({
      email: email.trim(), displayName: displayName.trim(), country,
      avatarUrl: avatarUrl.trim() || null,
    });
    setBusy(false);
    if (error) toast.error(error);
    else toast.success("Account sign-in link sent. Check your email.");
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error("Display name cannot be empty.");
      return;
    }
    setBusy(true);
    const { error } = await updateProfile({
      display_name: displayName.trim(),
      country,
      avatar_url: avatarUrl.trim() || null,
    });
    setBusy(false);
    if (error) {
      toast.error(error);
    } else {
      toast.success("Profile updated!");
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-5 w-5" />
        </button>

        {user || isGuest ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="h-14 w-14 overflow-hidden rounded-lg border border-border bg-secondary flex items-center justify-center font-display text-lg font-bold text-foreground">
                {avatarUrl ? (
                  <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
                ) : (
                  <span>{profile.display_name.slice(0, 2).toUpperCase()}</span>
                )}
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-foreground">
                  {profile.display_name} {getCountryFlag(profile.country)}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {profile.games_played} games • {profile.wins}W / {profile.draws}D / {profile.losses}L
                </p>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-1.5 rounded-lg bg-secondary/70 p-2.5 text-center">
              {[
                ["Bullet", profile.elo_bullet],
                ["Blitz", profile.elo_blitz],
                ["Rapid", profile.elo_rapid],
                ["Classic", profile.elo_classical],
                ["960", profile.elo_fischer],
              ].map(([label, elo]) => (
                <div key={String(label)}>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {label}
                  </div>
                  <div className="font-display text-sm font-bold text-primary">{elo}</div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Display Name
                </label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Country
                </label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Profile Picture (Upload)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="Choose a local image below"
                    className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                  <label className="cursor-pointer rounded-lg border border-border bg-secondary px-3 py-2 text-xs font-medium text-foreground hover:bg-accent flex items-center gap-1.5">
                    <Upload className="h-3.5 w-3.5" />
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleAvatarFile(e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95 disabled:opacity-50"
                >
                  {busy ? "Saving..." : "Save Profile"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    toast.success("Signed out");
                    onClose();
                  }}
                  className="rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm font-medium text-foreground hover:bg-accent flex items-center gap-1.5"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-primary" />
              <h2 className="font-display text-xl font-bold text-foreground">
                {tab === "signin" ? "Sign In to Chessly" : "Create Chessly Account"}
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1">
              <button type="button" onClick={() => setTab("signin")} className={`rounded-md py-1.5 text-xs font-semibold ${tab === "signin" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>Sign In</button>
              <button type="button" onClick={() => setTab("signup")} className={`rounded-md py-1.5 text-xs font-semibold ${tab === "signup" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>Create Account</button>
            </div>
            <form onSubmit={tab === "signin" ? handleSignIn : handleSignUp} className="space-y-3">
              {tab === "signup" && <>
                <input required placeholder="Display name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none" />
                <select value={country} onChange={(e) => setCountry(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none">
                  {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.flag} {c.name}</option>)}
                </select>
                <input placeholder="Avatar image URL (optional)" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none" />
              </>}
              <input required type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none" />
              <button type="submit" disabled={busy} className="w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-primary-foreground hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2">
                <UserCheck className="h-4 w-4" /> {busy ? "Sending link..." : "Email me a sign-in link"}
              </button>
              <p className="text-xs text-center text-muted-foreground">No password needed. The email link signs you in and verifies your email address.</p>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}