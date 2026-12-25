# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""第 1–2 周。用标准库复算页面中的分类阈值和梯度更新。"""

scores = [0.02, 0.07, 0.10, 0.13, 0.20, 0.22, 0.27, 0.45, 0.72, 0.65]
labels = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]


def confusion(threshold):
    counts = {"命中": 0, "误报": 0, "漏报": 0, "真负例": 0}
    for score, label in zip(scores, labels):
        if score >= threshold:
            name = "命中" if label else "误报"
        else:
            name = "漏报" if label else "真负例"
        counts[name] += 1
    return counts


def train(w, rate, steps):
    for step in range(1, steps + 1):
        gradient = 4 * (2 * w - 4)
        w -= rate * gradient
        yield step, w, (2 * w - 4) ** 2


if __name__ == "__main__":
    for threshold in (0.80, 0.70, 0.60):
        print(threshold, confusion(threshold))
    for start, rate in [(1, 0.1), (1, 0.5), (3, 0.1)]:
        print("起点", start, "学习率", rate)
        for step, w, loss in train(start, rate, 3):
            print(f"第 {step} 步  w={w:.4f}  损失={loss:.6f}")
