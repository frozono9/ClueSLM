# Training on MareNostrum 5 (BSC ACC H100 Partition)

Because MN5 compute nodes do not have outbound internet access, training runs in three clean stages:

### 1. Sync repo to MN5
```bash
rsync -avz --exclude '.venv' --exclude 'web/node_modules' --exclude 'checkpoints' \
  ./ nct01323@alogin1.bsc.es:~/minds-in-the-mansion/
```
*(If `alogin1.bsc.es` is unreachable from your network, transfer via `glogin1.bsc.es`—both share the same GPFS filesystem.)*

### 2. Stage base model & virtualenv once (login node)
```bash
ssh nct01323@alogin1.bsc.es
cd ~/minds-in-the-mansion
bash train/mn5/stage_offline.sh Qwen/Qwen2.5-1.5B-Instruct
```

### 3. Submit SFT warmup → GRPO RL jobs
Check your active SLURM account/QOS first (`sacctmgr show assoc user=$USER format=account,qos`) and update `#SBATCH --account` / `--qos` if needed, then:
```bash
JOB1=$(sbatch --parsable train/mn5/sft_mn5.slurm)
sbatch --dependency=afterok:$JOB1 train/mn5/grpo_mn5.slurm
```

### 4. Export for GitHub Pages (WebGPU)
Once `checkpoints/grpo_merged` finishes, pull it back to your Mac (or run on MN5) and export to WebLLM `q4f16_1` format using `export/export_webllm.sh`, then push the quantized weights to Hugging Face Hub.
