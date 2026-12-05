// Translation reply parsing. Models are asked for plain labelled lines instead of JSON, because the free Llama model
// kept producing JSON with broken quotes in Hindi/Spanish. Lines survive quotes, commas and stray text around them.
export type Tr = { title: string; hook: string; caption: string; narrations: string[] };

const strip = (s: string) => s.replace(/\*\*|__|`/g, "").trim();

// Expected shape:  TITLE: ...  HOOK: ...  CAPTION: ...  1: ...  2: ...   (n narrations)
export function parseLines(text: string, n: number): Tr | null {
  let title = "", hook = "", caption = "";
  const nar: Record<number, string> = {};
  let last = 0; // narration number the previous line belonged to, for wrapped lines
  for (const raw of String(text).replace(/```[a-z]*/gi, "").split(/\r?\n/)) {
    const line = strip(raw); if (!line) continue;
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^title\s*[:：]\s*(.+)$/i))) { title = m[1].trim(); last = 0; }
    else if ((m = line.match(/^hook\s*[:：]\s*(.+)$/i))) { hook = m[1].trim(); last = 0; }
    else if ((m = line.match(/^caption\s*[:：]\s*(.+)$/i))) { caption = m[1].trim(); last = 0; }
    else if ((m = line.match(/^(\d{1,2})\s*[:：.)\-]\s*(.+)$/)) && +m[1] >= 1 && +m[1] <= n) { last = +m[1]; nar[last] = m[2].trim().replace(/^["“«]|["”»]$/g, ""); }
    else if (last) nar[last] += " " + line.replace(/^["“«]|["”»]$/g, ""); // a narration the model wrapped onto the next line
  }
  const narrations = Array.from({ length: n }, (_, i) => nar[i + 1] || "");
  if (!title || narrations.some(t => !t.trim())) return null;
  return { title, hook, caption, narrations };
}

// Fallback for a model that answered in JSON anyway. Repairs trailing commas and smart quotes used as JSON quotes.
export function parseJsonish(text: string, code: string, n: number): Tr | null {
  const body = String(text).replace(/```[a-z]*/gi, "");
  const a = body.indexOf("{"), b = body.lastIndexOf("}"); if (a < 0 || b < a) return null;
  let s = body.slice(a, b + 1);
  for (const attempt of [s, s.replace(/,\s*([}\]])/g, "$1"), s.replace(/,\s*([}\]])/g, "$1").replace(/[“”]/g, '"')]) {
    try {
      const j = JSON.parse(attempt), x = j[code] ?? j;
      if (x && typeof x.title === "string" && Array.isArray(x.narrations) && x.narrations.length === n && x.narrations.every((t: any) => typeof t === "string" && t.trim()))
        return { title: x.title, hook: String(x.hook || ""), caption: String(x.caption || ""), narrations: x.narrations.map(String) };
    } catch { /* try next repair */ }
  }
  return null;
}

export const parseTranslation = (text: string, code: string, n: number): Tr | null => parseLines(text, n) ?? parseJsonish(text, code, n);
