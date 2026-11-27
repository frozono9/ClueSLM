# Minds in the Mansion

**A Procedural Epistemic Murder Mystery, GRPO Reinforcement Learning Benchmark, and Zero-Backend WebGPU Multi-Agent Arena.**

Every run procedurally generates a **new, mathematically verified solvable Cluedo-style mystery**—complete with a causal timeline, physical clues, partial sightings, hearsay chains, and a rehearsed culprit cover story. Small Language Models (0.6B–1.5B) are trained with **GRPO reinforcement learning** on MareNostrum 5 H100 GPUs to master epistemic restraint, belief revision on contradicting evidence, red-herring resistance, and consistent deception—then quantized to **WebGPU** to run 100% locally in the browser on **GitHub Pages**.

---

## Architecture

```text
minds-in-the-mansion/
├── sim/        # Deterministic procedural mystery generator, solvability verifier,
│               # 5-component RL reward function, counterfactual pair builder & CLI
├── train/      # Verified SFT warmup, TRL GRPO RL trainer, benchmark harness & MN5 SLURM scripts
├── export/     # LoRA merger + MLC-LLM q4f16 WebGPU quantization for Hugging Face Hub
└── web/        # Static Vite + React + TypeScript 2D mansion arena + WebLLM (GitHub Pages)
```

## Quickstart (Local)

### 1. Run the Procedural Mystery Simulator & Tests
```bash
uv run --with pytest pytest -q
python3 -m sim.cli inspect --seed 42
python3 -m sim.cli simulate --seed 42
```

### 2. Launch the Interactive Mansion Arena
```bash
cd web
npm install
npm run dev
```

### 3. Train with GRPO on MareNostrum 5 (4× H100)
See [`train/mn5/README_MN5.md`](train/mn5/README_MN5.md) for the offline staging and SLURM submission commands (`sft_mn5.slurm` → `grpo_mn5.slurm`), followed by `export/export_webllm.sh` to push quantized WebGPU weights to Hugging Face Hub.

### 4. Deploy to GitHub Pages
Push this repository to GitHub (`main` branch) and enable **Settings → Pages → Source: GitHub Actions**. The included [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds and publishes `web/dist` automatically.
