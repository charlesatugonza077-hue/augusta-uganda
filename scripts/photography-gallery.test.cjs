const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("assets/js/photography-gallery.js", "utf8");
const PROJECT = "https://hkyjzoqsafgniefuykxu.supabase.co";

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.textContent = "";
    this.className = "";
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
}

async function runCase({ items = [], queryError = null, signedUrlFor, missingConfig = false }) {
  const root = new Element("div");
  const status = new Element("p");
  root.setAttribute("aria-busy", "true");
  const elements = { "photography-gallery": root, "photography-gallery-status": status };
  const query = { filters: [] };
  const storageCalls = [];
  const db = {
    from(table) {
      assert.equal(table, "gallery_items");
      return {
        select(columns) {
          query.columns = columns;
          return this;
        },
        eq(column, value) {
          query.filters.push([column, value]);
          return this;
        },
        order(column, options) {
          query.order = [column, options];
          return Promise.resolve({ data: items, error: queryError });
        }
      };
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "augusta-media");
        return {
          async createSignedUrl(path, seconds) {
            storageCalls.push({ path, seconds });
            if (signedUrlFor) return { data: { signedUrl: signedUrlFor(path) }, error: null };
            return { data: { signedUrl: `${PROJECT}/storage/v1/object/sign/augusta-media/${path}?token=test` }, error: null };
          }
        };
      }
    }
  };
  const context = {
    document: { getElementById: id => elements[id] || null, createElement: tag => new Element(tag) },
    window: {
      AUGUSTA_MEDIA_CONFIG: missingConfig ? {} : { supabaseUrl: PROJECT, supabaseAnonKey: "public-test-key" },
      supabase: { createClient: () => db }
    },
    URL,
    console: { error() {} }
  };
  vm.runInNewContext(source, context, { filename: "photography-gallery.js" });
  for (let i = 0; i < 10 && root.attributes["aria-busy"] === "true"; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  return { root, status, query, storageCalls };
}

async function main() {
  const maliciousTitle = '<img src=x onerror="alert(1)">';
  const valid = { file_name: "sample.jpg", storage_path: "admin/sample.jpg", media_type: "image", category: "photography", title: maliciousTitle, description: "A published sample", is_published: true };
  const { root, status, query, storageCalls } = await runCase({
    items: [valid,
      { ...valid, storage_path: "draft.jpg", is_published: false },
      { ...valid, storage_path: "video.mp4", media_type: "video" },
      { ...valid, storage_path: "other.jpg", category: "videography" }]
  });
  assert.deepEqual(query.filters, [["is_published", true], ["category", "photography"], ["media_type", "image"]]);
  assert.equal(query.order[0], "created_at");
  assert.equal(root.children.length, 1, "only published photography images render");
  assert.equal(root.children[0].tagName, "article");
  assert.equal(root.children[0].children[0].children[0].src, `${PROJECT}/storage/v1/object/sign/augusta-media/admin/sample.jpg?token=test`);
  assert.equal(root.children[0].children[1].children[0].textContent, maliciousTitle, "untrusted title remains text, not markup");
  assert.equal(storageCalls.length, 1);
  assert.equal(storageCalls[0].seconds, 3600);
  assert.equal(root.attributes["aria-busy"], "false");
  assert.match(status.textContent, /1 approved photography project/);

  const unsafeUrl = await runCase({ items: [valid], signedUrlFor: () => "https://attacker.example/image.jpg" });
  assert.equal(unsafeUrl.root.children[0].children[0].children[0].textContent, "Preview unavailable", "foreign signed URL is rejected");

  const empty = await runCase({ items: [] });
  assert.match(empty.root.children[0].children[0].textContent, /coming soon/);
  assert.equal(empty.root.attributes["aria-busy"], "false");

  const failed = await runCase({ queryError: new Error("offline") });
  assert.match(failed.root.children[0].children[0].textContent, /could not load/);
  assert.equal(typeof failed.root.children[0].children[2].listeners.click, "function", "error state offers retry");
  assert.equal(failed.root.attributes["aria-busy"], "false");

  const unconfigured = await runCase({ missingConfig: true });
  assert.match(unconfigured.root.children[0].children[0].textContent, /temporarily unavailable/);
  assert.equal(unconfigured.storageCalls.length, 0);

  console.log("Photography gallery behavior tests passed (published filter, image-only, safe text/URL, empty, error, retry, config).");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
