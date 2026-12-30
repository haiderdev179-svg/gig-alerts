# gig-alerts

Sends fresh freelance jobs (automation, AI, web) to your phone, so you can bid while there are still few bids.

- Sources: Freelancer.com public API and the n8n community Jobs category, checked every run
- Job boards (RemoteOK, We Work Remotely, Remotive, Jobicy, Himalayas, Hacker News), checked once an hour: developer and AI roles open worldwide
- Keeps posts from the last 24 hours that match the keyword, budget and bid rules in `filter.js`
- Runs on GitHub Actions, started every 10 minutes by cron-job.org (the GitHub schedule is only a backup), and pushes new matches through [ntfy](https://ntfy.sh)

## Set up

1. Install the ntfy app and subscribe to a long, hard-to-guess topic name.
2. Add that name as a repository secret called `NTFY_TOPIC`.
3. Open the Actions tab and run "Gig alerts" once.

Run `node run.js` locally to print matches without sending anything.
