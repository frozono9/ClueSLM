#!/bin/bash
#SBATCH --job-name=clueslm-grpo
#SBATCH --account=nct_382
#SBATCH --qos=acc_debug
#SBATCH --nodes=1
#SBATCH --gres=gpu:1
#SBATCH --cpus-per-task=20
#SBATCH --time=01:30:00
#SBATCH --output=/gpfs/scratch/nct_382/%u/clueslm/logs/train-%j.out
#SBATCH --error=/gpfs/scratch/nct_382/%u/clueslm/logs/train-%j.err

set -euo pipefail
WORK=/gpfs/scratch/nct_382/$USER/clueslm
MODEL=/gpfs/scratch/nct_382/$USER/excel-slm/models/Qwen3-0.6B
IMG=/apps/ACC/VLLM/EXAMPLES/SINGULARITY/IMAGES/vllm-v0.27.0.sif

mkdir -p "$WORK/logs" "$WORK/out"

export HF_HUB_OFFLINE=1
export TRANSFORMERS_OFFLINE=1
export TOKENIZERS_PARALLELISM=false
export PYTHONPATH=/gpfs/scratch/nct_382/$USER/gencat/pylib:$WORK

module load singularity >/dev/null 2>&1 || true

cd "$WORK"
singularity exec --nv -B /gpfs -B /apps "$IMG" \
  python3 -m train.mn5_pipeline \
  --base-model "$MODEL" \
  --out-dir "$WORK/out" \
  --sft-cases 200 \
  --sft-epochs 3 \
  --grpo-steps 80 \
  --group-size 6 \
  --eval-cases 20
