(() => {
  "use strict";

  const card = document.querySelector("[data-photography-preview]");
  if (!card) return;

  const config = window.AUGUSTA_MEDIA_CONFIG || {};
  const storageBucket = "augusta-media";
  const signedPathPrefix = "/storage/v1/object/sign/augusta-media/";

  function approvedSignedUrl(value) {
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

  function restoreFallback() {
    card.classList.remove("has-photography-preview");
    card.querySelector(".service-card-preview")?.remove();
  }

  async function loadPreview() {
    if (!window.supabase || !config.supabaseUrl || !config.supabaseAnonKey ||
        config.supabaseUrl.startsWith("ADD_") || config.supabaseAnonKey.startsWith("ADD_")) return;

    try {
      const client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
      const { data, error } = await client
        .from("gallery_items")
        .select("storage_path,media_type,category,is_published,created_at")
        .eq("is_published", true)
        .eq("category", "photography")
        .eq("media_type", "image")
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) return;

      const item = Array.isArray(data) && data.find(candidate =>
        candidate && candidate.is_published === true && candidate.category === "photography" &&
        candidate.media_type === "image" && typeof candidate.storage_path === "string" &&
        candidate.storage_path.length > 0
      );
      if (!item) return;

      const { data: signed, error: signedError } = await client.storage
        .from(storageBucket)
        .createSignedUrl(item.storage_path, 3600);
      const imageUrl = signedError ? "" : approvedSignedUrl(signed?.signedUrl || "");
      if (!imageUrl) return;

      const image = document.createElement("img");
      image.className = "service-card-preview";
      image.alt = "";
      image.setAttribute("aria-hidden", "true");
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", restoreFallback, { once: true });
      image.src = imageUrl;
      card.prepend(image);
      card.classList.add("has-photography-preview");
    } catch {
      // Leave the original service card untouched when the media service is unavailable.
    }
  }

  void loadPreview();
})();
