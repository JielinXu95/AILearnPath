# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""第 9 周 · 可选 LoRA 训练。Python 3.11/3.12。
python lora_demo.py --check       # 只验证数据，不加载任何模型
python lora_demo.py --steps 1     # 需要 PyTorch、transformers、peft、accelerate
python lora_demo.py --steps 10 --data train.jsonl
每行格式为 {"question":"问题","context":"材料","answer":"示范回答"}。
仅用于验证参数更新，默认 4 例不用于评价模型能力。首次加载会从 Hugging Face 下载权重。
"""
import argparse
import json
from pathlib import Path
from datetime import datetime

MODEL = "Qwen/Qwen2.5-0.5B-Instruct"
DEMO = [
    {"question": "分组后怎么筛选？", "context": "[S1] HAVING 在分组后过滤。",
     "answer": "用 HAVING 筛选分组结果。[S1]"},
    {"question": "如何去重？", "context": "[S2] SELECT DISTINCT 去掉重复的结果行。",
     "answer": "使用 SELECT DISTINCT。[S2]"},
    {"question": "如何按金额降序？", "context": "[S3] ORDER BY amount DESC 按金额降序。",
     "answer": "使用 ORDER BY amount DESC。[S3]"},
    {"question": "这次考试几点开始？", "context": "[S1] HAVING 在分组后过滤。",
     "answer": "资料不足，无法确认考试时间。"},
]


def dataset(path):
    rows = DEMO if not path else [json.loads(s) for s in Path(path).read_text(
        encoding="utf-8-sig").splitlines() if s.strip()]
    if not rows:
        raise ValueError("没有可用训练数据")
    for i, row in enumerate(rows, 1):
        if not isinstance(row, dict) or not all(isinstance(row.get(k), str) and row[k].strip()
                                                for k in ("question", "context", "answer")):
            raise ValueError(f"样本 {i} 需要非空的 question、context、answer 字符串")
    return rows


def encode(tok, row, limit):
    msgs = [{"role": "system", "content": "仅依据材料简短回答并注明编号。无证据就说资料不足。"},
            {"role": "user", "content": row["context"] + "\n" + row["question"]}]
    # 分别构造提示和完整对话，检查前缀后再掩码。因果语言模型内部做一位偏移。
    def render(items, gen):
        text = tok.apply_chat_template(items, tokenize=False, add_generation_prompt=gen)
        return tok(text, add_special_tokens=False)["input_ids"]
    prefix = render(msgs, True)
    ids = render(msgs + [{"role": "assistant", "content": row["answer"]}], False)
    if ids[:len(prefix)] != prefix or len(ids) <= len(prefix):
        raise ValueError("模板前缀不一致或无监督标签，请检查 tokenizer。")
    if len(ids) > limit:
        raise ValueError(f"样本含 {len(ids)} 个词元，超过 {limit}，请缩短材料或调整 --length。")
    return ids, [-100] * len(prefix) + ids[len(prefix):]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--data")
    ap.add_argument("--steps", type=int, default=1)
    ap.add_argument("--length", type=int, choices=[128, 256, 512], default=256)
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--device", choices=["auto", "cpu", "cuda"], default="auto")
    args = ap.parse_args()
    if args.steps < 1:
        ap.error("steps 至少为 1")
    rows = dataset(args.data)
    print(f"通过字段检查，共 {len(rows)} 条样本。")
    if args.check:
        return
    import torch
    import transformers
    import peft
    from transformers import AutoModelForCausalLM, AutoTokenizer
    from peft import get_peft_model, LoraConfig, TaskType
    device = args.device
    if device == "auto":
        device = "cuda" if torch.cuda.is_available() else "cpu"
    if device == "cuda" and not torch.cuda.is_available():
        raise SystemExit("未检测到 CUDA，请使用 --device cpu 或检查驱动。")
    gpu = torch.cuda.get_device_name(0) if device == "cuda" else None
    print("设备", gpu or "CPU")
    torch.manual_seed(42)
    tok = AutoTokenizer.from_pretrained(MODEL)
    samples = [encode(tok, row, args.length) for row in rows]
    if gpu:
        torch.cuda.reset_peak_memory_stats()
    dtype = torch.bfloat16 if gpu and torch.cuda.is_bf16_supported() else torch.float32
    base = AutoModelForCausalLM.from_pretrained(MODEL, dtype=dtype).to(device)
    cfg = LoraConfig(task_type=TaskType.CAUSAL_LM, r=8, lora_alpha=16,
                     target_modules=["q_proj", "v_proj"], lora_dropout=0.0)
    model = get_peft_model(base, cfg)
    model.train()
    model.print_trainable_parameters()
    trainable = [(k, v) for k, v in model.named_parameters() if v.requires_grad]
    assert trainable and all("lora_" in k for k, v in trainable)
    before = [v.detach().clone() for k, v in trainable]
    optim = torch.optim.AdamW([v for _, v in trainable], lr=1e-4, weight_decay=0)
    log = []
    for i in range(args.steps):
        x, y = samples[i % len(samples)]
        optim.zero_grad(set_to_none=True)
        loss = model(input_ids=torch.tensor([x], device=device),
                     labels=torch.tensor([y], device=device), use_cache=False).loss
        if not torch.isfinite(loss):
            raise RuntimeError("损失异常，请检查数据与精度设置")
        loss.backward()
        torch.nn.utils.clip_grad_norm_([v for _, v in trainable], 1.0, error_if_nonfinite=True)
        optim.step()
        log.append(loss.item())
        print(f"第 {i+1} 步  样本 {1+i%len(samples)}  长度 {len(x)}  损失 {log[-1]:.4f}")
    delta = max((v.detach() - old).abs().max().item() for (_, v), old in zip(trainable, before))
    if delta <= 0:
        raise RuntimeError("没有检测到适配器参数更新")
    metrics = dict(model=MODEL, revision=getattr(base.config, "_commit_hash", None),
                   seed=42, torch=torch.__version__, transformers=transformers.__version__,
                   peft=peft.__version__, device=device, gpu=gpu, dtype=str(dtype),
                   steps=args.steps, length_limit=args.length, samples=len(rows),
                   peak_tensor_MiB=round(torch.cuda.max_memory_allocated()/2**20, 1) if gpu else None,
                   peak_reserved_MiB=round(torch.cuda.max_memory_reserved()/2**20, 1) if gpu else None,
                   max_change=delta, losses=log)
    out = Path("lora_runs") / datetime.now().strftime("%Y%m%d_%H%M%S_%f")
    out.mkdir(parents=True, exist_ok=False)
    model.save_pretrained(out)
    (out / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf8")
    print("参数最大改变量", delta, "张量显存峰值 MiB", metrics["peak_tensor_MiB"])
    print("已保存适配器和记录", out.resolve())


if __name__ == "__main__":
    main()
