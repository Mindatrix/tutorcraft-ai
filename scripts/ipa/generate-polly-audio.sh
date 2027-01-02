#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Sinh file âm thanh mẫu IPA (156 file đợt 1) bằng Amazon Polly qua AWS CLI.
# KHÔNG lưu khóa AWS hay bí mật nào trong file này — chỉ dùng cấu hình AWS CLI
# sẵn có trên máy của bạn (`aws configure`).
#
# Cách dùng:
#   ./scripts/ipa/generate-polly-audio.sh --dry-run
#   ./scripts/ipa/generate-polly-audio.sh --limit 2
#   ./scripts/ipa/generate-polly-audio.sh
#   ./scripts/ipa/generate-polly-audio.sh --force
# ==============================================================================

# --- Cấu hình giọng mặc định (có thể đổi bằng biến môi trường hoặc sửa tại đây) ---
VOICE_US="${POLLY_VOICE_US:-Joanna}"
VOICE_UK="${POLLY_VOICE_UK:-Amy}"
ENGINE="${POLLY_ENGINE:-neural}"          # neural (tự nhiên hơn) hoặc standard
OUTPUT_FORMAT="${POLLY_FORMAT:-mp3}"
SAMPLE_RATE="${POLLY_SAMPLE_RATE:-24000}" # 24000 Hz hỗ trợ tốt cho neural MP3

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MANIFEST_PATH="${POLLY_MANIFEST:-$SCRIPT_DIR/polly-manifest.json}"
OUT_DIR="${POLLY_OUT_DIR:-$SCRIPT_DIR/out}"

DRY_RUN=0
FORCE=0
LIMIT=0

usage() {
  cat <<'EOF'
Cách dùng: ./scripts/ipa/generate-polly-audio.sh [tùy chọn]

Tùy chọn:
  --dry-run      Chỉ in danh sách file sẽ tạo và tổng ký tự, KHÔNG gọi AWS Polly.
  --force        Ghi đè file đã tồn tại trong scripts/ipa/out/ (mặc định bỏ qua).
  --limit <N>    Chỉ xử lý N file đầu tiên (tiện để thử 1–2 file trước).
  -h, --help     Hiện hướng dẫn này.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --force)
      FORCE=1
      shift
      ;;
    --limit)
      if [[ $# -lt 2 ]] || ! [[ "$2" =~ ^[0-9]+$ ]]; then
        echo "Lỗi: --limit cần một số nguyên dương." >&2
        exit 1
      fi
      LIMIT="$2"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Tùy chọn không hợp lệ: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ ! -f "$MANIFEST_PATH" ]]; then
  echo "Lỗi: Không tìm thấy manifest tại $MANIFEST_PATH" >&2
  echo "Hãy chạy: node scripts/ipa/build-polly-manifest.mjs" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Lỗi: Cần có Node.js để đọc file JSON manifest." >&2
  exit 1
fi

# Kiểm tra AWS CLI
AWS_INSTALLED=0
if command -v aws >/dev/null 2>&1; then
  AWS_INSTALLED=1
fi

if [[ "$DRY_RUN" -eq 0 ]]; then
  if [[ "$AWS_INSTALLED" -eq 0 ]]; then
    echo "Lỗi: Chưa cài đặt AWS CLI ('aws'). Xem hướng dẫn trong scripts/ipa/README.md." >&2
    exit 1
  fi
  if ! aws sts get-caller-identity >/dev/null 2>&1; then
    echo "Lỗi: AWS CLI chưa được cấu hình đăng nhập hợp lệ." >&2
    echo "Hãy chạy 'aws configure' trên máy của bạn rồi thử lại." >&2
    exit 1
  fi
else
  echo "=== CHẾ ĐỘ --dry-run (KHÔNG gọi AWS Polly) ==="
  if [[ "$AWS_INSTALLED" -eq 1 ]]; then
    echo "Kiểm tra AWS CLI: đã cài ($(aws --version 2>&1))."
  else
    echo "Kiểm tra AWS CLI: chưa cài (bỏ qua khi chạy --dry-run)."
  fi
fi

echo "Giọng US: $VOICE_US | Giọng UK: $VOICE_UK | Engine: $ENGINE | Định dạng: $OUTPUT_FORMAT ($SAMPLE_RATE Hz)"
echo "Manifest: $MANIFEST_PATH"
echo "Thư mục đầu ra tạm: $OUT_DIR"
echo ""

TOTAL_ITEMS=0
CREATED_OR_PLANNED=0
SKIPPED_EXISTING=0
TOTAL_BILLABLE_CHARS=0
TOTAL_SSML_CHARS=0

# Đọc danh sách từ JSON manifest ra từng dòng phân cách bằng TAB
while IFS=$'\t' read -r item_id accent output_file text_val ssml_val; do
  [[ -z "$item_id" ]] && continue
  TOTAL_ITEMS=$((TOTAL_ITEMS + 1))

  if [[ "$LIMIT" -gt 0 && "$TOTAL_ITEMS" -gt "$LIMIT" ]]; then
    break
  fi

  if [[ "$accent" == "en-US" ]]; then
    voice_id="$VOICE_US"
  else
    voice_id="$VOICE_UK"
  fi

  target_path="$OUT_DIR/$output_file"
  text_len=${#text_val}
  ssml_len=${#ssml_val}

  if [[ -f "$target_path" && "$FORCE" -eq 0 ]]; then
    SKIPPED_EXISTING=$((SKIPPED_EXISTING + 1))
    if [[ "$DRY_RUN" -eq 1 ]]; then
      echo "[BỎ QUA - ĐÃ CÓ] $output_file ($item_id)"
    fi
    continue
  fi

  CREATED_OR_PLANNED=$((CREATED_OR_PLANNED + 1))
  TOTAL_BILLABLE_CHARS=$((TOTAL_BILLABLE_CHARS + text_len))
  TOTAL_SSML_CHARS=$((TOTAL_SSML_CHARS + ssml_len))

  if [[ "$DRY_RUN" -eq 1 ]]; then
    echo "[SẼ TẠO] $output_file | voice=$voice_id ($accent, $ENGINE) | text='$text_val' | ssml=$ssml_val"
  else
    mkdir -p "$(dirname "$target_path")"
    echo "[$CREATED_OR_PLANNED] Đang tạo $output_file ($voice_id / $ENGINE)..."
    aws polly synthesize-speech \
      --output-format "$OUTPUT_FORMAT" \
      --sample-rate "$SAMPLE_RATE" \
      --engine "$ENGINE" \
      --voice-id "$voice_id" \
      --text-type ssml \
      --text "$ssml_val" \
      "$target_path" >/dev/null
  fi
done < <(
  node -e '
    const fs = require("node:fs");
    const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    for (const it of data.items || []) {
      const cols = [it.id, it.accent, it.outputFile, it.text, it.ssml].map((v) =>
        String(v ?? "").replace(/[\t\r\n]+/g, " ")
      );
      process.stdout.write(cols.join("\t") + "\n");
    }
  ' "$MANIFEST_PATH"
)

echo ""
echo "=== TỔNG KẾT ==="
echo "Số mục sẽ tạo / đã tạo : $CREATED_OR_PLANNED"
echo "Số mục bỏ qua (đã có)  : $SKIPPED_EXISTING"
echo "Tổng ký tự tính phí    : $TOTAL_BILLABLE_CHARS ký tự (Polly chỉ tính chữ bên trong thẻ SSML)"
echo "Tổng ký tự gồm thẻ SSML: $TOTAL_SSML_CHARS ký tự"

if [[ "$DRY_RUN" -eq 0 && "$CREATED_OR_PLANNED" -gt 0 ]]; then
  echo ""
  echo "Bước tiếp theo:"
  echo "  1. Nghe thử vài file trong $OUT_DIR"
  echo "  2. Chép sang ứng dụng: cp -R $OUT_DIR/* public/audio/ipa/"
  echo "  3. Cập nhật manifest runtime: node scripts/ipa/build-polly-manifest.mjs --sync-public"
fi
