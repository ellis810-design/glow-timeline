import { sb } from "@/lib/supabase";

export async function uploadPngDataUrlToSelfies(dataUrl: string) {
  const { data: userRes, error: userErr } = await sb.auth.getUser();
  if (userErr || !userRes?.user) throw new Error("Not authenticated");

  const base64 = dataUrl.split(",")[1];
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const path = `${userRes.user.id}/${Date.now()}.png`;

  const { error } = await sb.storage.from("selfies").upload(path, bytes, {
    contentType: "image/png",
    upsert: false,
  });
  if (error) throw error;

  const { data: pub } = sb.storage.from("selfies").getPublicUrl(path);
  return pub.publicUrl; // use this with /api/save-capture
}

export async function saveCapture(imagePath: string) {
  const {
    data: { session },
  } = await sb.auth.getSession();

  if (!session) {
    throw new Error("User not authenticated");
  }

  const { data, error } = await sb
    .from('captures')
    .insert({
      user_id: session.user.id,
      image_url: imagePath,
    });

  if (error) {
    console.error("Insert error:", error.message);
  } else {
    console.log("Capture saved:", data);
  }
}
