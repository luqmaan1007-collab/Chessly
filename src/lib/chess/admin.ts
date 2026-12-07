import { getFunctions, httpsCallable } from "firebase/functions";
import { getApp } from "firebase/app";

export type AdminAction = "promote" | "demote" | "ban" | "unban";

export async function runAdminAction(uid: string, action: AdminAction): Promise<void> {
  const callable = httpsCallable<{ uid: string; action: AdminAction }, { success: boolean }>(
    getFunctions(getApp()),
    "manageChesslyUser",
  );
  await callable({ uid, action });
}

export async function ensureChesslyOwner(): Promise<void> {
  const callable = httpsCallable<void, { owner: boolean }>(
    getFunctions(getApp()),
    "ensureChesslyOwner",
  );
  await callable();
}
