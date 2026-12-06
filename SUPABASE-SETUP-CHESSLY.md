# Chessly Supabase setup

## Email code verification (OTP)

Chessly's signup screen now asks for the short code sent by Supabase Auth. In the Supabase Dashboard, open **Authentication → Email Templates → Confirm signup** and make the email body display the token variable `{{ .Token }}` (not only the confirmation URL `{{ .ConfirmationURL }}`). Save the template. Keep email confirmations enabled. The app calls `verifyOtp({ email, token, type: "signup" })`.

This changes signup confirmation to a code entry screen; it does not disable verification. Password sign-in remains unchanged.

## Initial ratings

Run `supabase/migrations/202612050002_chessly_elo_defaults.sql` in the Supabase SQL Editor. It sets new profile defaults to 100 and only resets profiles that have played zero games and still have all five old ratings at 1200.

## Rating behavior

The app applies the standard Elo expected-score formula with K=32 to completed games, using the Rapid rating pool for the current untimed game screen. The displayed rating is a local client-side result; for production competitive ratings, calculate and persist results on a trusted server/Edge Function after validating the final game record. Guests do not retain ratings beyond their temporary session.

## Audio credits

Move, capture, and game-end audio are loaded from the `Chess_analyzer` repository's `assets/sounds/` folder through jsDelivr. Its CREDITS.md identifies these synthesized sounds as CC0 1.0. Source: https://github.com/imutkarsht/Chess_analyzer/blob/master/CREDITS.md
