// Remote job boards. Each one is turned into the same shape for filter.js.
const UA = { "User-Agent": "gig-alerts/1.0" };
const read = async (url, as = "json") => {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r[as]();
};
const tag = (xml, name) => (xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? "")
  .replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").trim();
const job = (id, title, company, location, date, url) => ({ id, title, company, location, date: typeof date === "number" ? date : Date.parse(date), url });

const BOARDS = {
  RemoteOK: async () => (await read("https://remoteok.com/api")).filter((j) => j.position)
    .map((j) => job(`rok-${j.id}`, j.position, j.company, j.location, j.date, j.url)),
  "We Work Remotely": async () => (await read("https://weworkremotely.com/categories/remote-programming-jobs.rss", "text"))
    .split("<item>").slice(1).map((x) => {
      const [company, ...rest] = tag(x, "title").split(": ");
      return job(`wwr-${tag(x, "link")}`, rest.join(": "), company, tag(x, "region"), tag(x, "pubDate"), tag(x, "link"));
    }),
  Remotive: async () => (await read("https://remotive.com/api/remote-jobs?category=software-dev")).jobs
    .map((j) => job(`rmv-${j.id}`, j.title, j.company_name, j.candidate_required_location, j.publication_date + "Z", j.url)),
  Jobicy: async () => (await read("https://jobicy.com/api/v2/remote-jobs?count=50&tag=ai")).jobs
    .map((j) => job(`jcy-${j.id}`, j.jobTitle, j.companyName, j.jobGeo, j.pubDate, j.url)),
  Himalayas: async () => (await read("https://himalayas.app/jobs/api?limit=20")).jobs
    .map((j) => job(`him-${j.guid}`, j.title, j.companyName,
      j.locationRestrictions?.length ? j.locationRestrictions.join(", ") : "Worldwide", j.pubDate * 1000, j.applicationLink)),
  "Hacker News": async () => (await read("https://hn.algolia.com/api/v1/search_by_date?tags=comment&query=%22SEEKING+FREELANCER%22&hitsPerPage=30")).hits
    .map((h) => ({ h, text: (h.comment_text ?? "").replace(/<[^>]+>/g, " ").replace(/&#x2F;/g, "/").replace(/&#x27;/g, "'").trim() }))
    .filter(({ text }) => /^SEEKING FREELANCER/i.test(text))
    .map(({ h, text }) => ({ ...job(`hn-${h.objectID}`, text.slice(0, 100), "", "", h.created_at, `https://news.ycombinator.com/item?id=${h.objectID}`), text })),
};

module.exports = async function readBoards(skip = []) {
  const out = [];
  for (const [board, load] of Object.entries(BOARDS)) {
    if (skip.includes(board)) continue;
    try {
      out.push({ json: { board, jobs: await load() } });
    } catch (e) {
      console.log("source failed:", e.message, board);
    }
  }
  return out;
};
