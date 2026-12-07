import { getFunctions, httpsCallable } from "firebase/functions";
import { app } from "@/integrations/firebase/client";

const functions = getFunctions(app);

export async function finalizeTournamentMatch(gameId: string): Promise<void> {
  const call = httpsCallable<{ gameId: string }, { success: boolean }>(functions, "recordTournamentMatchResult");
  await call({ gameId });
}

export async function deleteHostedTournament(tournamentId: string): Promise<void> {
  const call = httpsCallable<{ tournamentId: string }, { success: boolean }>(functions, "deleteChesslyTournament");
  await call({ tournamentId });
}
