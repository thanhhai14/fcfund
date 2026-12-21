#!/usr/bin/env bash
# Local entry point. Usage: bash scripts/release-vm103.sh [--dry-run|--deploy|--rollback]
set -euo pipefail

usage() { printf '%s\n' 'Usage: bash scripts/release-vm103.sh [--dry-run|--deploy|--rollback]'; }
die() { printf 'FCFund release: %s\n' "$*" >&2; exit 1; }
[[ $# -le 1 ]] || die 'Chỉ chọn một chế độ.'
mode=${1:---dry-run}
case "$mode" in
  --dry-run|--deploy|--rollback) ;;
  -h|--help) usage; exit 0 ;;
  *) usage >&2; exit 1 ;;
esac

cd "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"
remote_helper=scripts/release-vm103-remote.sh
ssh_vm=(ssh -F /dev/null -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10
  -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -i "$HOME/.ssh/fcfund_vm103_ed25519" gsadmin@192.168.10.248)
remote() {
  local command
  printf -v command '%q ' bash -s -- "$1" production "$2" "${3:--}" "${4:--}" "${compose_fingerprint:--}"
  "${ssh_vm[@]}" "$command" < "$remote_helper"
}

if [[ "$mode" == --rollback ]]; then
  git diff --quiet HEAD -- scripts/release-vm103.sh "$remote_helper" || die 'Hãy commit các script phát hành trước khi dùng --rollback.'
  git cat-file -e "HEAD:$remote_helper" || die 'Helper SSH chưa có trong commit.'
  remote rollback -
  exit
fi

[[ $(git branch --show-current) == main ]] || die 'Hãy chạy từ nhánh main.'
revision=$(git rev-parse --verify HEAD)
remote_main=$(git ls-remote --exit-code origin refs/heads/main | cut -f1)
[[ "$remote_main" == "$revision" ]] || die 'HEAD chưa trùng main trên GitHub. Hãy commit/push trước.'
image="fcfund:vm103-$revision"
compose_fingerprint=$(
  for file in compose.production-live-candidate.yaml compose.production-live-runtime.yaml; do
    git show "$revision:$file" | sha256sum
  done | sha256sum | cut -d ' ' -f1
)

# Compute the same hash that Drizzle stores. Read only the committed snapshot.
manifest=$(node --input-type=module - "$revision" <<'NODE'
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const ref = process.argv[2];
const show = (path) => execFileSync('git', ['show', `${ref}:${path}`]);
const { entries } = JSON.parse(show('drizzle/meta/_journal.json'));
if (!Array.isArray(entries) || !entries.length) throw Error('Migration journal is empty');
const sqlFiles = execFileSync('git', ['ls-tree', '--name-only', ref + ':drizzle'], { encoding: 'utf8' })
  .trim().split('\n').filter((file) => file.endsWith('.sql')).sort();
const tags = entries.map((entry) => `${entry.tag}.sql`).sort();
if (JSON.stringify(sqlFiles) !== JSON.stringify(tags)) throw Error('Migration SQL files and journal do not match');
let last = 0;
for (const [index, entry] of entries.entries()) {
  if (entry.idx !== index || !Number.isSafeInteger(entry.when) || entry.when <= last || !/^\d{4}_[a-zA-Z0-9_]+$/.test(entry.tag))
    throw Error('Invalid migration journal entry');
  last = entry.when;
  const hash = createHash('sha256').update(show(`drizzle/${entry.tag}.sql`)).digest('hex');
  console.log(`${entry.when}|${hash}|${entry.tag}`);
}
NODE
)
manifest64=$(printf '%s\n' "$manifest" | base64 -w0)
printf 'Commit %s → %s\n' "$revision" "$image"
remote inspect "$manifest64"
if [[ "$mode" == --dry-run ]]; then
  printf '%s\n' 'Dry-run: chưa build/upload image, chưa đổi container hay ghi DB.'
  exit
fi

git diff --quiet HEAD -- . ':(exclude)tsconfig.tsbuildinfo' || die 'Có thay đổi tracked chưa commit. Hãy commit trước khi --deploy.'
git cat-file -e "HEAD:$remote_helper" || die 'Helper SSH chưa có trong commit.'
workspace=$(mktemp -d /tmp/fcfund-release-build.XXXXXXXX)
trap 'if [[ "$workspace" == /tmp/fcfund-release-build.* && -d "$workspace" ]]; then rm -r -- "$workspace"; fi' EXIT
git archive "$revision" | tar -xf - -C "$workspace"
(
  cd "$workspace"
  npm ci --no-audit --no-fund
  ./node_modules/.bin/tsc --noEmit --incremental false
  node --import tsx scripts/test-asset-storage.ts
  node --import tsx scripts/test-acb-email.ts
  npm run test:tournaments
)
docker build --platform linux/amd64 --label "org.opencontainers.image.revision=$revision" -t "$image" "$workspace"
id=$(docker image inspect --format '{{.Id}}' "$image")
[[ "$id" =~ ^sha256:[a-f0-9]{64}$ ]] || die 'Docker không trả image ID hợp lệ.'

# Check again before upload; the remote helper repeats it under the apply lock.
remote inspect "$manifest64"
docker image save "$image" | gzip -1 | "${ssh_vm[@]}" 'docker image load'
remote deploy "$manifest64" "$image" "$id"
