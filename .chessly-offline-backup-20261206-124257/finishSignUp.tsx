import { createFileRoute } from "@tanstack/react-router";
import ChesslyFinishSignUp from "@/ChesslyFinishSignUp";

export const Route = createFileRoute("/finishSignUp")({
  component: ChesslyFinishSignUp,
});
