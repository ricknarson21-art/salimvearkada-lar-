import { authenticateVoiceUser } from "./_voice-auth.js";

const REST = "https://bariaxpogmteuxsvbhjo.supabase.co/rest/v1/";
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store" }
});

const VIDEO_MARKER = "[[adultembed:";
const VIDEO_PATH = /^\/player\/embed\/([1-9]\d{0,14})\/?$/;

async function findVideo(origin) {
  const response = await fetch(
    "https://adultembed.com/api/v1/videos/random?count=1&content_type=scene&max_duration=180",
    {
      headers: { Accept: "application/json", "X-Site-URL": origin },
      redirect: "error",
      signal: AbortSignal.timeout(7000)
    }
  );
  if (!response.ok) throw new Error("AdultEmbed HTTP " + response.status);
  const data = await response.json();
  const video = (Array.isArray(data) ? data : data.results ?? data.videos)?.[0];
  if (!video?.embed?.url) return null;
  const url = new URL(video.embed.url);
  if (url.origin !== "https://adultembed.com" || url.username || url.password) return null;
  return VIDEO_PATH.exec(url.pathname)?.[1] ?? null;
}

export async function onRequestPost({ request, env }) {
  try {
    const user = await authenticateVoiceUser(request, env);
    if (user instanceof Response) return user;
    const body = await request.json().catch(() => null);
    if (body?.adultConfirmed !== true) {
      return reply({ error: "+18 kanalına girmek için uyarıyı onayla." }, 403);
    }
    const headers = { apikey: env.SUPABASE_SECRET_KEY.trim() };
    const table = REST + "adult_chat_messages";
    if (body.action === "read") {
      const response = await fetch(table + "?select=id,author,content,created_at&order=id.desc&limit=60", { headers });
      if (!response.ok) return reply({ error: "Sohbet yüklenemedi." }, 502);
      return reply({ messages: (await response.json()).reverse() });
    }

    if (body.action !== "send" || typeof body.content !== "string") {
      return reply({ error: "Geçersiz sohbet isteği." }, 400);
    }
    let content = body.content.trim();
    if (!content || content.length > 500) return reply({ error: "Mesaj en fazla 500 karakter olabilir." }, 400);
    if (content.startsWith(VIDEO_MARKER)) {
      return reply({ error: "Video paylaşmak için /gif kullan." }, 400);
    }
    if (content.toLowerCase() === "/gif") {
      let videoId;
      try {
        videoId = await findVideo(new URL(request.url).origin);
      } catch (error) {
        console.warn("Adult video source:", error.message);
        return reply({ error: "Video kaynağına şu anda ulaşılamıyor." }, 502);
      }
      if (!videoId) return reply({ notice: "Şu anda oynatılabilir kısa video bulunamadı." });
      content = VIDEO_MARKER + videoId + "]]";
    } else if (content.startsWith("/")) {
      return reply({ notice: "Kullanılabilir komut: /gif" });
    }

    const profiles = await fetch(REST + "profiles?select=username&limit=1&user_id=eq." + encodeURIComponent(user.id), { headers });
    if (!profiles.ok) return reply({ error: "Kullanıcı adı yüklenemedi." }, 502);
    const profile = (await profiles.json())[0];
    const author = String(profile?.username || "Üye").slice(0, 80);
    const created = await fetch(table, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: user.id, author, content })
    });
    if (!created.ok) return reply({ error: "Mesaj kaydedilemedi." }, 502);
    return reply({ sent: true });
  } catch (error) {
    console.error("Adult chat:", error.message);
    return reply({ error: "Sohbet şu anda kullanılamıyor." }, 502);
  }
}
