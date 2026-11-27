#!/usr/bin/env bash
# Stage base model weights & Python environment on MareNostrum 5 login node
# (Compute nodes on MN5 have NO internet access, so run this once on alogin1/glogin1.)
set -euo pipefail

PROJECT_DIR="${SCRATCH:-$HOME}/minds-in-the-mansion"
MODEL_ID="${1:-Qwen/Qwen2.5-1.5B-Instruct}"
MODEL_DIR="${PROJECT_DIR}/models/$(basename "$MODEL_ID")"

mkdir -p "$PROJECT_DIR" "$MODEL_DIR"
cd "$PROJECT_DIR"

echo "[1/3] Loading MN5 Python / CUDA modules..."
module purge || true
module load python/3.11.5 || module load python/3.12 || true

if [ ! -d ".venv" ]; then
  python3 -m venv .venv
fi
source .venv/bin/activate

echo "[2/3] Installing training dependencies (PyTorch, TRL, PEFT, vLLM)..."
pip install --upgrade pip
pip install -e ".[train]" huggingface_hub

echo "[3/3] Downloading base model $MODEL_ID to $MODEL_DIR..."
python3 - <<PY
from huggingface_hub import snapshot_download
snapshot_download(repo_id="${MODEL_ID}", local_dir="${MODEL_DIR}")
print("Downloaded successfully to ${MODEL_DIR}")
PY

echo "Done! You can now submit train/mn5/sft_mn5.slurm and train/mn5/grpo_mn5.slurm offline."
