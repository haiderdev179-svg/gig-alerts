// Fetches the sources, runs filter.js, and pushes new jobs to your phone through ntfy.
const fs = require("fs"), path = require("path");

const searches = ["n8n", "chatbot", "automation", "web scraping", "website", "api integration", "next.js"];
const urls = [
  ...searches.map((q) => `https://www.freelancer.com/api/projects/0.1/projects/active/?query=${encodeURIComponent(q)}&limit=30&sort_field=time_submitted&full_description=true`),
  "https://community.n8n.io/c/jobs/13.json?order=created",
];
const SEEN_FILE = path.join(__dirname, "seen.json");
const TOPIC = process.env.NTFY_TOPIC; // without it, jobs are only printed
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const items = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      items.push({ json: await r.json() });
    } catch (e) {
      console.log("source failed:", e.message, url);
    }
    await wait(1500);
  }
  if (!items.length) throw new Error("no source could be read");

  const store = { seen: fs.existsSync(SEEN_FILE) ? JSON.parse(fs.readFileSync(SEEN_FILE, "utf8")) : {} };
  const code = fs.readFileSync(path.join(__dirname, "filter.js"), "utf8");
  const jobs = new Function("$input", "$getWorkflowStaticData", code)({ all: () => items }, () => store);
  console.log(`${items.length}/${urls.length} sources read, ${jobs.length} new jobs`);

  let failed = 0;
  for (const { json: job } of jobs) {
    console.log("\n" + job.message);
    if (!TOPIC) continue;
    try {
      const r = await fetch("https://ntfy.sh/", {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ topic: TOPIC, title: job.title, message: `${job.budget} | bids: ${job.bids} | ${job.source}`, click: job.url }),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      console.log("alert not sent:", e.message);
      delete store.seen[job.id]; // try again next run
      failed++;
    }
  }
  if (TOPIC) fs.writeFileSync(SEEN_FILE, JSON.stringify(store.seen));
  if (failed) process.exitCode = 1;
})();
