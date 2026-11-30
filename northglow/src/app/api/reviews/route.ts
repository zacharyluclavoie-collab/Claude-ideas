import { NextResponse } from "next/server";
import { getReviews, reviewsEnabled, submitReview } from "@/lib/reviews";
import { clientIp, isEmail, rateLimited, str } from "@/lib/validate";

export async function GET() {
  return NextResponse.json(await getReviews());
}

export async function POST(req: Request) {
  if (!reviewsEnabled())
    return NextResponse.json({ error: "Reviews aren’t connected yet. Please email us your feedback instead." }, { status: 503 });
  if (rateLimited(clientIp(req), 3)) return NextResponse.json({ error: "Too many submissions. Please try again later." }, { status: 429 });

  let data: Record<string, unknown>;
  try {
    data = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (str(data.website, 100)) return NextResponse.json({ ok: true }); // honeypot

  const name = str(data.name, 80);
  const email = data.email;
  const rating = Number(data.rating);
  const title = str(data.title, 120);
  const body = str(data.body, 3000);
  if (!name || !isEmail(email) || !Number.isInteger(rating) || rating < 1 || rating > 5 || body.length < 10)
    return NextResponse.json({ error: "Please add your name, a valid email, a star rating and at least a sentence." }, { status: 422 });

  try {
    await submitReview({ name, email, rating, title, body });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[reviews] submit failed:", err);
    return NextResponse.json({ error: "We couldn’t submit your review right now. Please try again later." }, { status: 502 });
  }
}
