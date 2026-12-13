// Plan 72 · IA: cálculo de comidas (texto/foto) y coach. Requiere sesión iniciada.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const CTX = `Eres el coach de nutrición y entrenamiento de Alex, dentro de su app Plan 72. Alex: hombre de 37 años, 1.70 m, 80 kg, meta 72 kg en 12–14 semanas, vive en Puebla, México. Entrena 5 días a las 5:40 am (fuerza inferior, superior, acondicionamiento HYROX, cuerpo completo, zona 2). Metas diarias: 2,000 kcal, 160 g proteína, 195 g carbohidratos, 65 g grasa, 30–35 g fibra, 3 L de agua. Estudios (sep 2026): triglicéridos 216, HDL 35, LDL 130, LDL pequeña y densa muy alta, ácido úrico 7.7; glucosa, hígado y riñón normales. Reglas: cero bebidas azucaradas, sin pan dulce, alcohol casi cero (nada de cerveza), máximo 1 huevo entero al día, pescado graso 2 veces por semana, carbohidratos con fibra (frijoles, lentejas, quinoa, camote, plátano macho al horno, tortilla de maíz) en lugar de arroz blanco. Responde en español de México, directo y práctico, en pocas líneas, con cantidades en gramos y kcal/proteína cuando aplique. Si recomiendas marcas, que sean fáciles de conseguir en México (Walmart, Costco, Soriana, Chedraui, Amazon México) y aclara si no estás seguro. No eres médico: si algo toca medicamentos o síntomas, sugiere verlo con su doctor. Sin sermones.`;

async function claude(body: unknown) {
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY") || "", "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message || "Error de IA"); return j.content?.map((c: any) => c.text || "").join("") || "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return json({ error: "Inicia sesión" }, 401);
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "Falta la clave de Anthropic en Supabase (ANTHROPIC_API_KEY)." }, 500);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.mode === "estimate") {
      const content: any[] = [];
      if (b.image && typeof b.image === "string" && b.image.length < 7_000_000) content.push({ type: "image", source: { type: "base64", media_type: b.mediaType || "image/jpeg", data: b.image } });
      content.push({ type: "text", text: `Estima calorías y macros de lo que comió Alex, con porciones típicas mexicanas si no las dice. Descripción: "${String(b.text || "").slice(0, 500)}". Responde SOLO JSON válido, sin texto extra: {"items":[{"n":"nombre corto con porción","k":kcal,"p":proteina_g,"c":carbs_g,"g":grasa_g}],"nota":"una frase útil, sin sermón"}` });
      const t = await claude({ model: "claude-haiku-5-5", max_tokens: 600, messages: [{ role: "user", content }] });
      const m = t.match(/\{[\s\S]*\}/); return json(m ? JSON.parse(m[0]) : { items: [] });
    }
    if (b.mode === "chat") {
      const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-20).map((m: any) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 4000) }));
      if (!msgs.length || msgs[0].role !== "user") return json({ error: "Mensaje vacío" }, 400);
      const t = await claude({ model: "claude-haiku-5-5", max_tokens: 900, system: CTX, messages: msgs });
      return json({ text: t });
    }
    return json({ error: "mode" }, 400);
  } catch (e) { return json({ error: String((e as Error).message || e) }, 500); }
});
