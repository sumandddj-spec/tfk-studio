// Signed, self-expiring pass for the Kaggle renderer. Verified with the admin secret, so no KV lookup is needed
// (KV is eventually consistent: a freshly written key was sometimes not readable from Kaggle for minutes).
const enc = new TextEncoder();
const sign = async (secret: string, exp: number): Promise<string> => {
  const key = await crypto.subtle.importKey("raw", enc.encode("run:" + secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(String(exp))))].map(x => x.toString(16).padStart(2, "0")).join("").slice(0, 40);
};
export async function mintRunToken(secret: string, ttlSec = 3 * 3600, nowMs = Date.now()): Promise<string> {
  const exp = Math.floor(nowMs / 1000) + ttlSec;
  return `rt_${exp}_${await sign(secret, exp)}`;
}
export async function validRunToken(secret: string, tok: string, nowMs = Date.now()): Promise<boolean> {
  const m = /^rt_(\d{10})_([0-9a-f]{40})$/.exec(tok); if (!m || !secret || Number(m[1]) * 1000 < nowMs) return false;
  const want = await sign(secret, Number(m[1])); let d = 0; for (let i = 0; i < 40; i++) d |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
  return d === 0;
}
