#!/usr/bin/env bash
set -euo pipefail

exec /usr/bin/docker exec fcfund-live-live-app-1 node -e '
const host = "www.trailang.io.vn";
const secret = process.env.CRON_SECRET;
if (!secret || process.env.FCFUND_PRE_CUTOVER !== "0") {
  console.error("FCFund cron: production configuration unavailable");
  process.exit(1);
}
const check = process.argv[1] === "--check";
fetch("http://127.0.0.1:3000/api/cron/monthly-charges", {
  headers: { Host: host, ...(check ? {} : { Authorization: `Bearer ${secret}` }) },
  redirect: "manual",
  signal: AbortSignal.timeout(60000),
}).then((response) => {
  if (response.status !== (check ? 401 : 200)) {
    console.error(`FCFund cron: unexpected HTTP ${response.status}`);
    process.exitCode = 1;
  } else {
    console.log(check ? "FCFund cron: unauthenticated check passed" : "FCFund cron: completed");
  }
}).catch(() => {
  console.error("FCFund cron: failed to contact local origin");
  process.exitCode = 1;
});' -- "${1:-}"
