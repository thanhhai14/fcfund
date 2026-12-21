#!/usr/bin/env bash
# Local Docker only: no SSH, ports, Cloudflare, production env, DB or assets.
set -euo pipefail
umask 077
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)
fixture="$root/scripts/fixtures/vm103-release"
lab=$(mktemp -d /tmp/fcfund-release-lab.XXXXXXXX)
project="fcfund-release-lab-${lab##*.}"
project=${project,,}
dc() { docker compose -p "$project" --env-file "$lab/compose.live.env" -f "$lab/compose.yaml" "$@"; }
helper() { bash "$root/scripts/release-vm103-remote.sh" "$1" "$lab" "${@:2}"; }
tags=(); retained=()
cleanup() {
  if [[ -f "$lab/compose.live.env" ]]; then dc down --volumes >/dev/null; fi
  if (( ${#tags[@]} || ${#retained[@]} )); then docker image rm "${tags[@]}" "${retained[@]}" >/dev/null 2>&1 || :; fi
  if [[ "$lab" == /tmp/fcfund-release-lab.* && -d "$lab" ]]; then rm -r -- "$lab"; fi
}
trap cleanup EXIT
install -m 0600 "$fixture/compose.yaml" "$lab/compose.yaml"
for label in old new broken; do
  rev=$(printf '%s:%s' "$project" "$label" | sha1sum | cut -d ' ' -f1)
  tag="fcfund:vm103-$rev"
  code=200; [[ "$label" != broken ]] || code=500
  docker build --quiet --platform linux/amd64 --build-arg "LAB_HTTP_STATUS=$code" \
    --label "org.opencontainers.image.revision=$rev" -t "$tag" "$fixture" >/dev/null
  tags+=("$tag")
done
printf 'FCFUND_IMAGE=%s\n' "${tags[0]}" > "$lab/compose.live.env"
unset FCFUND_IMAGE
dc up -d --wait db
dc up -d --no-deps live-app
db=$(dc ps -q db)
old=$(dc ps -q live-app)
id_of() { docker image inspect --format '{{.Id}}' "$1"; }
app_image() { docker inspect --format '{{.Image}}' "$(dc ps -q live-app)"; }
assets=$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/assets"}}{{.Name}}{{end}}{{end}}' "$old")
dc exec -T live-app sh -c 'printf fixture-ok > /assets/proof'
hash=$(printf demo | sha256sum | cut -d ' ' -f1)
dc exec -T db psql -Xq -v ON_ERROR_STOP=1 -U fcfund_restore -d fcfund_release_lab <<SQL
CREATE SCHEMA drizzle;
CREATE TABLE drizzle.__drizzle_migrations (id serial, created_at bigint, hash text);
INSERT INTO drizzle.__drizzle_migrations (created_at, hash) VALUES (1000, '$hash');
SQL
manifest=$(printf '1000|%s|0000_lab\n' "$hash" | base64 -w0)
pending=$(printf '1000|%s|0000_lab\n2000|%s|0001_pending\n' "$hash" "$hash" | base64 -w0)
bad_hash=$(printf '1000|%064d|0000_lab\n' 0 | base64 -w0)

helper inspect "$manifest"
[[ $(dc ps -q live-app) == "$old" && ! -e "$lab/.fcfund-release.lock" && ! -e "$lab/.fcfund-release.previous" ]]
if helper deploy "$pending" "${tags[1]}" "$(id_of "${tags[1]}")" > "$lab/pending.log" 2>&1; then exit 1; fi
grep -q 'Migration chưa áp dụng: 0001_pending' "$lab/pending.log"
if helper inspect "$bad_hash" > "$lab/hash.log" 2>&1; then exit 1; fi
grep -q 'Migration khác checksum: 0000_lab' "$lab/hash.log"
[[ $(dc ps -q live-app) == "$old" ]]

old_id=$(app_image)
new_id=$(id_of "${tags[1]}")
retained=("fcfund:vm103-retained-${old_id#sha256:}" "fcfund:vm103-retained-${new_id#sha256:}")
helper deploy "$manifest" "${tags[1]}" "$new_id"
[[ $(app_image) == "$new_id" && $(dc ps -q db) == "$db" ]]
if helper deploy "$manifest" "${tags[2]}" "$(id_of "${tags[2]}")" > "$lab/failed.log" 2>&1; then exit 1; fi
grep -q 'Đã quay lại image cũ khỏe mạnh' "$lab/failed.log"
[[ $(app_image) == "$new_id" && $(dc ps -q db) == "$db" ]]

helper rollback -
[[ $(app_image) == "$old_id" && $(dc ps -q db) == "$db" ]]
[[ $(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/assets"}}{{.Name}}{{end}}{{end}}' "$(dc ps -q live-app)") == "$assets" ]]
[[ $(dc exec -T live-app sh -c 'head -c 20 /assets/proof') == fixture-ok ]]

dc exec -T db psql -Xq -v ON_ERROR_STOP=1 -U fcfund_restore -d fcfund_release_lab \
  -c "INSERT INTO drizzle.__drizzle_migrations (created_at, hash) VALUES (2000, '$hash')"
if helper rollback - > "$lab/drift.log" 2>&1; then exit 1; fi
grep -q 'Journal DB đã đổi' "$lab/drift.log"
[[ $(app_image) == "$old_id" ]]
printf '%s\n' 'Lab passed: dry-run, migration blockers, deploy, automatic and manual rollback, DB and asset preservation.'
