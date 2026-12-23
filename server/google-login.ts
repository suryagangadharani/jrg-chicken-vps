import { OAuth2Client } from "google-auth-library";

const google = new OAuth2Client();

export async function googleIdentity(credential: unknown, audience: string) {
  if (!audience || typeof credential !== "string" || !credential.trim()) return null;

  const ticket = await google.verifyIdToken({ idToken: credential, audience });
  const claims = ticket.getPayload();
  if (!claims?.sub || claims.email_verified !== true || !claims.email) return null;
  const email = claims.email.trim().toLowerCase();
  // Profiles are linked by email. Only link addresses Google still manages.
  if (!email.endsWith("@gmail.com") && !claims.hd) return null;
  return { email, name: claims.name || email.split("@")[0] };
}
