const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("assets/js/photography-card-preview.js", "utf8");
const PROJECT = "https://hkyjzoqsafgniefuykxu.supabase.co";

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.className = "";
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      remove: name => this.classes.delete(name),
      contains: name => this.classes.has(name)
    };
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  prepend(node) { node.parent = this; this.children.unshift(node); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
  querySelector(selector) { return selector === ".service-card-preview" ? this.children.find(child => child.className === selector.slice(1)) || null : null; }
}

async function runCase({ items = [], queryError = null, signedUrl, missingConfig = false, noCard = false } = {}) {
  const card = new Element("a");
  const fallbackContent = new Element("h3");
  card.children.push(fallbackContent);
  const query = { filters: [] };
  const storageCalls = [];
  const db = {
    from(table) {
      assert.equal(table, "gallery_items");
      return {
        select(columns) { query.columns = columns; return this; },
        eq(column, value) { query.filters.push([column, value]); return this; },
        order(column, options) { query.order = [column, options]; return this; },
        limit(count) { query.limit = count; return Promise.resolve({ data: items, error: queryError }); }
      };
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, "augusta-media");
        return { async createSignedUrl(path, seconds) {
          storageCalls.push({ path, seconds });
          return { data: { signedUrl: signedUrl || `${PROJECT}/storage/v1/object/sign/augusta-media/${path}?token=test` }, error: null };
        } };
      }
    }
  };
  const context = {
    document: {
      querySelector: selector => selector === "[data-photography-preview]" && !noCard ? card : null,
      createElement: tag => new Element(tag)
    },
    window: {
      AUGUSTA_MEDIA_CONFIG: missingConfig ? {} : { supabaseUrl: PROJECT, supabaseAnonKey: "public-test-key" },
      supabase: { createClient: () => db }
    },
    URL
  };
  vm.runInNewContext(source, context, { filename: "photography-card-preview.js" });
  for (let i = 0; i < 12; i++) await new Promise(resolve => setTimeout(resolve, 0));
  return { card, query, storageCalls };
}

async function main() {
  const published = { storage_path: "published/a.jpg", media_type: "image", category: "photography", is_published: true };
  const valid = await runCase({ items: [
    { ...published, storage_path: "draft.jpg", is_published: false },
    { ...published, storage_path: "video.mp4", media_type: "video" },
    { ...published, storage_path: "wrong-category.jpg", category: "videography" },
    published
  ] });
  assert.deepEqual(valid.query.filters, [["is_published", true], ["category", "photography"], ["media_type", "image"]]);
  assert.equal(valid.query.order[0], "created_at");
  assert.equal(valid.query.limit, 1);
  assert.equal(valid.storageCalls.length, 1);
  assert.deepEqual(valid.storageCalls[0], { path: "published/a.jpg", seconds: 3600 });
  assert.equal(valid.card.classList.contains("has-photography-preview"), true);
  const image = valid.card.querySelector(".service-card-preview");
  assert.equal(image.src, `${PROJECT}/storage/v1/object/sign/augusta-media/published/a.jpg?token=test`);
  assert.equal(image.alt, "");
  assert.equal(image.attributes["aria-hidden"], "true");

  image.listeners.error();
  assert.equal(valid.card.classList.contains("has-photography-preview"), false, "failed image restores the static card");
  assert.equal(valid.card.querySelector(".service-card-preview"), null);

  const unsafe = await runCase({ items: [published], signedUrl: "https://attacker.example/image.jpg" });
  assert.equal(unsafe.card.classList.contains("has-photography-preview"), false, "foreign image URL is rejected");
  assert.equal(unsafe.card.children.length, 1, "original card stays intact");

  const empty = await runCase({ items: [] });
  assert.equal(empty.card.children.length, 1, "empty portfolio leaves static card intact");
  const failed = await runCase({ queryError: new Error("offline") });
  assert.equal(failed.card.children.length, 1, "backend errors leave static card intact");
  const unconfigured = await runCase({ missingConfig: true });
  assert.equal(unconfigured.card.children.length, 1, "missing config leaves static card intact");
  const absent = await runCase({ noCard: true, items: [published] });
  assert.equal(absent.storageCalls.length, 0, "script does nothing when target card is absent");

  console.log("Photography card preview tests passed (published-only, signed URL security, static fallback, image error, config and absent-card cases).");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
