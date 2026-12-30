// n8n Code node "Pick new jobs": keeps fresh, relevant freelance posts not seen before.
const MAX_AGE_HOURS = 24;   // older posts are crowded already
const MAX_BIDS = 60;        // Freelancer.com: skip crowded projects
const MIN_FIXED_USD = 100;  // top of the budget range
const MIN_HOURLY_USD = 10;
const BLOCKED = /\b(india|indian|indore|pakistan)\b/i;
// Your kind of work. Checked against the title, so unrelated projects don't slip in.
const MY_WORK = /n8n|chat ?bot|\bAI\b|voice ?agent|python|full[- ]?stack|automat|workflow|next\.?js|react|typescript|node\.?js|scrap|web ?app|web ?(site)? ?(develop|build|fix|update|bug|scrap)|landing page|\bAPI\b|integration|zapier|make\.com|openai|claude|\bLLM\b|\bRAG\b|whatsapp|telegram|\bCRM\b/i;
const NOT_MY_WORK = /commercials?\b|cinematic|\bfilm|manhwa|manga|comic|webtoon|anime|artwork|\bart\b|illustrat|drawing|video|3d\b|animation|design|logo|doctor|annotat|voice ?over|sales|marketing|\bSEO\b|\bads?\b|wordpress|shopify|promot|social media|followers|traffic|backlink|lead gen|outreach|affiliate|youtube|tiktok|instagram|data entry|translat/i;
// Job boards: junior and mid developer or AI roles that are open to any country.
const JOB_ROLE = /\b(AI|LLM|automation|n8n|chat ?bot|full[- ]?stack|next\.?js|react|node(\.js)?|typescript|python|software (engineer|developer)|web developer|front[- ]?end|back[- ]?end)\b/i;
const TOO_SENIOR = /\b(senior|sr|staff|lead|principal|head|director|manager|architect|vp|chief)\b/i;
const OPEN_TO_ME = /worldwide|anywhere in the world|^\s*anywhere\s*$|global|\basia\b|pakistan/i;
const JOB_MAX_AGE_HOURS = 72; // boards publish late
// "Science expert to train AI" posts: a subject plus a word like expert.
const SUBJECT = /\b(bio\w*|chemi\w*|physic\w*|medic\w*|clinical|doctor|nurs\w*|law(yer)?|legal|math\w*|finance|accounting|economics)\b/i;
const EXPERT_ROLE = /\b(expert|specialist|scientist|tutor|phd|ai (research|training|trainer))\b/i;
// Freelancer's own category (first part of the project address): no media work.
const MEDIA_CATEGORY = /(^|-)(video|art|animation|photo|audio|voice)(-|$)/i;
const OTHER_LANGUAGE = /poland|polish|portugu|spanish|french|german/i;

const store = $getWorkflowStaticData("global");
store.seen = store.seen || {};
const now = Date.now();
const fresh = (ms) => now - ms <= MAX_AGE_HOURS * 3600e3;
const found = [];

for (const item of $input.all()) {
  const data = item.json;

  for (const p of data.result?.projects ?? []) {
    const rate = p.currency?.exchange_rate ?? 1;
    const min = Math.round((p.budget?.minimum ?? 0) * rate);
    const max = Math.round((p.budget?.maximum ?? 0) * rate);
    const bids = p.bid_stats?.bid_count ?? 0;
    const text = `${p.title} ${p.description ?? p.preview_description ?? ""}`;
    if (!fresh(p.submitdate * 1000) || bids > MAX_BIDS) continue;
    if (["INR", "PKR"].includes(p.currency?.code) || BLOCKED.test(text)) continue;
    if (p.language !== "en" || p.local) continue;
    if (!MY_WORK.test(p.title) || NOT_MY_WORK.test(p.title) || OTHER_LANGUAGE.test(p.title)) continue;
    if (MEDIA_CATEGORY.test((p.seo_url ?? "").split("/")[0])) continue;
    if (max < (p.type === "hourly" ? MIN_HOURLY_USD : MIN_FIXED_USD)) continue;
    found.push({
      id: `fl-${p.id}`,
      title: p.title,
      budget: `$${min}-${max}${p.type === "hourly" ? "/hr" : ""}`,
      bids,
      url: `https://www.freelancer.com/projects/${p.seo_url}`,
      source: "Freelancer.com",
    });
  }

  for (const j of data.jobs ?? []) {
    if (!(now - j.date <= JOB_MAX_AGE_HOURS * 3600e3)) continue;
    if (data.board === "Hacker News") {
      if (!MY_WORK.test(j.text) || BLOCKED.test(j.text)) continue;
    } else if ((SUBJECT.test(j.title) && EXPERT_ROLE.test(j.title)) || /\bexpert\b.*\bai (research|training)\b/i.test(j.title) || !JOB_ROLE.test(j.title) || TOO_SENIOR.test(j.title) || NOT_MY_WORK.test(j.title)
      || OTHER_LANGUAGE.test(j.title) || BLOCKED.test(j.title) || !OPEN_TO_ME.test(j.location || "")) continue;
    found.push({
      id: j.id,
      title: j.company ? `${j.title} - ${j.company}` : j.title,
      budget: data.board === "Hacker News" ? "freelance request" : "remote job",
      url: j.url,
      source: data.board,
    });
  }

  for (const t of data.topic_list?.topics ?? []) {
    if (t.pinned || !fresh(Date.parse(t.created_at))) continue;
    if (!/hiring|looking for|need(ed)?\b/i.test(t.title)) continue;
    if (/for hire/i.test(t.title) || BLOCKED.test(t.title) || OTHER_LANGUAGE.test(t.title)) continue;
    found.push({
      id: `n8n-${t.id}`,
      title: t.title,
      budget: "see post",
      bids: t.reply_count,
      url: `https://community.n8n.io/t/${t.id}`,
      source: "n8n forum",
    });
  }
}

// Remember what was already sent (only saved when the workflow runs on its schedule).
const out = [];
for (const job of found) {
  if (store.seen[job.id]) continue;
  store.seen[job.id] = now;
  out.push({ json: { ...job, message: `${job.title}\n${job.budget}${job.bids === undefined ? "" : ` | bids: ${job.bids}`} | ${job.source}\n${job.url}` } });
}
for (const [id, at] of Object.entries(store.seen)) if (now - at > 7 * 864e5) delete store.seen[id];

return out;
