(() => {
  let scope = null;
  const panel = $("adult-chat");
  const input = $("adult-chat-input");
  const status = $("adult-chat-status");
  const list = $("adult-messages");

  async function request(active, action, content) {
    const { data: { session } } = await db.auth.getSession();
    if (!session?.access_token || active !== scope) return null;
    const response = await fetch("/api/adult-chat", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
      cache: "no-store",
      body: JSON.stringify({ action, content, adultConfirmed: true }),
      signal: active.controller.signal
    });
    const data = await response.json().catch(() => null);
    if (!data || typeof data !== "object") {
      const ray = response.headers.get("cf-ray");
      const code = ray ? `${response.status}, Cloudflare ${ray}` : String(response.status);
      if (response.headers.get("cf-mitigated") === "challenge") {
        throw new Error(`Cloudflare bu sohbet isteğini güvenlik kontrolüne aldı (HTTP ${code}).`);
      }
      throw new Error(`Sohbet sunucusu beklenen yanıtı vermedi (HTTP ${code}).`);
    }
    if (!response.ok) {
      if (typeof data.error === "string") throw new Error(data.error);
      const ray = response.headers.get("cf-ray");
      const upstream = Number.isInteger(data.error_code) ? `, hata ${data.error_code}` : "";
      throw new Error(`Sohbet isteği başarısız (HTTP ${response.status}${upstream}${ray ? `, Cloudflare ${ray}` : ""}).`);
    }
    return data;
  }

  function renderMessage(message) {
    const row = document.createElement("div");
    row.className = "message";
    row.dataset.messageId = String(message.id);
    const author = document.createElement("strong");
    author.textContent = message.author;
    const time = document.createElement("time");
    time.textContent = timeLabel(message.created_at);
    row.append(author, time, document.createTextNode(" "));
    const videoId = /^\[\[adultembed:([1-9]\d{0,14})\]\]$/.exec(message.content)?.[1];
    if (!videoId) {
      row.append(document.createTextNode(message.content));
      return row;
    }
    const play = document.createElement("button");
    play.type = "button";
    play.className = "muted-btn";
    play.textContent = "+18 videoyu aç";
    play.addEventListener("click", () => {
      const frame = document.createElement("iframe");
      frame.src = "https://adultembed.com/player/embed/" + videoId + "/";
      frame.title = "+18 video oynatıcısı";
      frame.allow = "encrypted-media; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation allow-popups");
      frame.style.cssText = "display:block;width:min(100%,480px);aspect-ratio:16/9;border:0;margin-top:8px";
      play.replaceWith(frame);
    }, { once: true });
    row.append(play);
    return row;
  }

  async function refresh(active) {
    if (active.loading || active !== scope) return;
    active.loading = true;
    try {
      const data = await request(active, "read");
      if (!data || active !== scope) return;
      const lastId = data.messages.at(-1)?.id ?? null;
      if (active.lastId === lastId) return;
      active.lastId = lastId;
      const visible = new Set(data.messages.map(message => String(message.id)));
      for (const row of Array.from(list.children)) {
        if (!visible.has(row.dataset.messageId)) row.remove();
      }
      const existing = new Set(Array.from(list.children, row => row.dataset.messageId));
      for (const message of data.messages) {
        if (!existing.has(String(message.id))) list.append(renderMessage(message));
      }
      list.scrollTop = list.scrollHeight;
    } catch (error) {
      if (active === scope) status.textContent = error.message;
    } finally {
      active.loading = false;
    }
  }

  function close() {
    if (!scope) return;
    clearInterval(scope.timer);
    scope.controller.abort();
    scope = null;
    panel.hidden = true;
    input.value = "";
    status.textContent = "";
    list.replaceChildren();
  }

  $("adult-chat-open").addEventListener("click", () => {
    if (!currentUser) return;
    if (scope) {
      input.focus();
      return;
    }
    if (!confirm("Bu kanal +18 kullanıcılar içindir. 18 yaşını doldurduysan devam et.")) return;
    const active = { controller: new AbortController(), loading: false };
    scope = active;
    active.timer = setInterval(() => void refresh(active), 5000);
    panel.hidden = false;
    input.focus();
    void refresh(active);
  });
  $("adult-chat-close").addEventListener("click", close);
  $("logout-btn").addEventListener("click", close);

  $("adult-chat-form").addEventListener("submit", async event => {
    event.preventDefault();
    const active = scope;
    const content = input.value.trim();
    if (!active || active.sending || !content) return;
    active.sending = true;
    try {
      const data = await request(active, "send", content);
      if (!data || active !== scope) return;
      if (input.value.trim() === content) input.value = "";
      status.textContent = data.notice || "";
      if (data.sent) void refresh(active);
    } catch (error) {
      if (active === scope) status.textContent = error.message;
    } finally {
      active.sending = false;
    }
  });
})();
