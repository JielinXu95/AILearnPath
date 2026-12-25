# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""AI 研习室，Python 3.9+，仅依赖标准库。运行 python agent_labs.py。
三个小实验分别演示矩阵的低秩更新、角色交接和玩具策略训练。
不加载大语言模型，不涉及网络、真实数据库或收费服务。
"""
import argparse
import math
import random
from statistics import mean, pstdev


def dot(x, y):
    return sum(a * b for a, b in zip(x, y))


def low_rank(steps=200):
    """在 4×4 冻结矩阵上拟合秩 1 的增量。令 alpha/r=1，偏置为 0。"""
    base = tuple(tuple(float(i == j) for j in range(4)) for i in range(4))
    truth_a, truth_b = [1, -1, 0, 2], [0.5, 0, -0.5, 1]
    examples = [(x, [dot(row, x) + b * dot(truth_a, x)
                     for row, b in zip(base, truth_b)]) for x in base]
    a, b = [0.1, -0.2, 0.1, 0.2], [0.0] * 4
    losses = []
    for step in range(steps + 1):
        da, db = [0.0] * 4, [0.0] * 4
        loss = 0.0
        for x, target in examples:
            z = dot(a, x)
            pred = [dot(row, x) + bi * z for row, bi in zip(base, b)]
            err = [p - y for p, y in zip(pred, target)]
            loss += 0.5 * dot(err, err)
            # L = 1/2 Σ ||Wx + b(ax) - y||²，a 和 b 要使用同一轮的旧值。
            for j in range(4):
                db[j] += err[j] * z
                da[j] += dot(err, b) * x[j]
        losses.append(loss)
        if step in (0, 1, 10, steps):
            print(f"第 {step:3d} 步  损失 {loss:.8g}  |梯度 A| {math.sqrt(dot(da, da)):.5g}")
        if step < steps:
            a = [v - 0.1 * g for v, g in zip(a, da)]
            b = [v - 0.1 * g for v, g in zip(b, db)]
    print("冻结 16 个参数，训练 8 个参数。试着把 A 和 B 同时初始化为零。")
    return losses


NOTES = {"S1": ("分组", "分组后用 HAVING 筛选"),
         "S2": ("去重", "用 DISTINCT 去重"),
         "S3": ("降序", "用 ORDER BY 列名 DESC 降序排列")}


def retrieve(question, limit):
    return [sid for sid, (key, _) in NOTES.items() if key in question][:limit]


def draft(ids):
    return [(sid, NOTES[sid][1]) for sid in ids]


def review(claims, expected):
    """只检查编号、覆盖度与原文摘录。教学中 expected 来自人工标注，不能直接用于线上自动判定。"""
    seen = {sid for sid, _ in claims}
    supported = all(sid in NOTES and text == NOTES[sid][1] for sid, text in claims)
    return supported and seen == set(expected) and len(seen) == len(claims)


def handoff():
    """以确定性函数模拟交接，演示有限次数的退回；没有真实模型参与。"""
    question, expected = "如何去重，再按类别降序排列？", ["S2", "S3"]
    print("问题", question)
    for limit in (1, 2):
        ids = retrieve(question, limit)
        claims = draft(ids)
        approved = review(claims, expected)
        print("检索", ids, "草稿", claims, "审阅", "通过" if approved else "退回")
        if approved:
            return claims
    return []


def advantages(rewards):
    """演示组内标准化，选用总体标准差；全组同分时显式返回零。"""
    mu, sigma = mean(rewards), pstdev(rewards)
    return [(r - mu) / sigma if sigma else 0.0 for r in rewards]


def policy(seed=42, rounds=80):
    """单步、三状态、三动作的表格策略。组内优势加权的策略梯度，非完整 GRPO。
    省略旧策略比率、裁剪、KL 项和逐 token 损失。训练集只有三个状态，不能证明泛化。
    """
    rng = random.Random(seed)
    states = ["正文缺失", "已有充分依据", "讲义明确无相关内容"]
    actions = ["补查", "回答", "说明资料不足"]
    table = [[0.0] * 3 for _ in states]

    def probs(row):
        weights = [math.exp(v - max(row)) for v in row]
        return [x / sum(weights) for x in weights]

    print("组内优势示例", advantages([0, 1, 0, 1]), "同分组", advantages([1, 1, 1, 1]))
    for _ in range(rounds):
        for state, row in enumerate(table):
            p = probs(row)
            group = rng.choices(range(3), weights=p, k=8)
            scores = [float(action == state) for action in group]
            adv = advantages(scores)
            # ∂ log π(a|s) / ∂ logit_j = 1[a=j] - π(j|s)
            for j in range(3):
                row[j] += 0.2 * mean(v * (float(a == j) - p[j]) for a, v in zip(group, adv))
    for label, row in zip(states, table):
        print(label, dict(zip(actions, [round(x, 3) for x in probs(row)])))
    return [probs(row) for row in table]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lab", nargs="?", choices=["all", "lora", "team", "rl"], default="all")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    for key, title, fn in [("lora", "低秩更新", low_rank), ("team", "角色交接模拟", handoff),
                           ("rl", "组内优势与策略更新", lambda: policy(args.seed))]:
        if args.lab in ("all", key):
            print("\n实验", title)
            fn()
