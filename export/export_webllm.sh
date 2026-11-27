#!/usr/bin/env bash
# Quantize a merged HuggingFace model into WebGPU (MLC-LLM q4f16_1) format for GitHub Pages + HF Hub.
set -euo pipefail

MERGED_DIR="${1:-checkpoints/grpo_merged}"
OUT_DIR="${2:-dist/mansion-qwen2.5-1.5b-grpo-q4f16_1-MLC}"
QUANT="${3:-q4f16_1}"

echo "[1/3] Converting weights to MLC ${QUANT}..."
mlc_llm convert_weight "$MERGED_DIR" \
  --quantization "$QUANT" \
  -o "$OUT_DIR"

echo "[2/3] Generating mlc-chat-config.json..."
mlc_llm gen_config "$MERGED_DIR" \
  --quantization "$QUANT" \
  --conv-template chatml \
  --context-window-size 4096 \
  -o "$OUT_DIR"

echo "[3/3] Ready for Hugging Face Hub!"
echo "Upload with:"
echo "  huggingface-cli upload <your-hf-user>/mansion-qwen2.5-1.5b-grpo-q4f16_1-MLC $OUT_DIR ."
echo "Then paste the HF repo URL into web/src/engine/webllm.ts (CUSTOM_RL_MODEL_URL)."
