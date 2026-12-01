(() => {
  const widget = document.getElementById("welcome-widget");
  if (!widget) return;
  const output = document.getElementById("welcome-content");
  const back = document.getElementById("back-link");
  const secure = widget.dataset.secure === "true";
  const level = widget.dataset.level;
  const next = widget.dataset.next || "/";

  if (secure) {
    const fragment = location.hash.slice(1);
    if (fragment) output.textContent = fragment;
    if (/^https?:\/\//i.test(next)) back.href = next;
    window.addEventListener("message", (event) => {
      if (event.origin !== window.location.origin || typeof event.data !== "string") return;
      output.textContent = event.data;
    });
    return;
  }

  if (level === "low") {
    output.innerHTML = decodeURIComponent(location.hash.slice(1));
  } else if (level === "medium") {
    if (!next.includes("<")) back.href = next;
  } else {
    window.addEventListener("message", (event) => {
      output.innerHTML = event.data;
    });
  }
})();
