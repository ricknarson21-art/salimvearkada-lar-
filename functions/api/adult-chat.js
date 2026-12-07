import { authenticateVoiceUser } from "./_voice-auth.js";

const REST = "https://bariaxpogmteuxsvbhjo.supabase.co/rest/v1/";
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store" }
});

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
    const content = body.content.trim();
    if (!content || content.length > 500) return reply({ error: "Mesaj en fazla 500 karakter olabilir." }, 400);
    if (content.toLowerCase() === "/gif") {
      return reply({ notice: "+18 video kaynağı henüz etkin değil." });
    }
    if (content.startsWith("/")) return reply({ notice: "Kullanılabilir komut: /gif" });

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
