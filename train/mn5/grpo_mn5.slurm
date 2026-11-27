#!/bin/bash
#SBATCH --job-name=mansion-grpo
#SBATCH --account=nct_382
#SBATCH --qos=acc_training
#SBATCH --nodes=1
#SBATCH --ntasks=1
#SBATCH --cpus-per-task=80
#SBATCH --gres=gpu:4
#SBATCH --time=06:00:00
#SBATCH --output=logs/grpo_%j.out
#SBATCH --error=logs/grpo_%j.err

set -euo pipefail
mkdir -p logs

export HF_HUB_OFFLINE=1
export TRANSFORMERS_OFFLINE=1
export TOKENIZERS_PARALLELISM=false
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True

source .venv/bin/activate

accelerate launch --num_processes=4 -m train.train_grpo \
  --model checkpoints/sft_merged \
  --output-dir checkpoints/grpo_rl \
  --num-cases 500 \
  --epochs 2 \
  --num-generations 8 \
  --batch-size 4 \
  --grad-accum 4 \
  --lr 5e-6 \
  --use-vllm \
  --local-files-only

python3 -m export.merge_lora \
  --base-model checkpoints/sft_merged \
  --lora-dir checkpoints/grpo_rl \
  --out-dir checkpoints/grpo_merged
