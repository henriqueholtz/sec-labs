(() => {
  const script = document.currentScript;
  const moduleName = script.dataset.module;
  const level = script.dataset.level;

  function showToast(message) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("visible");
    window.setTimeout(() => toast.classList.remove("visible"), 6000);
  }

  if (moduleName && ["reflected", "dom", "attribute"].includes(moduleName)) {
    for (const method of ["alert", "prompt", "print"]) {
      const original = window[method];
      if (typeof original !== "function") continue;
      window[method] = function (...args) {
        fetch("/api/solve", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ module: moduleName, level })
        })
          .then((response) => response.json())
          .then((result) => showToast(`Practice proof: ${result.flag}`))
          .catch(() => showToast("The practice proof could not be recorded."));
        return original.apply(window, args);
      };
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const settingsForm = document.querySelector(".settings");
    if (settingsForm) {
      settingsForm.querySelectorAll("#level-select, #secure-toggle").forEach((control) => {
        control.addEventListener("change", () => settingsForm.submit());
      });
    }

    document.querySelectorAll(".hint-button").forEach((button) => {
      button.addEventListener("click", () => {
        const next = button.closest(".hints").querySelector(".hint.hidden");
        if (!next) {
          button.disabled = true;
          button.textContent = "All hints revealed";
          return;
        }
        next.classList.remove("hidden");
        if (!button.closest(".hints").querySelector(".hint.hidden")) {
          button.textContent = "All hints revealed";
          button.disabled = true;
        }
      });
    });

    const reportForm = document.getElementById("report-form");
    if (reportForm) {
      reportForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = document.getElementById("report-status");
        try {
          const response = await fetch("/api/report", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ url: new FormData(reportForm).get("url") })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Could not report URL.");
          status.textContent = "Queued for the next admin visit.";
          reportForm.reset();
        } catch (error) {
          status.textContent = error.message;
        }
      });
    }

    const resetForm = document.getElementById("reset-form");
    if (resetForm) {
      resetForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const status = document.getElementById("reset-status");
        if (!window.confirm("Clear comments, tickets, bot queue, and collector records?")) return;
        try {
          const response = await fetch("/api/reset", { method: "POST" });
          if (!response.ok) throw new Error("Reset failed. Check the app logs.");
          status.textContent = "Lab data reset.";
          window.setTimeout(() => window.location.reload(), 500);
        } catch (error) {
          status.textContent = error.message;
        }
      });
    }
  });
})();
