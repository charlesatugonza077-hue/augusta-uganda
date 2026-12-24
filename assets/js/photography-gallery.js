(() => {
  "use strict";

  const root = document.getElementById("photography-gallery");
  const status = document.getElementById("photography-gallery-status");
  const config = window.AUGUSTA_MEDIA_CONFIG || {};
  if (!root || !status) return;

  const storageBucket = "augusta-media";
  const signedPathPrefix = "/storage/v1/object/sign/augusta-media/";

  function setStatus(message) {
    status.textContent = message;
  }

  function trustedSignedUrl(value) {
    try {
      const project = new URL(config.supabaseUrl);
      const signed = new URL(value);
      if (project.protocol !== "https:" || signed.protocol !== "https:" ||
          signed.origin !== project.origin || !signed.pathname.startsWith(signedPathPrefix)) {
        return "";
      }
      return signed.href;
    } catch {
      return "";
    }
  }

  function showState(title, message, retry = false) {
    const panel = document.createElement("div");
    panel.className = "photography-gallery-state";
    const heading = document.createElement("h3");
    heading.textContent = title;
    const copy = document.createElement("p");
    copy.textContent = message;
    panel.append(heading, copy);

    if (retry) {
      const button = document.createElement("button");
      button.className = "button photography-gallery-retry";
      button.type = "button";
      button.textContent = "Try again";
      button.addEventListener("click", () => void loadGallery());
      panel.append(button);
    }

    root.replaceChildren(panel);
  }

  function makeCard(item, imageUrl) {
    const card = document.createElement("article");
    card.className = "photography-gallery-card";

    const frame = document.createElement("div");
    frame.className = "photography-gallery-frame";
    if (imageUrl) {
      const image = document.createElement("img");
      const title = String(item.title || item.file_name || "Photography project").slice(0, 120);
      image.src = imageUrl;
      image.alt = `Photography project: ${title}`;
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => {
        image.remove();
        const unavailable = document.createElement("span");
        unavailable.className = "photography-gallery-unavailable";
        unavailable.textContent = "Preview unavailable";
        frame.append(unavailable);
      }, { once: true });
      frame.append(image);
    } else {
      const unavailable = document.createElement("span");
      unavailable.className = "photography-gallery-unavailable";
      unavailable.textContent = "Preview unavailable";
      frame.append(unavailable);
    }

    const copy = document.createElement("div");
    copy.className = "photography-gallery-copy";
    const title = document.createElement("h3");
    title.textContent = String(item.title || item.file_name || "Photography project").slice(0, 120);
    copy.append(title);

    const descriptionText = String(item.description || "").trim().slice(0, 500);
    if (descriptionText) {
      const description = document.createElement("p");
      description.textContent = descriptionText;
      copy.append(description);
    }

    card.append(frame, copy);
    return card;
  }

  async function loadGallery() {
    root.setAttribute("aria-busy", "true");
    root.replaceChildren();
    setStatus("Loading approved photography…");

    if (!window.supabase || !config.supabaseUrl || !config.supabaseAnonKey ||
        config.supabaseUrl.startsWith("ADD_") || config.supabaseAnonKey.startsWith("ADD_")) {
      showState("Portfolio temporarily unavailable", "Please check back soon or contact Augusta about photography.");
      setStatus("Photography portfolio is unavailable.");
      root.setAttribute("aria-busy", "false");
      return;
    }

    try {
      const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
      const { data, error } = await client
        .from("gallery_items")
        .select("file_name,storage_path,media_type,category,title,description,is_published,created_at")
        .eq("is_published", true)
        .eq("category", "photography")
        .eq("media_type", "image")
        .order("created_at", { ascending: false });

      if (error) throw error;

      // Keep the page fail-closed even if a backend or test double ignores query filters.
      const items = (Array.isArray(data) ? data : []).filter(item =>
        item && item.is_published === true && item.category === "photography" &&
        item.media_type === "image" && typeof item.storage_path === "string" &&
        item.storage_path.length > 0
      );

      if (!items.length) {
        showState("Photography work is coming soon", "Approved photography will appear here once it is published.");
        setStatus("No published photography to show yet.");
        root.setAttribute("aria-busy", "false");
        return;
      }

      const cards = await Promise.all(items.map(async item => {
        try {
          const { data: signed, error: signedError } = await client.storage
            .from(storageBucket)
            .createSignedUrl(item.storage_path, 3600);
          return makeCard(item, signedError ? "" : trustedSignedUrl(signed?.signedUrl || ""));
        } catch {
          return makeCard(item, "");
        }
      }));

      root.replaceChildren(...cards);
      setStatus(`${cards.length} approved photography project${cards.length === 1 ? "" : "s"}.`);
    } catch (error) {
      console.error("Augusta photography portfolio could not load:", error);
      showState("We could not load the photography portfolio", "Please try again in a moment. If the problem continues, contact Augusta directly.", true);
      setStatus("Photography portfolio temporarily unavailable.");
    } finally {
      root.setAttribute("aria-busy", "false");
    }
  }

  void loadGallery();
})();
