// Plan 72 · notificaciones programadas (las llama pg_cron) y llave pública VAPID para la app
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

async function secret(k: string) { const { data } = await sb.from("app_secrets").select("v").eq("k", k).maybeSingle(); return data?.v as string | undefined; }
async function vapid() {
  let pub = await secret("vapid_public"), priv = await secret("vapid_private");
  if (!pub || !priv) {
    const keys = webpush.generateVAPIDKeys(); pub = keys.publicKey; priv = keys.privateKey;
    await sb.from("app_secrets").upsert([{ k: "vapid_public", v: pub }, { k: "vapid_private", v: priv }]);
  }
  return { pub, priv };
}

const START = Date.UTC(2026, 11, 14);
const WO: Record<number, [string, string]> = {
  1: ["Fuerza inferior", "Sentadilla 4×6–8 · Peso muerto rumano 3×8–10 · Zancadas 3×10 · Hip thrust 3×10–12 · Pantorrilla 3×15 · Plancha 3×45 s"],
  2: ["Fuerza superior", "Press de banca 4×6–8 · Remo 4×8–10 · Press militar 3×8–10 · Dominadas o jalón 3×10 · Fondos 2×10–12 · Curl 2×12"],
  3: ["Acondicionamiento HYROX", "5 rondas: 800 m correr + 20 wall balls + 20 m farmer carry + 10 burpees salto largo · 90 s descanso"],
  4: ["Fuerza cuerpo completo", "Peso muerto 4×5 · Press inclinado 3×8–10 · Búlgara 3×8 · Remo inclinado 3×10–12 · Farmer carry 4×40 m · Dead bug 3×10"],
  5: ["Cardio zona 2 + core", "40–50 min a ritmo de plática · Plancha lateral 3×30 s · Pallof press 3×10"],
  6: ["Descanso activo", "Caminata 30–60 min · 8,000–10,000 pasos"],
  0: ["Descanso activo", "Caminata 30–60 min · 8,000–10,000 pasos"],
};
const M = {
  d: [["1 huevo + 4 claras + 2 tortillas + fruta", 390, 25], ["Yogurt griego 200 g + 40 g avena + frutos rojos + nueces", 464, 28], ["Licuado: scoop + leche light + plátano + avena", 453, 37]],
  c: [["Pollo 180 g + 3/4 taza frijoles + verduras + aguacate", 499, 56], ["Pollo 150 g + 1 taza lentejas + verduras", 447, 56], ["Res 150 g + 1 taza quinoa + verduras", 536, 41], ["Pescado 200 g + 200 g camote + verduras", 534, 46], ["Salmón 150 g + 150 g plátano macho al horno", 543, 35], ["Res 150 g + 3 tortillas + verduras + aguacate", 604, 39]],
  s: [["Atún + 2 tostadas horneadas + pepino", 245, 29], ["Scoop de proteína + manzana", 200, 24], ["Cottage 150 g + fruta", 215, 17]],
  n: [["Pollo 150 g + verduras + 2 tortillas", 357, 41], ["Tacos de bistec 120 g con nopales", 420, 32], ["Salmón 150 g + verduras + 1/2 taza frijoles", 475, 41]],
} as Record<string, [string, number, number][]>;

function mx() { const n = new Date(Date.now() - 6 * 3600e3); return n; } // hora de CDMX en campos UTC
function week(n: Date) { return Math.floor((Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - START) / 864e5 / 7) + 1; }

function planText() {
  const n = mx(), wd = n.getUTCDay(), w = week(n);
  const doy = Math.floor((Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - Date.UTC(n.getUTCFullYear(), 0, 0)) / 864e5);
  const pick = (k: string) => M[k][doy % M[k].length];
  const d = pick("d"), c = pick("c"), s = pick("s"), e = pick("n");
  const k = d[1] + c[1] + s[1] + e[1], p = d[2] + c[2] + s[2] + e[2];
  const extra = 2000 - k > 150 ? ` Te faltan ~${2000 - k} kcal: agrega 1 porción de carbs antes de entrenar${160 - p > 20 ? " y 1 scoop de proteína" : ""}.` : "";
  const days = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const title = `${w >= 1 ? "Semana " + w : "Mañana arrancas"} · ${days[wd]} · ${WO[wd][0]}`;
  const body = `GYM: ${WO[wd][1]}\nDESAYUNO: ${d[0]}\nCOMIDA: ${c[0]}\nCOLACIÓN: ${s[0]}\nCENA: ${e[0]}\nTotal ~${k} kcal · ${p} g proteína.${extra}`;
  return { title, body };
}

const TEMAS: Record<number, string> = {
  7: "ya entrenó mientras otros dormían; el día se gana temprano; disciplina como estilo de vida",
  10: "trabajo y dinero: hambre de crecer, enfoque, nadie va a construir su empresa por él; lo hace por su familia",
  13: "la comida: no romper la dieta, por su salud (triglicéridos altos), por sus hijas, por verlas crecer; el antojo dura 10 minutos y el arrepentimiento todo el día; gratitud a Dios por lo que tiene en el plato",
  16: "la hora del impulso: el pan, la botana, el 'nomás tantito'; cortar el impulso en seco; seguir trabajando y facturando",
  19: "cierre del día: confiar en Dios, disfrutar a su familia, reírse, la vida es muy divertida y se vive completa; mañana a las 4:30 se vuelve a ganar; soltar el celular",
};
async function fraseText() {
  const h = mx().getUTCHours(); const key = [7, 10, 13, 16, 19].reduce((a, b) => Math.abs(b - h) < Math.abs(a - h) ? b : a);
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  const fallback = "El antojo es débil. Tú no. Sigue.";
  if (!apiKey) return fallback;
  const prompt = `Escribe UNA frase motivacional dura en español de México para Alex (37 años, empresario, casado, dos hijas, cree en Dios, está bajando de 80 a 72 kg con gym a las 5:40 am). Tema: ${TEMAS[key]}. Tono: entrenador seco que no deja rajarse, frases cortas que pegan, puede llevar una grosería leve. Confronta al antojo, la flojera y la excusa, nunca a Alex: no lo insultes. Sin cursilería, sin emojis, sin comillas, sin citar autores ni versículos. Máximo 22 palabras. Varía el ángulo (semilla ${Date.now() % 997}). Responde solo la frase.`;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 120, messages: [{ role: "user", content: prompt }] }) });
    const j = await r.json(); const t = j?.content?.[0]?.text?.trim(); return t || fallback;
  } catch { return fallback; }
}

async function sendAll(title: string, body: string, kind: string) {
  const { pub, priv } = await vapid();
  webpush.setVapidDetails("mailto:plan72@alexdelangel.mx", pub, priv);
  const { data: subs } = await sb.from("push_subs").select("endpoint,user_id,sub");
  const users = new Set<string>();
  let sent = 0;
  for (const s of subs || []) {
    users.add(s.user_id);
    try { await webpush.sendNotification(s.sub, JSON.stringify({ title, body, kind, url: "/" }), { TTL: 3600 * 6, urgency: "high" }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint); }
  }
  if (!users.size) { const { data } = await sb.auth.admin.listUsers(); data?.users?.forEach((u) => users.add(u.id)); }
  for (const u of users) await sb.from("feed").insert({ user_id: u, kind, body: kind === "frase" ? body : title + "\n" + body });
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const b = await req.json().catch(() => ({}));
  if (b.kind === "vapid" || b.kind === "config") return json({ key: (await vapid()).pub, anon: Deno.env.get("SUPABASE_ANON_KEY") });
  if (req.headers.get("x-cron-key") !== (await secret("cron_key"))) return json({ error: "no" }, 401);
  if (b.kind === "plan") { const t = planText(); return json({ sent: await sendAll(t.title, t.body, "plan") }); }
  if (b.kind === "frase") { const f = await fraseText(); return json({ sent: await sendAll("Plan 72", f, "frase") }); }
  if (b.kind === "checkin") { const w = week(mx()); return json({ sent: await sendAll(`Check-in semana ${w}`, "Antes de entrenar: pésate en ayunas, mide tu cintura y tómate la foto con la misma luz. Regístralo en Progreso." + (w === 12 ? " Esta semana repite perfil de lípidos y ácido úrico." : "") + (w === 8 ? " Semana de descarga: mitad de series." : ""), "checkin") }); }
  if (b.kind === "test") { return json({ sent: await sendAll("Plan 72", "Notificaciones activadas. Mañana a las 4:28 llega tu plan.", "frase") }); }
  return json({ error: "kind" }, 400);
});
