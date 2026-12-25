# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""Run from the repository root with python tools/test_course.py."""
import contextlib
import io
import json
import sys
import unittest
from urllib.parse import urlsplit

from build import ROOT, read, scripts

sys.path.insert(0, str(ROOT / "labs"))
import agent_labs
import agent_replay
import basics
import lora_demo
import mini_agent


class CourseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        text = read("data/course.js").strip().removeprefix("window.COURSE = ")
        cls.data = json.loads(text.removesuffix(";"))

    def test_lessons(self):
        course = self.data
        self.assertEqual(len(course["topics"]), 16)
        self.assertEqual(len(course["goals"]), 16)
        self.assertEqual(len(course["days"]), 64)
        self.assertEqual(len({d["title"] for d in course["days"]}), 64)
        for d in course["days"]:
            for key in ("title", "goal", "concept", "check", "refs"):
                self.assertTrue(d[key])
            self.assertEqual(len(d["tasks"]), 2)
            self.assertTrue(all(d["tasks"]))

    def test_lesson_plans(self):
        plans = self.data["days"]
        self.assertEqual({d["kind"] for d in plans}, {"理论学习", "实训", "理实一体"})
        for d in plans:
            steps = d["plan"]
            self.assertEqual(sum(n for _, n in steps), 45)
            self.assertTrue(all(label and type(n) is int and n > 0 for label, n in steps))
            self.assertLessEqual(sum(n for label, n in steps if "回顾" in label), 3)

    def test_resource_index(self):
        course = self.data
        usage = {key: [] for key in course["refs"]}
        for index, lesson in enumerate(course["days"]):
            for key, tip in lesson["refs"]:
                self.assertTrue(tip)
                usage[key].append(index)
        for case in course["cases"]:
            self.assertIn(case["idx"], range(64))
            usage[case["k"]].append(case["idx"])
        seen = set()
        for key, resource in course["refs"].items():
            self.assertTrue(usage[key])
            self.assertEqual(sorted(resource["uses"]), sorted(usage[key]))
            url = urlsplit(resource["url"])
            self.assertEqual(url.scheme, "https")
            self.assertTrue(url.hostname)
            self.assertNotIn(url.geturl().rstrip("/"), seen)
            seen.add(url.geturl().rstrip("/"))

    def test_lab_downloads(self):
        self.assertEqual(read("data/scripts.js"), scripts(), "Run python tools/build.py")

    def test_threshold_and_gradient(self):
        self.assertEqual(basics.confusion(0.6)["命中"], 1)
        self.assertEqual(basics.confusion(0.8)["漏报"], 1)
        self.assertEqual(basics.confusion(0.7)["误报"], 1)
        self.assertAlmostEqual(next(basics.train(1, 0.1, 1))[2], 0.16)

    def test_tools(self):
        for name, args in [("missing", {}), ("search", {"query": 42}),
                           ("read_note", {"note_id": "S9"})]:
            self.assertIn("error", mini_agent.execute(name, args))
        with contextlib.redirect_stdout(io.StringIO()):
            for q, limit, expected in [("如何去重", 6, "[S2]"), ("降序", 6, "[S3]"),
                                       ("去重", 1, "最大轮数"), ("气温", 6, "不足")]:
                self.assertIn(expected, mini_agent.run(q, mini_agent.scripted, limit))

    def test_traces(self):
        failures = [i for i, t in enumerate(agent_replay.CASES, 1) if agent_replay.grade(t)]
        self.assertEqual(failures, [2, 3, 6])
        self.assertEqual(list(agent_replay.budget_trace(170))[-1][1], "拦截")
        self.assertEqual(list(agent_replay.budget_trace(180))[-1][-1], 160)

    def test_simulation(self):
        self.assertEqual(agent_labs.advantages([2, 2, 2]), [0, 0, 0])
        with contextlib.redirect_stdout(io.StringIO()):
            losses = agent_labs.low_rank()
            self.assertLess(losses[-1], losses[0])
            self.assertEqual(len(agent_labs.handoff()), 2)
            for row in agent_labs.policy():
                self.assertAlmostEqual(sum(row), 1.0)
        self.assertEqual(len(lora_demo.dataset(None)), 4)


if __name__ == "__main__":
    unittest.main(verbosity=2)
