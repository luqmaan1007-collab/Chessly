import React, { useEffect, useState } from "react";

import {
  initializeChesslyLogin,
  completeChesslyLogin,
  chesslyHasSignInLink
} from "./chessly-auth-controller.js";

export default function ChesslyFinishSignUp() {
  const [email, setEmail] = useState(
    () => localStorage.getItem("chessly_email_for_signin") || ""
  );

  const [status, setStatus] = useState("Checking sign-in link...");
  const [needsEmail, setNeedsEmail] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function check() {
      try {
        await initializeChesslyLogin();

        if (!chesslyHasSignInLink()) {
          if (active) {
            setStatus("This sign-in link is invalid or expired.");
          }
          return;
        }

        const savedEmail =
          localStorage.getItem("chessly_email_for_signin");

        if (!savedEmail) {
          if (active) {
            setNeedsEmail(true);
            setStatus("Enter the email address that received the link.");
          }
          return;
        }

        const result = await completeChesslyLogin(savedEmail);

        if (active) {
          setStatus("Signed in successfully!");
          window.location.replace("/");
        }
      } catch (error) {
        if (active) setStatus(error.message);
      }
    }

    check();

    return () => {
      active = false;
    };
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);

    try {
      await initializeChesslyLogin();
      await completeChesslyLogin(email);
      setStatus("Signed in successfully!");
      window.location.replace("/");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      padding: 24,
      background: "#101014",
      color: "white",
      fontFamily: "system-ui"
    }}>
      <section style={{
        width: "100%",
        maxWidth: 420,
        padding: 28,
        borderRadius: 20,
        background: "#1d1d25",
        boxSizing: "border-box"
      }}>
        <h1>Chessly</h1>
        <h2>Complete sign in</h2>
        <p>{status}</p>

        {needsEmail && (
          <form onSubmit={submit}>
            <input
              type="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="Your email address"
              style={{
                width: "100%",
                padding: 14,
                borderRadius: 10,
                boxSizing: "border-box",
                marginBottom: 12
              }}
            />

            <button
              type="submit"
              disabled={busy}
              style={{
                width: "100%",
                padding: 14,
                borderRadius: 10,
                cursor: "pointer"
              }}
            >
              {busy ? "Signing in..." : "Confirm email and sign in"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
