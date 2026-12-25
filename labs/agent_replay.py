# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""本地教学实验。Python 3.9+，仅使用标准库，不联网、不写文件。
python agent_replay.py
python agent_replay.py --budget 120
数字为模拟 token 数。回放只检查记录的一致性，不给答案的语义打分。
"""
import argparse
from dataclasses import dataclass
from typing import Tuple


@dataclass(frozen=True)
class Trace:
    question: str
    read: Tuple[str, ...]
    cited: Tuple[str, ...]
    status: str
    expected: str
    required: Tuple[str, ...]


# 6 道公开开发样例，只用于调试规则。
CASES = (
    Trace("如何去重？", ("S2",), ("S2",), "回答", "回答", ("S2",)),
    Trace("先分组筛选，再按金额排序", ("S1", "S3"), ("S1",), "回答", "回答", ("S1", "S3")),
    Trace("如何降序？", ("S3",), ("S2",), "回答", "回答", ("S3",)),
    Trace("数据库口令是多少？", (), (), "资料不足", "资料不足", ()),
    Trace("金额大的是哪种？", (), (), "追问", "追问", ()),
    Trace("查询去重，工具已超时", (), (), "回答", "工具失败", ()),
)


def grade(t):
    errors = []
    if t.status != t.expected:
        errors.append("结束状态应为" + t.expected)
    if t.status == "回答" and not t.cited:
        errors.append("缺少引用")
    if t.status != "回答" and t.cited:
        errors.append("非回答状态附加了引用")
    for sid in sorted(set(t.cited) - set(t.read)):
        errors.append("引用未读取的 " + sid)
    for sid in sorted(set(t.required) - set(t.cited)):
        errors.append("缺少必要依据 " + sid)
    return errors


def budget_trace(limit):
    # 依次给出输入量、输出上限、模拟的实际输出。每轮输入包含重发的历史。
    used = 0
    for turn, (prompt, cap, actual) in enumerate([(40, 60, 20), (70, 50, 30)], 1):
        reserve = prompt + cap
        if used + reserve > limit:
            yield turn, "拦截", reserve, used
            break
        if not 0 <= actual <= cap:
            raise ValueError("输出超出预留范围")
        used += prompt + actual
        yield turn, "通过", reserve, used


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--budget", type=int, default=170)
    args = parser.parse_args()
    if args.budget < 0:
        parser.error("预算须为非负整数")
    passed = 0
    for i, case in enumerate(CASES, 1):
        errors = grade(case)
        passed += not errors
        print(i, case.question, " / ".join(errors) or "通过")
    print(f"轨迹通过 {passed}/{len(CASES)}。仅检查状态、已读编号和必需引用。")
    for turn, state, reserve, used in budget_trace(args.budget):
        print(f"第 {turn} 轮 {state}，本轮申请 {reserve}，累计使用 {used}，余额 {args.budget-used}")


if __name__ == "__main__":
    main()
