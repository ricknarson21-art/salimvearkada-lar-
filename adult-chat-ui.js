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
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
      body: JSON.stringify({ action, content, adultConfirmed: true }),
      signal: active.controller.signal
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Sohbet kullanılamıyor.");
    return data;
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
      list.replaceChildren(...data.messages.map(message => {
        const row = document.createElement("div");
        row.className = "message";
        const name = document.createElement("strong");
        name.textContent = message.author;
        const time = document.createElement("time");
        time.textContent = timeLabel(message.created_at);
        row.append(name, time, document.createTextNode(" " + message.content));
        return row;
      }));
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
