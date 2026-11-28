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

  const name = String(data.name || "").trim().split(/\s+/)[0].slice(0, 40);
  const company = String(data.company || "").trim().slice(0, 80);
  const firstMessage =
    `Hi${name ? " " + name : ""}, this is the AI receptionist from GetSnipers. You just asked for a demo` +
    `${company ? " for " + company : ""}, so here I am. Pretend you're a homeowner calling about a roof problem, and I'll handle it exactly like I would for your customers. Go ahead.`;

  const res = await fetch("https://api.vapi.ai/call", {
    method: "POST",
    headers: { Authorization: `Bearer ${VAPI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      assistantId: VAPI_ASSISTANT_ID,
      phoneNumberId: VAPI_PHONE_NUMBER_ID,
      customer: { number, ...(name ? { name } : {}) },
      assistantOverrides: { firstMessage },
    }),
  });
  const text = await res.text();
  console.log("call-me: Vapi", res.status, text.slice(0, 300));
  return new Response("ok", { status: 200 });
};
