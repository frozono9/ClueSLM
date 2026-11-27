#!/bin/bash
#SBATCH --job-name=mansion-sft
#SBATCH --account=nct_323
#SBATCH --qos=acc_debug
#SBATCH --nodes=1
#SBATCH --ntasks=1
#SBATCH --cpus-per-task=20
#SBATCH --gres=gpu:1
#SBATCH --time=01:30:00
#SBATCH --output=logs/sft_%j.out
#SBATCH --error=logs/sft_%j.err

set -euo pipefail
mkdir -p logs

export HF_HUB_OFFLINE=1
export TRANSFORMERS_OFFLINE=1
export TOKENIZERS_PARALLELISM=false

source .venv/bin/activate

# 1. Generate verified SFT warmup dataset from the symbolic simulator
python3 -m train.generate_sft_data --out-dir data/sft --train-cases 400 --val-cases 50

# 2. Run LoRA SFT warmup
python3 -m train.train_sft \
  --model models/Qwen2.5-1.5B-Instruct \
  --train-file data/sft/train.jsonl \
  --val-file data/sft/val.jsonl \
  --output-dir checkpoints/sft_lora \
  --epochs 3 \
  --batch-size 8 \
  --grad-accum 2 \
  --local-files-only

# 3. Merge LoRA into a standalone checkpoint for GRPO initialization
python3 -m export.merge_lora \
  --base-model models/Qwen2.5-1.5B-Instruct \
  --lora-dir checkpoints/sft_lora \
  --out-dir checkpoints/sft_merged
