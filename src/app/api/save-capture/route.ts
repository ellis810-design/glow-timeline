// src/app/api/save-capture/route.ts
import { NextResponse } from "next/server";
import { sb } from "@/lib/supabase";

export async function POST(req: Request) {
  try {
    const { imageUrl, brightness, confidence } = await req.json();

    if (!imageUrl || typeof imageUrl !== "string") {
      return NextResponse.json({ ok: false, error: "imageUrl required" }, { status: 400 });
    }

    // who is the user?
    const { data: userRes, error: userErr } = await sb.auth.getUser();
    if (userErr || !userRes?.user) {
      return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
    }

    const payload: any = {
      user_id: userRes.user.id,
      image_url: imageUrl,
    };
    if (typeof brightness === "number") payload.brightness = brightness;
    if (confidence === "low" || confidence === "high") payload.confidence = confidence;

    const { data, error } = await sb.from("captures").insert(payload).select("*").single();
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, capture: data }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message ?? "unknown" }, { status: 500 });
  }
}





