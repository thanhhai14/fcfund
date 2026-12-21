#!/usr/bin/env bash
# Executed over SSH by release-vm103.sh. The lab target is for isolated tests only.
set +x
set -euo pipefail
umask 077

die() { printf 'FCFund release: %s\n' "$*" >&2; exit 1; }
action=${1:-}
target=${2:-}
encoded=${3:--}
image=${4:--}
expected_id=${5:--}
expected_compose=${6:--}
case "$action" in inspect|deploy|rollback) ;; *) die 'Thao tác không hợp lệ.' ;; esac

case "$target" in
  production)
    dir=/home/gsadmin/fcfund-production
    project=fcfund-live
    database=fcfund_cutover
    public_host=www.trailang.io.vn
    compose_files=(-f compose.production-live-candidate.yaml -f compose.production-live-runtime.yaml)
    ;;
  /tmp/fcfund-release-lab.*)
    [[ "$target" =~ ^/tmp/fcfund-release-lab\.[A-Za-z0-9]+$ ]] || die 'Tên thư mục lab không hợp lệ.'
    dir=$target
    project="fcfund-release-lab-${target##*.}"
    project=${project,,}
    database=fcfund_release_lab
    public_host=localhost
    compose_files=(-f compose.yaml)
    ;;
  *) die 'Không nhận diện được stack đích.' ;;
esac

cd "$dir"
[[ "$(pwd -P)" == "$dir" && -f compose.live.env && ! -L compose.live.env ]] || die 'Sai thư mục triển khai.'
[[ $(grep -c '^FCFUND_IMAGE=' compose.live.env) == 1 ]] || die 'Thiếu hoặc trùng FCFUND_IMAGE trong compose.live.env.'
if [[ "$target" == production && "$action" != rollback ]]; then
  [[ "$expected_compose" =~ ^[a-f0-9]{64}$ ]] || die 'Thiếu checksum cấu hình Compose.'
  installed_compose=$(
    for file in compose.production-live-candidate.yaml compose.production-live-runtime.yaml; do
      sha256sum < "$file"
    done | sha256sum | cut -d ' ' -f1
  )
  [[ "$installed_compose" == "$expected_compose" ]] || die 'Compose trên VM khác commit. Hãy xử lý thay đổi hạ tầng riêng trước.'
fi
unset FCFUND_IMAGE
export FCFUND_LIVE_DATABASE=$database
dc() { docker compose -p "$project" --env-file compose.live.env "${compose_files[@]}" "$@"; }
cid() { dc ps -q "$1"; }
guard() {
  local container=$1 service=$2
  [[ "$container" =~ ^[a-f0-9]{64}$ ]] || die "Không có đúng một container đang chạy: $service."
  [[ $(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}:{{index .Config.Labels "com.docker.compose.service"}}:{{.State.Running}}' "$container") == "$project:$service:true" ]] || die "Sai container: $service."
}
app_database() {
  docker exec "$1" node -e 'const u=new URL(process.env.DATABASE_URL); if(u.hostname!=="db" || u.pathname!=="/"+process.argv[1] || (process.argv[2]==="production"&&u.username!=="fcfund_live_app")) process.exit(1);' "$database" "$target" >/dev/null
}
journal() {
  local db
  db=$(cid db)
  guard "$db" db
  docker exec -e PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000' "$db" \
    psql -XAt -v ON_ERROR_STOP=1 -U fcfund_restore -d "$database" \
    -c 'select created_at, hash from drizzle.__drizzle_migrations order by created_at, id'
}
digest() { printf '%s\n' "$1" | sha256sum | cut -d ' ' -f1; }
check_manifest() {
  local rows=$1 manifest stamp sha name row failed=0 count=0
  local -A applied=() expected=()
  [[ "$encoded" =~ ^[a-zA-Z0-9+/=]+$ ]] || die 'Manifest migration không hợp lệ.'
  manifest=$(printf '%s' "$encoded" | base64 --decode) || die 'Không giải mã được manifest.'
  [[ -n "$rows" && -n "$manifest" ]] || die 'Thiếu lịch sử migration: dừng.'
  while IFS= read -r row; do
    [[ "$row" =~ ^([0-9]+)\|([a-f0-9]{64})$ ]] || die 'Dòng migration DB không hợp lệ.'
    stamp=${BASH_REMATCH[1]}; sha=${BASH_REMATCH[2]}
    [[ ! -v applied[$stamp] ]] || die "Trùng mốc migration DB: $stamp."
    applied[$stamp]=$sha
  done <<< "$rows"
  while IFS='|' read -r stamp sha name; do
    [[ "$stamp" =~ ^[0-9]+$ && "$sha" =~ ^[a-f0-9]{64}$ && "$name" =~ ^[0-9]{4}_[a-zA-Z0-9_]+$ ]] || die 'Dòng manifest không hợp lệ.'
    [[ ! -v expected[$stamp] ]] || die "Trùng mốc migration trong manifest: $stamp."
    expected[$stamp]=1
    if [[ ! -v applied[$stamp] ]]; then
      printf 'Migration chưa áp dụng: %s\n' "$name" >&2; failed=1
    elif [[ "${applied[$stamp]}" != "$sha" ]]; then
      printf 'Migration khác checksum: %s\n' "$name" >&2; failed=1
    fi
    ((count+=1))
  done <<< "$manifest"
  for stamp in "${!applied[@]}"; do
    if [[ ! -v expected[$stamp] ]]; then
      printf 'Migration trên DB không có trong commit: %s\n' "$stamp" >&2; failed=1
    fi
  done
  (( failed == 0 )) || die 'Dừng trước khi đổi image; không chạy migration. Hãy báo lại danh sách trên.'
  printf 'Migration: %s mục khớp với DB %s.\n' "$count" "$database"
}

app=$(cid live-app)
guard "$app" live-app
app_database "$app" || die 'live-app không kết nối đúng DB đã định.'
rows=$(journal) || die 'Không đọc được journal migration.'
if [[ "$action" == inspect ]]; then
  check_manifest "$rows"
  docker inspect --format 'Image đang chạy: {{.Config.Image}} ({{.Image}})' "$app"
  exit 0
fi

exec 9> .fcfund-release.lock
flock -n 9 || die 'Đã có thao tác release/rollback khác.'
state=.fcfund-release.previous
[[ ! -L "$state" ]] || die 'File trạng thái không được là symlink.'
app=$(cid live-app)
guard "$app" live-app
app_database "$app" || die 'live-app không kết nối đúng DB đã định.'
rows=$(journal) || die 'Không đọc được journal migration sau khi khóa.'
schema_digest=$(digest "$rows")
current_id=$(docker inspect --format '{{.Image}}' "$app")
[[ "$current_id" =~ ^sha256:[a-f0-9]{64}$ ]] || die 'Image hiện hành không hợp lệ.'

if [[ "$action" == deploy ]]; then
  check_manifest "$rows"
  [[ "$image" =~ ^fcfund:vm103-[a-f0-9]{40}$ && "$expected_id" =~ ^sha256:[a-f0-9]{64}$ ]] || die 'Tag hoặc image ID phát hành không hợp lệ.'
  [[ $(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}} {{.Os}}/{{.Architecture}}' "$image") == "${image#fcfund:vm103-} linux/amd64" ]] || die 'Image không khớp commit hoặc kiến trúc.'
else
  [[ -f "$state" ]] || die 'Chưa có image quay lui được lưu bởi một lần release thành công.'
  IFS='|' read -r image expected_id prior_schema extra < "$state"
  [[ -z "$extra" && "$expected_id" =~ ^sha256:[a-f0-9]{64}$ && "$image" == "fcfund:vm103-retained-${expected_id#sha256:}" ]] || die 'Trạng thái quay lui không hợp lệ.'
  [[ "$prior_schema" == "$schema_digest" ]] || die 'Journal DB đã đổi từ lần phát hành trước; không tự quay lui.'
fi
[[ $(docker image inspect --format '{{.Id}}' "$image") == "$expected_id" ]] || die 'Image trên host không khớp ID đã kiểm tra.'
if [[ "$current_id" == "$expected_id" ]]; then
  printf '%s\n' 'Image này đã chạy; không thay container.'
  exit 0
fi

retained="fcfund:vm103-retained-${current_id#sha256:}"
docker image tag "$current_id" "$retained"

internal_smoke() {
  local container=$1
  docker exec -i "$container" node --input-type=module - "$public_host" <<'NODE'
const base = 'http://127.0.0.1:3000';
const host = process.argv[2];
const headers = { Host: host, 'X-Forwarded-Host': host, 'X-Forwarded-Proto': 'https' };
const request = (path, options = {}) => fetch(base + path, {
  ...options, headers: { ...headers, ...options.headers }, redirect: 'manual', signal: AbortSignal.timeout(3500),
});
for (const path of ['/login', '/public/report?tab=balances', '/api/public-report/logo']) {
  const r = await request(path);
  if (r.status !== 200 || (path.endsWith('/logo') && !r.headers.get('content-type')?.startsWith('image/'))) process.exit(1);
  await r.body?.cancel();
}
const cron = await request('/api/cron/monthly-charges');
if (cron.status !== 401) process.exit(1);
await cron.body?.cancel();
if (!process.env.ACB_IOS_API_KEY) process.exit(1);
const acb = await request('/api/integrations/acb-ios', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.ACB_IOS_API_KEY}` }, body: '{}',
});
if (acb.status !== 400 || (await acb.json()).status !== 'INVALID_PAYLOAD') process.exit(1);
NODE
}

smoke() {
  local candidate=$1 container attempts=12 path i passed
  [[ "$target" == production ]] || attempts=3
  for ((i=0; i<attempts; i++)); do
    container=$(cid live-app) || return 1
    if [[ "$container" =~ ^[a-f0-9]{64}$ ]] &&
      [[ $(docker inspect --format '{{.Image}}' "$container") == "$candidate" ]] &&
      app_database "$container" && internal_smoke "$container"; then
      if [[ "$target" != production ]]; then return 0; fi
      passed=1
      for path in '/login' '/public/report?tab=balances' '/api/public-report/logo'; do
        if [[ $(curl -sS --max-time 6 --proto '=https' -o /dev/null -w '%{http_code}' "https://$public_host$path") != 200 ]]; then
          passed=0; break
        fi
      done
      (( passed == 0 )) || return 0
    fi
    sleep 2
  done
  return 1
}

start() { FCFUND_IMAGE="$1" dc up -d --no-deps --no-build --pull never live-app; }
persist() {
  local env_next state_next
  env_next=$(mktemp .fcfund-env.XXXXXXXX) || return 1
  state_next=$(mktemp .fcfund-state.XXXXXXXX) || return 1
  awk -v image="$image" '/^FCFUND_IMAGE=/ {$0="FCFUND_IMAGE=" image} {print}' compose.live.env > "$env_next" || return 1
  printf '%s|%s|%s\n' "$retained" "$current_id" "$schema_digest" > "$state_next" || return 1
  mv -fT -- "$env_next" compose.live.env && mv -fT -- "$state_next" "$state"
}

if start "$image" && smoke "$expected_id"; then
  persist || die 'Image mới khỏe nhưng không lưu được cấu hình/trạng thái release; không chạy deploy khác trước khi kiểm tra.'
  printf 'Đã cập nhật %s/live-app → %s (%s).\n' "$project" "$image" "$expected_id"
else
  printf '%s\n' 'Image đích không qua kiểm tra. Đang kiểm tra điều kiện quay lui…' >&2
  latest=$(journal) || die 'Không xác minh được journal CI; cần xử lý thủ công.'
  [[ $(digest "$latest") == "$schema_digest" ]] || die 'Schema thay đổi giữa release; không tự quay lui.'
  if start "$retained" && smoke "$current_id"; then
    die "Đã quay lại image cũ khỏe mạnh ($current_id). Không sửa DB hoặc volume."
  fi
  die "Quay lui không qua kiểm tra; cần xử lý thủ công. Image cũ: $retained."
fi
