window.addEventListener("phx:copy_text", (event) => {
  const text = event.detail?.text;
  if (!text) return;

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
});
