#!/usr/bin/env bash
# Đẩy Phổi Party lên GitHub lần đầu + tạo bộ cài.
# Cần: git và GitHub CLI (brew install gh) đã đăng nhập: gh auth login
#   bash scripts/publish.sh            -> repo tên phoi-party
#   bash scripts/publish.sh ten-khac   -> repo tên ten-khac
set -euo pipefail
cd "$(dirname "$0")/.."

NAME="${1:-phoi-party}"
command -v gh >/dev/null || { echo "Chưa có GitHub CLI. Cài: brew install gh  (Windows: winget install GitHub.cli)"; exit 1; }
gh auth status >/dev/null 2>&1 || gh auth login
OWNER="$(gh api user -q .login)"
REPO="$OWNER/$NAME"
echo "→ Repo: $REPO"

# ghi tên repo vào cấu hình để app biết lấy cập nhật ở đâu
node -e "const f='shell/config.json';const c=require('./'+f);c.repo='$REPO';require('fs').writeFileSync(f,JSON.stringify(c,null,2)+'\n')"

[ -d .git ] || git init -b main
git add -A
git commit -m "Phổi Party $(node -p "require('./core/version.json').version")" || true

if gh repo view "$REPO" >/dev/null 2>&1; then
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$REPO.git"
  git push -u origin main
else
  # Repo phải public để mọi máy tự tải cập nhật mà không cần đăng nhập
  gh repo create "$NAME" --public --source=. --remote=origin --push --description "Phổi Party — hút khói, thở oxi, hút bóng ảo, chơi chung trong mạng LAN"
fi

TAG="v$(node -p "require('./package.json').version")"
if ! git rev-parse "$TAG" >/dev/null 2>&1; then
  git tag "$TAG" && git push origin "$TAG"
fi

echo ""
echo "✓ Xong. GitHub đang dựng bộ cài (~5–10 phút):"
echo "  https://github.com/$REPO/actions"
echo "  Tải bộ cài ở: https://github.com/$REPO/releases"
