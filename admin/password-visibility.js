(() => {
  const toggles = Array.from(document.querySelectorAll("[data-password-toggle]"));

  document.querySelectorAll('input[type="password"]').forEach(input => {
    if (!input.id || toggles.some(toggle => toggle.getAttribute("aria-controls") === input.id)) return;

    const wrapper = document.createElement("div");
    wrapper.className = "password-field";
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);

    const button = document.createElement("button");
    button.className = "password-toggle";
    button.type = "button";
    button.setAttribute("data-password-toggle", "");
    button.setAttribute("aria-controls", input.id);
    button.setAttribute("aria-label", "Show password");
    button.setAttribute("aria-pressed", "false");
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg><span data-toggle-label>Show</span>';
    wrapper.appendChild(button);
    toggles.push(button);
  });

  toggles.forEach(toggle => {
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
