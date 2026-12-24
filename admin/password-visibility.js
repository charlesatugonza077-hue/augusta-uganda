(() => {
  document.querySelectorAll("[data-password-toggle]").forEach(toggle => {
    const inputId = toggle.getAttribute("aria-controls");
    const input = inputId ? document.getElementById(inputId) : null;
    if (!input || !(input instanceof HTMLInputElement)) return;

    const fieldName = (toggle.getAttribute("aria-label") || "Show password")
      .replace(/^(show|hide)\s+/i, "");
    const label = toggle.querySelector("[data-toggle-label]");

    toggle.addEventListener("click", () => {
      const reveal = input.type === "password";
      input.type = reveal ? "text" : "password";
      toggle.setAttribute("aria-pressed", String(reveal));
      toggle.setAttribute("aria-label", `${reveal ? "Hide" : "Show"} ${fieldName}`);
      if (label) label.textContent = reveal ? "Hide" : "Show";
    });
  });
})();
