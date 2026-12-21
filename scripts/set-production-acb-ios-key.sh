#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077

if [[ ! -t 0 || ! -t 2 || "$(pwd -P)" != "$HOME/fcfund-production" || ! -f compose.production.yaml ]]; then
  printf '%s\n' 'Chạy lệnh qua SSH có TTY, trong thư mục fcfund-production trên VM103.' >&2
  exit 1
fi

target=acb-ios.production.env
if [[ -e "$target" || -L "$target" ]]; then
  printf '%s\n' 'Đã có tệp khóa ACB; lệnh này không ghi đè.' >&2
  exit 1
fi

trap 'unset acb_key' EXIT
IFS= read -rsp 'Dán khóa ACB iOS (không hiện ký tự), rồi nhấn Enter: ' acb_key
printf '\n' >&2
acb_key=${acb_key#Bearer }
if [[ ! "$acb_key" =~ ^[[:xdigit:]]{64}$ ]]; then
  printf '%s\n' 'Khóa cần có 64 ký tự hex. Chưa lưu; hãy chạy lại.' >&2
  exit 1
fi

(set -C; printf 'ACB_IOS_API_KEY=%s\n' "$acb_key" > "$target")
printf '%s\n' 'Đã lưu khóa ACB trên VM103 (quyền 0600). Chưa bật tích hợp.'
