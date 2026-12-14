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

const SITE = "https://plan72.alexdelangel.mx";
const FRASES: Record<string, string[]> = {"7": ["Mientras dormían, tú ya ganaste.", "Disciplina es hacerlo cuando no tienes ganas.", "El día se gana a las 5:40.", "Nadie te va a regalar el cuerpo que quieres.", "Cumpliste. Ahora sostenlo todo el día.", "La motivación se va. La disciplina se queda.", "Cada repetición es un voto por quien quieres ser.", "Hoy no negocias contigo.", "Ya entrenaste. Que la comida no lo tire.", "Sudor primero. Excusas nunca."], "10": ["Nadie va a construir tu empresa por ti.", "Trabaja como si tus hijas te estuvieran viendo.", "Enfoque. El dinero sigue a la disciplina.", "Hambre de crecer, no de pan dulce.", "Factura, entrena, cumple. Repite.", "El que manda en su plato manda en su negocio.", "Hoy se cierra. Mañana se cobra.", "Cero distracciones. Tu familia cuenta contigo.", "Grande en el trabajo, fuerte en el gym.", "La disciplina que te hace bajar es la que te hace crecer."], "13": ["El antojo dura 10 minutos. El orgullo, todo el día.", "Tus triglicéridos no bajan solos.", "Come como quien quiere ver crecer a sus hijas.", "Gracias a Dios por el plato. Respétalo.", "Ese refresco no vale tu salud.", "No rompas la dieta. Rompe el antojo.", "Una mordida no vale una semana.", "Comer bien también es cuidar a tu familia.", "Plato limpio, conciencia limpia.", "Por ellas. Por ti. Por los años que vienen."], "16": ["El pan de la tarde no es hambre. Es costumbre.", "Nomás tantito es como se pierde todo.", "Corta el impulso en seco.", "Un día roto no se compensa.", "Toma agua. Espera 10 minutos. Decide después.", "El antojo grita. Tú mandas.", "La botana no está en el plan.", "Aguanta la tarde. Ahí se gana la semana.", "No te traiciones por una galleta.", "Si no estaba en el plan, no entra."], "19": ["Confía en Dios. Disfruta a tu familia. Descansa.", "Suelta el celular. Abraza a tus hijas.", "La vida es divertida. Vívela completa.", "Hoy cumpliste. Mañana a las 4:30 se vuelve a ganar.", "Gracias a Dios por un día más.", "Ríete, cena ligero, duerme temprano.", "Lo que haces hoy, ellas lo verán mañana.", "Disfruta la noche. Te la ganaste.", "Mañana se vuelve a ganar. Hoy descansa.", "Agradece, disfruta y apaga la pantalla."]};
function frase() {
  const n = mx(), h = n.getUTCHours();
  const key = String([7, 10, 13, 16, 19].reduce((a, b) => Math.abs(b - h) < Math.abs(a - h) ? b : a));
  const doy = Math.floor((Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - Date.UTC(n.getUTCFullYear(), 0, 0)) / 864e5);
  const arr = FRASES[key]; const i = (doy * 3 + Number(key)) % arr.length;
  return { text: arr[i], image: `${SITE}/img/f/${key}-${i}.png` };
}

async function sendAll(title: string, body: string, kind: string, image?: string) {
  const { pub, priv } = await vapid();
  webpush.setVapidDetails("mailto:plan72@alexdelangel.mx", pub, priv);
  const { data: subs } = await sb.from("push_subs").select("endpoint,user_id,sub");
  const users = new Set<string>();
  let sent = 0;
  for (const s of subs || []) {
    users.add(s.user_id);
    try { await webpush.sendNotification(s.sub, JSON.stringify({ title, body, kind, image, url: "/" }), { TTL: 3600 * 6, urgency: "high" }); sent++; }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint); }
  }
  if (!users.size) { const { data } = await sb.auth.admin.listUsers(); data?.users?.forEach((u) => users.add(u.id)); }
  for (const u of users) await sb.from("feed").insert({ user_id: u, kind, image, body: kind === "frase" ? body : title + "\n" + body });
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const b = await req.json().catch(() => ({}));
  if (b.kind === "vapid" || b.kind === "config") return json({ key: (await vapid()).pub, anon: Deno.env.get("SUPABASE_ANON_KEY") });
  if (b.kind === "selftest") {
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await sb.auth.getUser(jwt);
    if (!user) return json({ error: "Inicia sesión" }, 401);
    const { pub, priv } = await vapid(); webpush.setVapidDetails("mailto:plan72@alexdelangel.mx", pub, priv);
    const { data: subs } = await sb.from("push_subs").select("endpoint,sub").eq("user_id", user.id);
    const f = frase(); let sent = 0; const errs: string[] = [];
    for (const s of subs || []) {
      try { await webpush.sendNotification(s.sub, JSON.stringify({ title: "Plan 72", body: f.text, kind: "frase", image: f.image, url: "/" }), { TTL: 600, urgency: "high" }); sent++; }
      catch (e: any) { errs.push(String(e?.statusCode || e?.message || e)); if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("push_subs").delete().eq("endpoint", s.endpoint); }
    }
    return json({ sent, subs: (subs || []).length, errs });
  }
  if (req.headers.get("x-cron-key") !== (await secret("cron_key"))) return json({ error: "no" }, 401);
  if (b.kind === "plan") { const t = planText(); return json({ sent: await sendAll(t.title, t.body, "plan", `${SITE}/img/d/${mx().getUTCDay()}.png`) }); }
  if (b.kind === "frase") { const f = frase(); return json({ sent: await sendAll("Plan 72", f.text, "frase", f.image) }); }
  if (b.kind === "checkin") { const w = week(mx()); return json({ sent: await sendAll(`Check-in semana ${w}`, "Antes de entrenar: pésate en ayunas, mide tu cintura y tómate la foto con la misma luz. Regístralo en Progreso." + (w === 12 ? " Esta semana repite perfil de lípidos y ácido úrico." : "") + (w === 8 ? " Semana de descarga: mitad de series." : ""), "checkin", `${SITE}/img/d/checkin.png`) }); }
  if (b.kind === "test") { const f = frase(); return json({ sent: await sendAll("Plan 72", f.text, "frase", f.image) }); }
  return json({ error: "kind" }, 400);
});
