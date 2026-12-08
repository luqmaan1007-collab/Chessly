import { getFunctions, httpsCallable } from "firebase/functions";
import { app } from "@/integrations/firebase/client";

const functions = getFunctions(app, "us-central1");

export async function finalizeTournamentMatch(gameId: string): Promise<void> {
  const call = httpsCallable<{ gameId: string }, { success: boolean }>(functions, "recordTournamentMatchResult");
  await call({ gameId });
}

export async function deleteHostedTournament(tournamentId: string): Promise<void> {
  const call = httpsCallable<{ tournamentId: string }, { success: boolean }>(functions, "deleteChesslyTournament");
  try {
    await call({ tournamentId });
  } catch (error) {
    const failure = error as { code?: string; message?: string; details?: unknown };
    console.error("Chessly tournament deletion callable failed", {
      tournamentId,
      code: failure.code,
      message: failure.message,
      details: failure.details,
      error,
    });
    const code = failure.code ? `${failure.code}: ` : "";
    const message = failure.message || "The server could not delete this tournament.";
    const details = failure.details ? ` Details: ${JSON.stringify(failure.details)}` : "";
    throw new Error(`${code}${message}${details}`);
  }
}
