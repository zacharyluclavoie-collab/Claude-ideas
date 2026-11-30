import { NextResponse } from "next/server";
import { clientIp, isEmail, rateLimited, str } from "@/lib/validate";
import { store } from "@/config/store";

export async function POST(req: Request) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.CONTACT_FROM_EMAIL;
  const to = process.env.CONTACT_TO_EMAIL || store.supportEmail;
  if (!key || !from)
    return NextResponse.json(
      { error: `Our contact form isn’t connected yet. Please email us directly at ${store.supportEmail}.`, fallbackEmail: store.supportEmail },
      { status: 503 },
    );
  if (rateLimited(clientIp(req))) return NextResponse.json({ error: "Too many messages. Please try again later." }, { status: 429 });

  let data: Record<string, unknown>;
  try {
    data = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (str(data.website, 100)) return NextResponse.json({ ok: true }); // honeypot

  const name = str(data.name, 100);
  const email = data.email;
  const topic = str(data.topic, 60) || "General";
  const order = str(data.order, 40);
  const message = str(data.message, 5000);
  if (!name || !isEmail(email) || message.length < 5)
    return NextResponse.json({ error: "Please include your name, a valid email and a message." }, { status: 422 });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: email,
      subject: `[NorthGlow] ${topic} from ${name}`,
      text: `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\nOrder: ${order || "n/a"}\n\n${message}`,
    }),
  });
  if (!res.ok) {
    console.error("[contact] Resend failed:", res.status, await res.text().catch(() => ""));
    return NextResponse.json({ error: `We couldn’t send your message. Please email ${store.supportEmail}.` }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
