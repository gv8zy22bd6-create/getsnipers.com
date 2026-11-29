import { getStore } from "@netlify/blobs";

// Runs automatically after every verified Netlify Forms submission.
// If a roofer ticked "Have our AI call me right now" and left a US number,
// it asks Vapi to place one outbound demo call to that number.
export default async (req) => {
  let payload;
  try { payload = (await req.json()).payload; } catch { return new Response("bad body", { status: 200 }); }
  const data = payload?.data || {};
  if (payload?.form_name !== "roofer-install" || data["call-me"] !== "yes") return new Response("skip", { status: 200 });

  const digits = String(data.phone || "").replace(/\D/g, "");
  const number = digits.length === 10 ? "+1" + digits : digits.length === 11 && digits[0] === "1" ? "+" + digits : null;
  if (!number) { console.log("call-me: no valid US number"); return new Response("no number", { status: 200 }); }

  const { VAPI_API_KEY, VAPI_ASSISTANT_ID, VAPI_PHONE_NUMBER_ID } = process.env;
  if (!VAPI_API_KEY || !VAPI_ASSISTANT_ID || !VAPI_PHONE_NUMBER_ID) { console.log("call-me: Vapi settings missing"); return new Response("not configured", { status: 200 }); }

  // Abuse guard: one demo call per number per 24h, and at most 15 demo calls per day in total.
  try {
    const store = getStore("demo-calls");
    const day = new Date().toISOString().slice(0, 10);
    const perNumber = await store.get(`n:${number}`, { type: "json" });
    if (perNumber && Date.now() - perNumber.at < 24 * 3600 * 1000) { console.log("call-me: number already called in last 24h"); return new Response("dup", { status: 200 }); }
    const count = (await store.get(`d:${day}`, { type: "json" })) || 0;
    if (count >= 15) { console.log("call-me: daily cap reached"); return new Response("cap", { status: 200 }); }
    await store.setJSON(`n:${number}`, { at: Date.now() });
    await store.setJSON(`d:${day}`, count + 1);
  } catch (e) { console.log("call-me: guard unavailable, not calling", e?.message); return new Response("guard error", { status: 200 }); }

  const name = String(data.name || "").trim().split(/\s+/)[0].slice(0, 40);
  const company = String(data.company || "").trim().slice(0, 80);
  const firstMessage =
    `Hi${name ? " " + name : ""}, this is the AI receptionist from GetSnipers. You just asked for a demo` +
    `${company ? " for " + company : ""}, so here I am. Pretend you're a homeowner calling about a roof problem, and I'll handle it exactly like I would for your customers. Go ahead.`;

  // Calling hours: 8 AM–9 PM Texas (Central) time. Outside them, schedule the call for 9 AM.
  const tz = "America/Chicago";
  const now = new Date();
  const hour = +new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now);
  let schedulePlan;
  if (hour < 8 || hour >= 21) {
    const offsetMin = (() => { // minutes that Chicago is behind UTC right now
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map(x => [x.type, x.value]));
      return Math.round((now - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute)) / 60000);
    })();
    const local = new Date(now.getTime() - offsetMin * 60000); // Chicago wall clock as UTC fields
    if (hour >= 21) local.setUTCDate(local.getUTCDate() + 1);
    local.setUTCHours(9, 0, 0, 0);
    schedulePlan = { earliestAt: new Date(local.getTime() + offsetMin * 60000).toISOString() };
  }

  const res = await fetch("https://api.vapi.ai/call", {
    method: "POST",
    headers: { Authorization: `Bearer ${VAPI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      assistantId: VAPI_ASSISTANT_ID,
      phoneNumberId: VAPI_PHONE_NUMBER_ID,
      customer: { number, ...(name ? { name } : {}) },
      assistantOverrides: { firstMessage },
      ...(schedulePlan ? { schedulePlan } : {}),
    }),
  });
  const text = await res.text();
  console.log("call-me: Vapi", res.status, text.slice(0, 300));
  return new Response("ok", { status: 200 });
};
