import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc,
} from "firebase/firestore";
import { Flag, ShieldAlert, ShieldCheck, Ban } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/integrations/firebase/client";

type Report = {
  id: string; reporterUid: string; reporterName: string; targetUid: string; targetName: string;
  category: string; details: string; gameId?: string; status: "open" | "reviewing" | "resolved" | "dismissed";
  createdAt?: { toDate?: () => Date };
};

const CATEGORIES = [
  ["harassment", "Harassment or bullying"],
  ["cheating", "Cheating or unfair play"],
  ["hate", "Hateful or discriminatory content"],
  ["inappropriate", "Inappropriate username or profile"],
  ["spam", "Spam or suspicious activity"],
  ["other", "Other"],
] as const;

export function SafetyCenter({
  user, targetUserId, targetName, gameId, showAdminQueue = false,
}: {
  user: User | null;
  targetUserId?: string | null;
  targetName?: string;
  gameId?: string;
  showAdminQueue?: boolean;
}) {
  const [moderator, setModerator] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const [blocked, setBlocked] = useState(false);
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("harassment");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!user || user.isAnonymous) { setModerator(false); return; }
    void user.getIdTokenResult().then(token => {
      if (alive) setModerator(token.claims["admin"] === true || token.claims["moderator"] === true);
    }).catch(() => { if (alive) setModerator(false); });
    return () => { alive = false; };
  }, [user]);

  useEffect(() => {
    if (!user || !targetUserId || user.uid === targetUserId) { setBlocked(false); return; }
    return onSnapshot(doc(db, "user_blocks", user.uid + "_" + targetUserId), snap => setBlocked(snap.exists()));
  }, [user?.uid, targetUserId]);

  useEffect(() => {
    if (!showAdminQueue || !moderator) { setReports([]); return; }
    return onSnapshot(query(collection(db, "reports"), orderBy("createdAt", "desc")), snap => {
      setReports(snap.docs.map(item => ({ id: item.id, ...item.data() } as Report)));
    }, error => toast.error("Moderation queue unavailable: " + error.message));
  }, [showAdminQueue, moderator]);

  async function submitReport() {
    if (!user || user.isAnonymous || !targetUserId || targetUserId === user.uid) {
      toast.error("Sign in to report another player."); return;
    }
    if (details.trim().length > 500) { toast.error("Keep details under 500 characters."); return; }
    setBusy(true);
    try {
      await addDoc(collection(db, "reports"), {
        reporterUid: user.uid, reporterName: user.displayName || "Player",
        targetUid: targetUserId, targetName: targetName || "Player",
        category, details: details.trim(), gameId: gameId || null,
        status: "open", createdAt: serverTimestamp(),
      });
      setDetails(""); setOpen(false);
      toast.success("Report sent to the Chessly moderation team.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not send report."); }
    finally { setBusy(false); }
  }

  async function toggleBlock() {
    if (!user || user.isAnonymous || !targetUserId || targetUserId === user.uid) {
      toast.error("Sign in to block another player."); return;
    }
    setBusy(true);
    try {
      const ref = doc(db, "user_blocks", user.uid + "_" + targetUserId);
      if (blocked) await deleteDoc(ref);
      else await setDoc(ref, { ownerUid: user.uid, blockedUid: targetUserId, blockedName: targetName || "Player", createdAt: serverTimestamp() });
      toast.success(blocked ? "Player unblocked." : "Player blocked. You can manage this from your safety settings.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update block list."); }
    finally { setBusy(false); }
  }

  async function setReportStatus(report: Report, status: Report["status"]) {
    if (!moderator) return;
    try { await updateDoc(doc(db, "reports", report.id), { status, reviewedBy: user?.uid, reviewedAt: serverTimestamp() }); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not update report."); }
  }

  if (!targetUserId && !(showAdminQueue && moderator)) return null;

  return <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
    {targetUserId && user?.uid !== targetUserId && <div>
      <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-primary"/><b>Player safety</b></div><div className="flex gap-2">
        <button type="button" onClick={()=>setOpen(value=>!value)} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-bold"><Flag size={14}/> Report</button>
        <button type="button" disabled={busy || !user || user.isAnonymous} onClick={()=>void toggleBlock()} className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-bold text-destructive disabled:opacity-40"><Ban size={14}/>{blocked?"Unblock":"Block"}</button>
      </div></div>
      {open && <div className="mt-3 space-y-3 rounded-xl bg-secondary/60 p-3">
        <label className="block text-xs font-bold">Reason for report</label>
        <select value={category} onChange={event=>setCategory(event.target.value)} className="w-full rounded-lg border border-border bg-background p-3 text-sm">{CATEGORIES.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
        <label className="block text-xs font-bold">Additional details (optional)</label>
        <textarea value={details} onChange={event=>setDetails(event.target.value)} maxLength={500} rows={3} placeholder="Describe what happened. Do not include private information." className="w-full resize-y rounded-lg border border-border bg-background p-3 text-sm"/>
        <div className="flex justify-end gap-2"><button type="button" onClick={()=>setOpen(false)} className="rounded-lg border border-border px-3 py-2 text-xs font-bold">Cancel</button><button type="button" disabled={busy || !user || user.isAnonymous} onClick={()=>void submitReport()} className="rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground disabled:opacity-40">{busy?"Sending…":"Send report"}</button></div>
      </div>}
      {blocked && <p className="mt-2 text-xs text-muted-foreground">This player is blocked on your account. Blocking is stored for your safety; it does not automatically remove them from an already-started match.</p>}
    </div>}
    {showAdminQueue && moderator && <div className="space-y-3">
      <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary"/><b>Moderation queue</b><span className="ml-auto rounded-full bg-secondary px-2 py-1 text-xs font-bold">{reports.filter(report=>report.status==="open"||report.status==="reviewing").length} open</span></div>
      {reports.length===0 && <p className="text-sm text-muted-foreground">No reports yet.</p>}
      {reports.map(report=><article key={report.id} className="space-y-2 rounded-xl border border-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sm">{report.targetName}</b><span className="text-xs text-muted-foreground">{report.category} · {report.status}</span></div>
        <p className="text-xs text-muted-foreground">Reported by {report.reporterName} · {report.details || "No additional details"}</p>
        <div className="flex flex-wrap gap-2">{(["reviewing","resolved","dismissed"] as const).map(status=><button type="button" key={status} onClick={()=>void setReportStatus(report,status)} className="rounded-lg border border-border px-2 py-1.5 text-xs font-bold capitalize">{status}</button>)}</div>
      </article>)}
    </div>}
  </section>;
}
