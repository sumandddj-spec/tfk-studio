// Verifies the OIDC identity token GitHub Actions can hand to a workflow run. The backup renderer uses it to
// prove to the Worker that it is the render workflow of our own repository, so no secret has to be stored in GitHub.
const b64 = (s: string): Uint8Array => { const t = s.replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const json = (s: string) => JSON.parse(new TextDecoder().decode(b64(s)));
const ISS = "https://token.actions.githubusercontent.com";

export type Jwks = { keys: (JsonWebKey & { kid?: string })[] };
export type GhRules = { audience: string; repo: string; workflow: string; nowMs?: number };

export async function verifyGithubOidc(token: string, rules: GhRules, jwks: () => Promise<Jwks>): Promise<{ ok: boolean; why?: string }> {
  try {
    const parts = token.split("."); if (parts.length !== 3) return { ok: false, why: "malformed" };
    const head = json(parts[0]), body = json(parts[1]);
    if (head.alg !== "RS256") return { ok: false, why: "alg" };
    const jwk = (await jwks()).keys.find(k => k.kid === head.kid); if (!jwk) return { ok: false, why: "unknown key" };
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1])))) return { ok: false, why: "signature" };
    const now = (rules.nowMs ?? Date.now()) / 1000;
    if (body.iss !== ISS) return { ok: false, why: "issuer" };
    if (body.aud !== rules.audience) return { ok: false, why: "audience" };
    if (!(body.exp > now) || (body.nbf && body.nbf > now + 60)) return { ok: false, why: "expired" };
    if (String(body.repository || "").toLowerCase() !== rules.repo.toLowerCase()) return { ok: false, why: "repository" };
    if (body.ref !== "refs/heads/main" || body.event_name !== "workflow_dispatch") return { ok: false, why: "ref/event" };
    if (!String(body.workflow_ref || "").toLowerCase().startsWith(`${rules.repo}/.github/workflows/${rules.workflow}@refs/heads/main`.toLowerCase())) return { ok: false, why: "workflow" };
    return { ok: true };
  } catch (e: any) { return { ok: false, why: "error: " + String(e.message).slice(0, 80) }; }
}

export const fetchGithubJwks = async (): Promise<Jwks> => (await fetch(ISS + "/.well-known/jwks")).json() as Promise<Jwks>;
