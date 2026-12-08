#!/usr/bin/env bash
# Phát hành bản cập nhật: tăng version của core/, commit, push.
# Mọi máy đang mở app sẽ tự tải và nạp bản mới trong vòng ~5 phút
# (hoặc ngay khi bấm "Kiểm tra cập nhật" trong hồ sơ).
#   bash scripts/bump.sh "Thêm trạm mới"
#   bash scripts/bump.sh "Sửa lỗi" minor     (patch | minor | major)
set -euo pipefail
cd "$(dirname "$0")/.."
NOTES="${1:-Cập nhật}"
PART="${2:-patch}"

NEW=$(node -e "
const fs=require('fs');const f='core/version.json';const v=JSON.parse(fs.readFileSync(f));
let [a,b,c]=v.version.split('.').map(Number);
if('$PART'==='major'){a++;b=0;c=0}else if('$PART'==='minor'){b++;c=0}else{c++}
v.version=[a,b,c].join('.');v.notes=process.argv[1];
fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n');console.log(v.version)" "$NOTES")

node scripts/sign-core.js   # ký để app chấp nhận bản cập nhật
git add -A
git commit -m "core $NEW: $NOTES"
git push
echo "✓ Đã phát hành core $NEW — các máy sẽ tự cập nhật."
