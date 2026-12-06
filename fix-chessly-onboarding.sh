#!/data/data/com.termux/files/usr/bin/bash
# Chessly onboarding fix: editable guest username + profile picture picker.
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if [[ ! -f package.json || ! -f src/routes/index.tsx || ! -f src/hooks/useAuth.tsx ]]; then
  echo "ERROR: Run this script from the Chessly project root (the folder containing package.json)." >&2
  exit 1
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP=".chessly-onboarding-backup-$STAMP"
mkdir -p "$BACKUP/src/routes" "$BACKUP/src/hooks"
cp src/routes/index.tsx "$BACKUP/src/routes/index.tsx"
cp src/hooks/useAuth.tsx "$BACKUP/src/hooks/useAuth.tsx"

python3 <<'PY'
from pathlib import Path
p = Path('src/routes/index.tsx')
s = p.read_text()

# Add a browser-side image compressor. Small JPEG data URLs work for both guests
# (sessionStorage) and Firebase profiles, without requiring Storage permissions.
anchor = 'function ChesslyHome() {'
helper = '''async function compressProfileImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Choose an image smaller than 8 MB.");
  const source = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be opened."));
    img.src = source;
  });
  const maxSide = 384;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image processing is unavailable in this browser.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

'''
if 'async function compressProfileImage' not in s:
    if anchor not in s: raise SystemExit('Could not find ChesslyHome insertion point; no changes made.')
    s = s.replace(anchor, helper + anchor, 1)

old = '  const [displayName, setDisplayName] = useState("");\n'
new = '  const [displayName, setDisplayName] = useState(profile.display_name === "Guest Player" ? "" : profile.display_name);\n  const [onboardingAvatar, setOnboardingAvatar] = useState(profile.avatar_url ?? "");\n  const [avatarBusy, setAvatarBusy] = useState(false);\n'
if old in s:
    s = s.replace(old, new, 1)
elif 'const [onboardingAvatar, setOnboardingAvatar]' not in s:
    raise SystemExit('Could not find displayName state declaration; no changes made.')

# Hydrate name/photo once profile data becomes available, but never replace an
# actively edited (including intentionally cleared) input on each render.
anchor = '  useEffect(() => {\n    if ((user || isGuest) && typeof window !== "undefined") {'
insert = '''  useEffect(() => {
    if (!displayName && profile.display_name && profile.display_name !== "Guest Player") {
      setDisplayName(profile.display_name);
    }
  }, [profile.display_name]);

  useEffect(() => {
    if (!onboardingAvatar && profile.avatar_url) setOnboardingAvatar(profile.avatar_url);
  }, [profile.avatar_url]);

'''
if 'if (!displayName && profile.display_name' not in s:
    if anchor not in s: raise SystemExit('Could not find onboarding state effect insertion point; no changes made.')
    s = s.replace(anchor, insert + anchor, 1)

old = '''    <label className="mt-6 block text-sm font-semibold">Player name</label><input value={displayName || profile.display_name} onChange={e=>setDisplayName(e.target.value)} maxLength={24} className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3"/>
    <button onClick={async()=>{const name=(displayName || profile.display_name || "Chess Player").trim();await updateProfile({display_name:name});(isGuest ? window.sessionStorage : window.localStorage).setItem("chessly-onboarding-done","1");setOnboardingDone(true);}} className="mt-5 w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground">Continue to dashboard</button>'''
new = '''    <div className="mt-6 flex flex-col items-center gap-3">
      <div className="grid h-28 w-28 place-items-center overflow-hidden rounded-full border-2 border-primary/50 bg-secondary text-4xl font-black text-muted-foreground">
        {onboardingAvatar ? <img src={onboardingAvatar} alt="Profile preview" className="h-full w-full object-cover" /> : <span>{(displayName.trim()[0] || "♟").toUpperCase()}</span>}
      </div>
      <label className="cursor-pointer rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">
        {avatarBusy ? "Preparing image…" : "Choose profile picture"}
        <input type="file" accept="image/*" className="hidden" disabled={avatarBusy} onChange={async e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!file) return;
          setAvatarBusy(true);
          try { setOnboardingAvatar(await compressProfileImage(file)); }
          catch (error) { toast.error(error instanceof Error ? error.message : "Could not use that image."); }
          finally { setAvatarBusy(false); }
        }} />
      </label>
      {onboardingAvatar && <button type="button" onClick={() => setOnboardingAvatar("")} className="text-xs text-muted-foreground underline">Remove picture</button>}
    </div>
    <label className="mt-6 block text-sm font-semibold">Player name</label>
    <input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Choose a player name (optional)" maxLength={24} className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-3"/>
    <button disabled={avatarBusy} onClick={async()=>{
      const name = displayName.trim();
      const result = await updateProfile({display_name:name, avatar_url:onboardingAvatar || null});
      if (result.error) { toast.error(result.error); return; }
      (isGuest ? window.sessionStorage : window.localStorage).setItem("chessly-onboarding-done","1");
      setOnboardingDone(true);
    }} className="mt-5 w-full rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-50">Continue to dashboard</button>'''
if old in s:
    s = s.replace(old, new, 1)
elif 'Choose profile picture' not in s:
    raise SystemExit('Could not find original onboarding markup; no changes made.')

# Render the selected profile picture on the profile card too.
old_profile = '<div className="grid h-24 w-24 place-items-center rounded-2xl bg-secondary text-6xl">♟</div>'
new_profile = '<div className="grid h-24 w-24 place-items-center overflow-hidden rounded-2xl bg-secondary text-6xl">{profile.avatar_url ? <img src={profile.avatar_url} alt={profile.display_name || "Player"} className="h-full w-full object-cover"/> : "♟"}</div>'
if old_profile in s:
    s = s.replace(old_profile, new_profile, 1)

p.write_text(s)
print('Updated src/routes/index.tsx')
PY

# Confirm the exact fixes landed before reporting success.
grep -q 'value={displayName} onChange' src/routes/index.tsx || { echo "ERROR: Username input patch was not applied." >&2; exit 1; }
grep -q 'Choose profile picture' src/routes/index.tsx || { echo "ERROR: Profile picture UI patch was not applied." >&2; exit 1; }

echo
echo "Chessly onboarding updated successfully."
echo "Backup saved in: $BACKUP"
echo "Fixes: clearing the username no longer restores 'Guest Player'; onboarding now supports a profile picture preview, selection, and removal."
echo
echo "Start the app with: npm run dev"
