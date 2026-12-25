// Copyright 2026 Jielin Xu · SPDX-License-Identifier: Apache-2.0
'use strict';
const D = window.COURSE,
  { days, refs, topics, cases } = D,
  codes = window.LABS;
const $ = (s) => document.querySelector(s),
  all = (s) => Array.from(document.querySelectorAll(s));
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
const svg = {
  ai: 'M4 4h16v13H9l-5 4z M9 10.5h6 M12 7.5v6',
  config:
    'M3 6h6m4 0h8M3 12h11m4 0h3M3 18h3m4 0h11M13 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  course: 'M4 5h6l2 2 2-2h6v14h-6l-2 2-2-2H4z M12 7v13',
  cases: 'M3 5h7l2 3h9v12H3z M7 12h10 M7 16h6',
  library: 'M4 4v16M8 4v16M12 5l2 15M16 4l4 15',
  lab: 'M9 3h6M10 3v7l-6 10h16l-6-10V3M7 15h10',
  know: 'M4 4h16v16H4z M8 8h8M8 12h8M8 16h4',
  plus: 'M12 5v14M5 12h14',
  left: 'M14 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  check: 'M4 12l5 5L20 6',
  circle: 'M12 3a9 9 0 1 0 .01 0M8 12l3 3 5-6',
  search: 'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  backup: 'M4 14v6h16v-6M12 3v12M7 10l5 5 5-5',
  x: 'M6 6l12 12M18 6L6 18',
  out: 'M14 4h6v6M20 4L10 14M10 5H4v15h15v-6',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6z',
};
const ico = (k, w = 18) =>
  '<svg width="' +
  w +
  '" height="' +
  w +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  svg[k] +
  '"/></svg>';
const B = (act, label, cl = '', attrs = '') =>
  '<button type="button" class="' +
  cl +
  '" data-do="' +
  esc(act) +
  '" ' +
  attrs +
  '>' +
  label +
  '</button>';
const link = (url, name) =>
  '<a target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(name) + '</a>';

const wk = (i) => Math.floor(i / 4) + 1,
  when = (i) => '第 ' + wk(i) + ' 周 · 第 ' + ((i % 4) + 1) + ' 课时',
  fmt = (n) => String(n).padStart(2, '0');
const names = {
  course: '学习路径',
  cases: '案例选读',
  library: '资源库',
  lab: '实验室',
  know: '知识库',
};
const stage = ['基础与智能体', '工具与工作流', '训练、推理与检索', '服务与项目实战'];
let view = 'course',
  group = 0,
  filter = '',
  query = '',
  timer,
  labstep = 0,
  editID = '',
  imported = null;
const key = 'ailearnpath.course16.v1',
  dg = $('#dlg');
const empty = () => ({
  version: 1,
  done: [],
  day: 0,
  marks: {},
  notes: {},
  items: [],
  groups: [],
  removed: [],
  minutes: 45,
  course: 'AILearnPath-16',
});
let S = empty();
function warn(s) {
  $('#warning').hidden = false;
  $('#warning').textContent = s;
}
function toast(s) {
  clearTimeout(timer);
  $('#toast').textContent = s;
  timer = setTimeout(() => ($('#toast').textContent = ''), 2500);
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(S));
    return true;
  } catch {
    warn('本机存储不可用或空间不足。请导出 JSON 备份后再关闭页面。');
    return false;
  }
}
const validN = (n) => Number.isInteger(n) && n >= 0 && n < days.length;
function safeURL(s) {
  if (!s) return true;
  try {
    return /^https?:$/.test(new URL(s).protocol);
  } catch {
    return false;
  }
}
function validEntry(x) {
  return (
    x &&
    typeof x === 'object' &&
    ['title', 'url', 'body', 'group', 'id'].every((k) => typeof x[k] === 'string') &&
    x.title.trim() &&
    /^[a-zA-Z0-9_-]+$/.test(x.id) &&
    safeURL(x.url) &&
    Number.isInteger(x.week) &&
    x.week >= 0 &&
    x.week <= topics.length &&
    typeof x.done === 'boolean'
  );
}
function checkData(x) {
  if (
    !x ||
    x.course !== 'AILearnPath-16' ||
    ![40, 45, 50, 60].includes(x.minutes) ||
    x.version !== 1 ||
    !validN(x.day) ||
    !Array.isArray(x.done) ||
    !x.done.every(validN) ||
    !Array.isArray(x.groups) ||
    !x.groups.every((a) => typeof a === 'string' && a.trim()) ||
    !Array.isArray(x.items) ||
    !x.items.every(validEntry) ||
    !Array.isArray(x.removed) ||
    !x.removed.every(validEntry)
  )
    throw Error('备份格式或条目有误');
  for (const k of ['notes', 'marks'])
    if (
      !x[k] ||
      typeof x[k] !== 'object' ||
      Array.isArray(x[k]) ||
      !Object.entries(x[k]).every(
        ([n, v]) =>
          /^(0|[1-9]\d?)$/.test(n) &&
          validN(+n) &&
          (k === 'notes' ? typeof v === 'string' : Number.isInteger(v) && v >= 0 && v <= 3),
      )
    )
      throw Error('笔记或练习记录有误');
  if (new Set([...x.items, ...x.removed].map((a) => a.id)).size !== x.items.length + x.removed.length)
    throw Error('条目编号冲突');
  if (
    new Set(x.groups).size !== x.groups.length ||
    x.items.concat(x.removed).some((a) => !x.groups.includes(a.group))
  )
    throw Error('专题有误');
  // Accept earlier backups, retain learning data only and normalize the lesson length.
  const clean = empty();
  for (const field of ['day', 'marks', 'notes', 'items', 'groups', 'removed']) clean[field] = x[field];
  clean.done = [...new Set(x.done)];
  return clean;
}

try {
  const raw = localStorage.getItem(key);
  if (raw) S = checkData(JSON.parse(raw));
} catch {
  warn('当前浏览器未能读取学习记录。可使用备份恢复，或先导出本次记录。');
}
function jump(v, n = S.day) {
  view = v;
  S.day = n;
  group = Math.floor(n / 16);
  query = '';
  filter = '';
  $('#rail').classList.remove('open');
  if (dg.open) dg.close();
  save();
  render();
  window.scrollTo(0, 0);
}
function outline() {
  $('#outline').innerHTML = stage
    .map(
      (name, g) =>
        B(
          'stage:' + g,
          '<span>' + name + '</span>' + ico(group === g ? 'down' : 'right', 15),
          'part',
          'aria-expanded="' + (g === group) + '"',
        ) +
        (group === g
          ? topics
              .slice(g * 4, g * 4 + 4)
              .map((t, j) => {
                let w = g * 4 + j,
                  c = S.done.filter((n) => wk(n) === w + 1).length;
                return B(
                  'week:' + w,
                  '<span class="num">' +
                    fmt(w + 1) +
                    '</span><span>' +
                    t +
                    '</span>' +
                    (c === 4 ? ico('circle', 15) : c ? '<small>' + c + '/4</small>' : ''),
                  'wk ' + (view === 'course' && wk(S.day) === w + 1 ? 'sel' : ''),
                );
              })
              .join('')
          : ''),
    )
    .join('');
}
function chrome() {
  $('#nav').innerHTML = Object.entries(names)
    .map(([k, n]) =>
      B(
        k,
        ico(k) + n + (k === 'know' ? '<small class="end">' + S.items.length + '</small>' : ''),
        view === k ? 'sel' : '',
      ),
    )
    .join('');
  $('#nav').insertAdjacentHTML(
    'beforeend',
    B(
      'config',
      ico('config') +
        'AI 设置' +
        '<small class="end">' +
        (Tutor.connected() ? '已连接' : '未连接') +
        '</small>',
    ),
  );
  $('#bar').innerHTML =
    B('menu', ico('menu'), 'plain', 'id="menu" aria-label="打开目录"') +
    '<span id="crumb">' +
    names[view] +
    '</span>' +
    B(
      'search',
      ico('search') + '<span>搜索全部内容</span><kbd>Ctrl K</kbd>',
      'searchbtn',
      'aria-label="搜索"',
    ) +
    B('backup', ico('backup') + '<span>备份</span>', '', 'id="back" aria-label="数据备份"') +
    B('new', ico('plus', 16) + '新增知识', 'pri');
  outline();
  $('#progress').innerHTML =
    '<div class="row"><b>主线进度</b><b>' +
    Math.round((S.done.length / days.length) * 100) +
    '%</b></div><div class="meter"><i style="width:' +
    (S.done.length / days.length) * 100 +
    '%"></i></div><small>' +
    S.done.length +
    ' / 64 课时　·　共 16 周</small>';
}
const sel = (i, n) => ' aria-pressed="' + (i === n) + '"';
function render() {
  chrome();
  $('#app').innerHTML = view === 'course' ? course() : view === 'lab' ? lab() : catalog();
  if ($('#results')) results();
  if ($('#range')) threshold();
  if ($('#steps')) trace();
  document.title = (view === 'course' ? days[S.day].title : names[view]) + ' · AI 研习室';
}
function caseBlock(c, open = false) {
  return (
    '<details class="case" ' +
    (open ? 'open' : '') +
    '><summary>案例 · ' +
    c.title +
    '　' +
    c.minutes +
    ' 分钟</summary><small class="source">' +
    c.provider +
    '　' +
    (c.proof ? link(c.proof, c.date) : c.date) +
    '　课内选读</small><p>' +
    c.focus +
    '</p><p><b>练习　</b>' +
    c.lab +
    '</p><p><b>验收　</b>' +
    c.check +
    '</p><p class="sub">' +
    c.alt +
    '</p><p>' +
    link(refs[c.k].url, '打开官方案例 ↗') +
    ([21, 30].includes(c.idx) ? '　' + B('code:agent_replay.py', '查看实验脚本', 'plain') : '') +
    '</p></details>'
  );
}
function reading(k, t) {
  return (
    '<div class="linkrow">' +
    ico('out', 16) +
    '<div>' +
    link(refs[k].url, refs[k].title) +
    '<p>' +
    esc(t) +
    '</p></div></div>'
  );
}
function tasks(i) {
  return days[i].tasks
    .map(
      (t, j) =>
        '<label class="task"><input class="mark" type="checkbox" value="' +
        (1 << j) +
        '" ' +
        ((S.marks[i] || 0) & (1 << j) ? 'checked' : '') +
        '><span>' +
        esc(t) +
        '</span></label>',
    )
    .join('');
}
function course() {
  let i = S.day,
    w = wk(i) - 1,
    d = days[i],
    c = cases.find((x) => x.idx === i),
    done = S.done.includes(i),
    related = S.items.filter((x) => x.week === w + 1);
  let lesson =
    '<div class="sheet"><small>本课问题</small><h2>' +
    esc(d.goal) +
    '</h2><p class="concept">' +
    esc(d.concept) +
    '</p><h3>延伸阅读 · 按需选读</h3>' +
    d.refs.map(([k, t]) => reading(k, t)).join('') +
    (c ? caseBlock(c) : '');
  if (i === 0 || i === 1 || i === 3)
    lesson +=
      '<details class="demo" open><summary>随堂实验 · 调整分类阈值</summary><p class="sub">10 个模拟样本中仅 1 个是数字 3。拖动阈值，看模型何时会漏掉它。</p><input type="range" id="range" min="0" max="100" value="80" aria-label="分类阈值"><div id="metrics"></div></details>';
  if (i === 14 || i === 12) lesson += traceBox();
  lesson +=
    (d.kind === '理论学习' ? '<h3>随堂练习</h3>' : '<h3>动手实验</h3>') +
    tasks(i) +
    '<div class="pass"><b>验收标准</b>' +
    esc(d.check) +
    '</div>' +
    '</div>';
  let py =
    i < 8
      ? 'basics.py'
      : i < 12
        ? ''
        : i === 21 || i === 30
          ? 'agent_replay.py'
          : i === 31 || i === 34 || i === 37 || i === 38
            ? 'agent_labs.py'
            : i >= 32 && i <= 35
              ? 'lora_demo.py'
              : i < 32 || i >= 56 || i === 46
                ? 'mini_agent.py'
                : '';
  let aside =
    '<div class="aside"><section class="panel plan"><div class="period"><b>' +
    d.kind +
    '</b><strong>45 分钟</strong></div><div class="time">' +
    d.plan.map(([name, v]) => '<span>' + name + '</span><b>' + v + ' 分钟</b>').join('') +
    '</div><div class="row"><span>第 ' +
    (i + 1) +
    ' / 64 课时</span><span>每周 4 课时</span></div></section>';
  aside +=
    '<section class="panel aiBox"><div class="row"><b>AI 助教</b>' +
    B('config', ico('config', 15) + '接口设置', 'plain') +
    '</div><div class="aiButtons">' +
    B('ask', ico('ai', 16) + '本课提问') +
    B('feedback', '练习反馈') +
    '</div><small>' +
    (Tutor.connected() ? '已连接 · ' + esc(Tutor.model()) : '选配功能 · 不影响离线学习') +
    '</small></section>';
  aside +=
    '<section class="panel"><div class="row"><b>学习笔记</b><span id="saved" class="savebadge">本机自动保存</span></div><textarea id="note" class="note" aria-label="本课笔记" placeholder="记录实验结果、遇到的问题和下一步…">' +
    esc(S.notes[i]) +
    '</textarea><div class="row">' +
    B('notes', '全部笔记', 'plain') +
    B('fromNote', '存入知识库', 'plain') +
    '</div></section>';
  aside +=
    '<section class="panel"><h3>本周扩展</h3>' +
    (related.map((x) => B('read:' + x.id, esc(x.title), 'plain')).join('') ||
      '<p class="sub">可以补充相关教程、实验记录或待研究的问题。</p>') +
    B('newweek', ico('plus', 15) + '关联新知识', 'plain') +
    '</section>';
  aside +=
    '<section class="panel"><h3>实验工具</h3>' +
    (py ? B('code:' + py, py, 'plain') : '') +
    B('lab', '脚本、运行说明与结课项目', 'plain') +
    '</section></div>';
  return (
    '<div class="row intro"><div><span class="index">第 ' +
    (w + 1) +
    ' / 16 周　·　' +
    stage[Math.floor(w / 4)] +
    '</span><h1>' +
    topics[w] +
    '</h1><p>本周成果　' +
    D.goals[w] +
    '</p></div><div class="flex">' +
    B('print', ico('print'), '', 'aria-label="打印本课内容" title="打印本课内容"') +
    B('done', ico('check') + (done ? '已完成 · 撤销' : '完成本课学习'), done ? 'on' : 'pri') +
    '</div></div><div class="days">' +
    [0, 1, 2, 3]
      .map((j) => {
        let n = w * 4 + j;
        return B(
          'day:' + n,
          '<span>' +
            (S.done.includes(n) ? ico('circle', 15) : '') +
            '第 ' +
            (j + 1) +
            ' 课时' +
            ' · ' +
            days[n].kind +
            (cases.some((x) => x.idx === n) ? ' · 案例' : '') +
            '</span><b>' +
            days[n].title +
            '</b>',
          i === n ? 'sel' : '',
          sel(i, n),
        );
      })
      .join('') +
    '</div><div class="columns"><div>' +
    lesson +
    '<div class="row" style="margin-top:15px">' +
    B('prev', ico('left', 15) + '上一课', '', i ? '' : 'disabled') +
    B('next', i === days.length - 1 ? '查看结课项目' : '下一课' + ico('right', 15), 'pri') +
    '</div></div>' +
    aside +
    '</div>'
  );
}
function threshold() {
  let t = Number($('#range').value),
    hit = t <= 65 ? 1 : 0,
    fp = [2, 7, 10, 13, 20, 22, 27, 45, 72].filter((v) => v >= t).length;
  $('#metrics').innerHTML =
    '<div class="metrics"><b>阈值 ' +
    (t / 100).toFixed(2) +
    '</b><span>准确率 ' +
    (9 - fp + hit) * 10 +
    '%</span><span>召回率 ' +
    hit * 100 +
    '%</span></div><small>真正例 ' +
    hit +
    '　误报 ' +
    fp +
    '　漏报 ' +
    (1 - hit) +
    '　真负例 ' +
    (9 - fp) +
    '</small>';
}
const intro = (title, sub, actions = '') =>
  '<div class="intro row"><div><h1>' +
  esc(title) +
  '</h1><p>' +
  esc(sub) +
  '</p></div><div class="actions">' +
  actions +
  '</div></div>';
function traceBox() {
  return '<div class="demo"><h3>MySQL 助教 · 工具调用回放</h3><p>怎样筛选分组后合计金额超过 100 的类别？</p><div class="flex stepper" id="steps"></div><div class="labresult" id="result"></div><small>离线规则演示。用本地脚本观察真实 Python 函数的返回值。</small></div>';
}
function trace() {
  $('#steps').innerHTML = ['查目录', '读原文', '引用作答']
    .map((x, j) => B('step:' + j, j + 1 + ' ' + x, j === labstep ? 'on' : ''))
    .join('');
  $('#result').innerHTML = [
    '<b>search(query)</b><p>检索词命中“分组”和“合计”，返回目录编号 S1，标题为“分组后筛选”。</p>',
    '<b>read_note("S1")</b><p>程序核对工具与参数。讲义指出 WHERE 在分组前筛选行，HAVING 在分组后筛选组。正文进入消息列表。</p>',
    '<b>终止工具循环</b><p>[S1] 分组后用 HAVING 筛选。</p><pre>SELECT category, SUM(amount)\nFROM ledger GROUP BY category\nHAVING SUM(amount) &gt; 100;</pre>',
  ][labstep];
}
const scriptInfo = {
  'basics.py': [
    '阈值与梯度',
    'python basics.py',
    '无需安装第三方库。将终端输出与第 1 周的阈值滑块和第 2 周的手算结果逐项核对。',
  ],
  'mini_agent.py': [
    '手写 Agent 循环',
    'python mini_agent.py\npython mini_agent.py "如何去重？"\npython mini_agent.py --rounds 1',
    '先用规则策略观察工具请求和停止条件。真实模型须在本机运行 Ollama 并支持工具调用，命令为 python mini_agent.py --model 模型名。',
  ],
  'agent_labs.py': [
    '低秩更新、协作与策略',
    'python agent_labs.py lora\npython agent_labs.py team\npython agent_labs.py rl --seed 42',
    '全程为小规模数学或流程模拟。对照种子、初值与轮数，记录损失和角色交接。',
  ],
  'lora_demo.py': [
    '可选 LoRA 训练',
    'python lora_demo.py --check\npython lora_demo.py --steps 1\npython lora_demo.py --steps 12\npython lora_demo.py --data train.jsonl --steps 30',
    '第一条仅检查数据。可选训练需要 PyTorch、transformers、peft 和 accelerate，可选 CPU 或 CUDA，建议预留充足内存和磁盘空间，首次运行会下载基座权重。脚本每次从基座开始，默认四例用于确认参数更新。检查 lora_runs 下的适配器、metrics.json、训练设置与显存。',
  ],
  'agent_replay.py': [
    '错误回放与预算',
    'python agent_replay.py\npython agent_replay.py --budget 180',
    '六条公开开发样例中第 2、3、6 条有意失败。第一轮消耗 60 后，第二轮申请 120。对比总预算 170 和 180 下的差异。',
  ],
};
function scriptBody(k) {
  let [t, c, v] = scriptInfo[k];
  return (
    '<p>' +
    esc(v) +
    '</p><pre>' +
    esc(c) +
    '</pre><div class="actions">' +
    B('download:' + k, ico('backup') + '下载 ' + k, 'pri') +
    '</div><details><summary>阅读源码</summary><pre>' +
    esc(codes[k]) +
    '</pre></details>'
  );
}
function lab() {
  return (
    intro(
      '实验室',
      '可直接阅读源码，或下载脚本后在所在目录打开终端。使用 Python 3.11 或 3.12，部分系统的命令为 python3。',
    ) +
    '<section class="sheet"><h2>第一次运行</h2><p>先用 python --version 检查版本，再运行 basics.py。没有 Python 时可先用第 1 周的滑块和第 4 周的调用回放，再照源码手推。请在记录里注明模拟、手算或真实运行。</p><p>基础练习使用标准库。外部阅读需要联网。按需启用模型或训练时，请先确认下载大小、模型许可和服务费用。</p></section>' +
    Object.keys(scriptInfo)
      .map(
        (k) => '<section class="sheet"><h2>' + scriptInfo[k][0] + '</h2>' + scriptBody(k) + '</section>',
      )
      .join('') +
    '<section id="finalProject" class="sheet"><h2>结课项目 · 可追溯的讲义助手</h2><p>提交一份演示、一份运行说明、五道测试题的实际记录，以及尚未解决的问题。设计稿和可运行版本分开标注。</p><h3>建议评分 · 100 分</h3><ul><li>任务与证据 30 分。能找回原文、标明来源，在资料不足时说明缺口，各 10 分。</li><li>程序控制 25 分。工具参数校验 10 分，循环有上限 10 分，错误可追踪 5 分。</li><li>测试 25 分。五题各 5 分，每题保留预期、实际和偏差说明。</li><li>复现与表达 20 分。新目录可复现 10 分，能讲清一次失败和限制 10 分。</li></ul><p>纸面推演可提交设计证据，未运行的功能不计实测分。</p>' +
    B('day:56', '开始结课项目', 'pri') +
    '</section>'
  );
}
const option = (v, t, selected) =>
  '<option value="' + esc(v) + '" ' + (selected ? 'selected' : '') + '>' + esc(t) + '</option>';
const filterOpts = () =>
  view === 'know'
    ? S.groups.map((t, i) => option('g' + i, t, filter === 'g' + i)).join('') +
      option('todo', '未学完', filter === 'todo') +
      option('done', '已学完', filter === 'done') +
      option('bin', '回收站 (' + S.removed.length + ')', filter === 'bin')
    : stage.map((t, i) => option('s' + i, t, filter === 's' + i)).join('');
function catalog() {
  const top =
    view === 'library'
      ? intro(
          '资源库',
          Object.keys(refs).length + ' 个独立入口。每项标出使用它的课时，按主题或来源搜索。',
        )
      : view === 'cases'
        ? intro('案例选读', '10 个案例，每次选读约 8 分钟。可替代本课阅读，延伸实验按需完成。')
        : intro(
            '知识库',
            '自定义专题可以独立学习或关联主线。扩展进度 ' +
              S.items.filter((x) => x.done).length +
              ' / ' +
              S.items.length +
              '，单独统计。',
            B('group', '新建专题') + B('manage', '管理专题') + B('notes', '学习笔记'),
          );
  return (
    top +
    '<div class="filters"><input id="filterText" aria-label="筛选内容" placeholder="输入主题、关键词或网址" value="' +
    esc(query) +
    '"><select id="filter" aria-label="筛选分组"><option value="">' +
    (view === 'know' ? '全部专题' : '全部阶段') +
    '</option>' +
    filterOpts() +
    '</select>' +
    B('clear', '清除筛选') +
    '</div><div id="results"></div>'
  );
}
function findIn(values, q = query) {
  return values.join(' ').toLowerCase().includes(q.trim().toLowerCase());
}
function refDays(r) {
  return (
    '<div class="chips">' +
    r.uses.map((n) => B('day:' + n, when(n) + '　' + days[n].title)).join('') +
    '</div>'
  );
}
function results() {
  let arr = [],
    match = (i) => !filter || filter === 's' + Math.floor(i / 16);
  if (view === 'library')
    arr = Object.entries(refs)
      .filter(
        ([k, r]) =>
          r.uses.some(match) &&
          findIn([
            r.title,
            r.url,
            ...r.uses.map(
              (i) =>
                days[i].title +
                ' ' +
                topics[wk(i) - 1] +
                ' ' +
                (days[i].refs.find((x) => x[0] === k)?.[1] || ''),
            ),
          ]),
      )
      .map(
        ([k, r]) =>
          '<div class="item"><small>' +
          esc(new URL(r.url).hostname) +
          (r.case ? '　·　案例' : '') +
          '</small><h3>' +
          link(r.url, r.title) +
          ' ' +
          ico('out', 15) +
          '</h3>' +
          refDays(r) +
          '</div>',
      );
  if (view === 'cases')
    arr = cases
      .filter((c) => match(c.idx) && findIn(Object.values(c)))
      .map(
        (c) =>
          '<div class="item"><div class="row"><b>' +
          when(c.idx) +
          '</b>' +
          B('day:' + c.idx, '进入本课', 'plain') +
          '</div>' +
          caseBlock(c) +
          '</div>',
      );
  if (view === 'know') {
    const bin = filter === 'bin';
    arr = (bin ? S.removed : S.items)
      .filter(
        (x) =>
          (bin ||
            !filter ||
            (filter[0] === 'g'
              ? x.group === S.groups[+filter.slice(1)]
              : filter === 'done'
                ? x.done
                : !x.done)) &&
          findIn([x.title, x.group, x.body, x.url, x.week ? '第 ' + x.week + ' 周' : '独立']),
      )
      .map(
        (x) =>
          '<div class="item"><div class="row"><span class="tag">' +
          esc(x.group) +
          '</span><small>' +
          (x.week ? '第 ' + x.week + ' 周' : '独立学习') +
          '　·　' +
          (x.done ? '已学完' : '学习中') +
          '</small></div><h3>' +
          esc(x.title) +
          '</h3><p class="words">' +
          esc(x.body.slice(0, 150)) +
          (x.body.length > 150 ? '…' : '') +
          '</p><div class="actions">' +
          (bin
            ? B('restore:' + x.id, '还原') + B('purge:' + x.id, '永久删除', 'danger plain')
            : B('read:' + x.id, '打开') +
              B('edit:' + x.id, '编辑', 'plain') +
              B('finish:' + x.id, x.done ? '标为未完成' : '标为已学完', 'plain') +
              (x.url ? link(x.url, '访问链接 ↗') : '') +
              B('trash:' + x.id, '移入回收站', 'plain end')) +
          '</div></div>',
      );
  }
  $('#results').innerHTML =
    '<small>共 ' +
    arr.length +
    ' 项</small><div class="list" style="margin-top:9px">' +
    (arr.join('') ||
      '<div class="ghost">' +
        (view === 'know' && !query && filter !== 'bin'
          ? '可以从一条学习笔记、链接或计划开始。<p>' + B('new', '添加知识', 'pri') + '</p>'
          : '当前筛选条件下没有内容。') +
        '</div>') +
    '</div>';
}
function dialog(title, txt) {
  dg.innerHTML =
    '<div class="row" style="margin-bottom:14px"><h2>' +
    esc(title) +
    '</h2>' +
    B('close', ico('x'), 'plain', 'aria-label="关闭"') +
    '</div>' +
    txt;
  if (!dg.open) dg.showModal();
  dg.scrollTop = 0;
}
function modalError(msg) {
  $('#error').textContent = msg;
}
const errorNode = '<p id="error" role="alert" class="danger"></p>';
const entry = (id) => S.items.find((x) => x.id === id);
function editor(x, from = '') {
  editID = x?.id || '';
  let def =
      x?.group ||
      (filter.startsWith('g') ? S.groups[+filter.slice(1)] : '') ||
      (from === 'fromNote' ? '实验笔记' : '自主学习'),
    week = x?.week ?? (from ? wk(S.day) : 0);
  dialog(
    x ? '编辑知识' : '新增知识',
    '<form id="editForm"><label>标题<input required maxlength="120" id="title" value="' +
      esc(x?.title || (from === 'fromNote' ? days[S.day].title : '')) +
      '" placeholder="例如：检索失败时如何补查"></label><label>专题名称 · 可直接输入新专题<input id="groupName" list="groupOptions" required maxlength="60" value="' +
      esc(def) +
      '"></label><datalist id="groupOptions">' +
      S.groups.map((g) => option(g, g, false)).join('') +
      '</datalist><label>学习位置<select id="rel">' +
      option(0, '独立学习 · 不占主线课时', !week) +
      topics.map((t, i) => option(i + 1, '第 ' + (i + 1) + ' 周 · ' + t, week === i + 1)).join('') +
      '</select></label><label>资料链接（选填）<input id="url" type="url" placeholder="https://" value="' +
      esc(x?.url) +
      '"></label><label>知识内容、练习和验收方法<textarea id="body" placeholder="记下自己的理解或下一步任务">' +
      esc(x?.body ?? (from === 'fromNote' ? S.notes[S.day] : '')) +
      '</textarea></label>' +
      errorNode +
      '<div class="actions"><button class="pri" type="submit">保存知识</button>' +
      B('close', '取消') +
      '</div></form>',
  );
  $('#title').focus();
  $('#editForm').onsubmit = (e) => {
    e.preventDefault();
    const title = $('#title').value.trim(),
      group = $('#groupName').value.trim(),
      body = $('#body').value.trim(),
      url = $('#url').value.trim();
    if (!title || !group || (!url && !body)) return modalError('请填写标题、专题，以及链接或内容。');
    if (!safeURL(url)) return modalError('资料链接仅支持 http 和 https。');
    const norm = (s) => s.replace(/\/$/, '').toLowerCase();
    if (
      S.items.some(
        (a) =>
          a.id !== editID &&
          ((url && norm(a.url) === norm(url)) || (a.group === group && a.title === title)),
      )
    )
      return modalError('知识库中已有同一链接或同专题同名条目，请直接编辑。');
    let value = {
      id:
        editID ||
        globalThis.crypto?.randomUUID?.() ||
        Date.now() + '-' + Math.random().toString(36).slice(2),
      title,
      body,
      url,
      group,
      week: +$('#rel').value,
      done: x?.done || false,
    };
    if (!S.groups.includes(group)) S.groups.push(group);
    if (x) Object.assign(x, value);
    else S.items.unshift(value);
    dg.close();
    if (view === 'know') {
      filter = '';
      query = '';
    }
    let ok = save();
    render();
    toast(ok ? '已保存至知识库' : '仅本次打开有效，请导出备份');
  };
}
function showEntry(x) {
  if (!x) return;
  dialog(
    x.title,
    '<span class="tag">' +
      esc(x.group) +
      '</span><p class="words">' +
      esc(x.body) +
      '</p><p>' +
      (x.url ? link(x.url, x.url) : '') +
      '</p><div class="actions">' +
      B('edit:' + x.id, '编辑') +
      B('finish:' + x.id, x.done ? '标为未完成' : '标为已学完', 'pri') +
      (x.week ? B('week:' + (x.week - 1), '第 ' + x.week + ' 周') : '') +
      '</div>',
  );
}
function download(name, txt, type = 'text/plain') {
  const a = document.createElement('a'),
    u = URL.createObjectURL(new Blob([txt], { type: type + ';charset=utf-8' }));
  a.download = name;
  a.href = u;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
function backup() {
  dialog(
    '进度与知识备份',
    '<p>已完成 ' +
      S.done.length +
      ' 课时，保存了 ' +
      Object.values(S.notes).filter((x) => x.trim()).length +
      ' 篇课堂笔记和 ' +
      S.items.length +
      ' 条扩展知识。数据仅保存在当前浏览器。换设备、改路径或清理浏览器前请先导出。</p><div class="actions">' +
      B('export', '导出完整备份', 'pri') +
      B('markdown', '导出 Markdown 笔记') +
      B('print', '打印当前页') +
      B('printall', '打印 16 周课程') +
      '</div><hr><p><b>从 JSON 恢复</b></p><p class="sub">选择文件后会先显示摘要，确认恢复会用备份替换本机记录。恢复前建议先导出当前记录。</p><input type="file" accept=".json,application/json" id="restorefile"><div id="preview"></div>' +
      errorNode,
  );
  $('#restorefile').onchange = async (e) => {
    imported = null;
    $('#preview').innerHTML = '';
    modalError('');
    let f = e.target.files[0];
    if (!f) return;
    try {
      let s = checkData(JSON.parse(await f.text()));
      imported = s;
      $('#preview').innerHTML =
        '<p>备份包含 ' +
        s.done.length +
        ' 个已完成课时、' +
        Object.keys(s.notes).length +
        ' 条笔记、' +
        s.items.length +
        ' 条知识。</p>' +
        B('import', '确认恢复并替换当前记录', 'pri');
    } catch {
      modalError('无法识别备份，请使用本系统导出的 JSON 文件。');
    }
  };
}
function notes() {
  let n = days.flatMap((d, i) =>
    S.notes[i]?.trim()
      ? [
          B(
            'day:' + i,
            '<span><b>' +
              when(i) +
              '　' +
              d.title +
              '</b><br>' +
              esc(S.notes[i].slice(0, 100)) +
              '</span>',
            'result',
          ),
        ]
      : [],
  );
  dialog('课堂笔记', n.join('') || '<p>在课时的笔记框中输入内容，即可在这里查阅。</p>');
}
function search() {
  dialog(
    '搜索学习内容',
    '<input id="needle" type="search" placeholder="课程、案例、链接、笔记或自建专题" style="width:100%" aria-label="搜索内容"><div id="hits"></div>',
  );
  $('#needle').focus();
  $('#needle').oninput = () => {
    const q = $('#needle').value.trim(),
      hits = [];
    if (q) {
      days.forEach((d, i) => {
        if (
          findIn(
            [
              topics[wk(i) - 1],
              when(i),
              d.title,
              d.goal,
              d.concept,
              ...d.tasks,
              d.check,
              S.notes[i],
              ...d.refs.map((r) => r[1]),
            ],
            q,
          )
        )
          hits.push(B('day:' + i, when(i) + '　' + d.title, 'result'));
      });
      S.items.forEach((x) => {
        if (findIn([x.title, x.body, x.group, x.url], q))
          hits.push(B('read:' + x.id, '知识　' + esc(x.title), 'result'));
      });
      cases.forEach((c) => {
        if (findIn(Object.values(c), q)) hits.push(B('case:' + c.idx, '案例　' + c.title, 'result'));
      });
      Object.values(refs).forEach((r) => {
        if (findIn([r.title, r.url], q))
          hits.push('<div class="item">' + link(r.url, r.title) + '</div>');
      });
    }
    $('#hits').innerHTML = q ? '<small>' + hits.length + ' 条匹配</small>' + hits.join('') : '';
  };
}
function handle(code) {
  const [a, id] = code.split(':'),
    i = +id;
  if (['config', 'ask', 'feedback'].includes(a)) {
    $('#rail').classList.remove('open');
    return Tutor.open(a, days[S.day]);
  }
  if (Object.hasOwn(names, a)) return jump(a);
  if (a === 'day' || a === 'case') {
    jump('course', i);
    if (a === 'case' && $('.case')) {
      $('.case').open = true;
      $('.case').scrollIntoView({ block: 'center' });
    }
    return;
  }
  if (a === 'week') {
    const start = i * 4;
    return jump(
      'course',
      [start, start + 1, start + 2, start + 3].find((v) => !S.done.includes(v)) ?? start,
    );
  }
  if (a === 'stage') {
    group = group === i ? -1 : i;
    outline();
    return;
  }
  if (a === 'menu') return $('#rail').classList.toggle('open');
  if (a === 'prev' || a === 'next') {
    let n = S.day + (a === 'prev' ? -1 : 1);
    if (n === days.length) {
      jump('lab');
      $('#finalProject').scrollIntoView();
      return;
    }
    if (validN(n)) jump('course', n);
    return;
  }
  if (a === 'done') {
    let n = S.day,
      yes = S.done.includes(n);
    if (yes) S.done = S.done.filter((v) => v !== n);
    else S.done.push(n);
    save();
    render();
    toast(yes ? '已撤销完成标记' : '已记录本课进度');
    return;
  }
  if (a === 'step') {
    labstep = i;
    trace();
    return;
  }
  if (a === 'code' && Object.hasOwn(codes, id)) return dialog(id, scriptBody(id));
  if (a === 'download' && Object.hasOwn(codes, id)) return download(id, codes[id]);
  if (a === 'search') return search();
  if (a === 'close') return dg.close();
  if (a === 'printall') {
    dg.close();
    const list = document.createElement('div');
    list.id = 'printable';
    list.innerHTML = days
      .map((d, j) => {
        const c = cases.find((x) => x.idx === j);
        return (
          '<section class="printday"><small>' +
          when(j) +
          '　' +
          topics[wk(j) - 1] +
          '　·　' +
          d.kind +
          ' · 45 分钟 · Jielin Xu' +
          '</small><h2>' +
          d.title +
          '</h2><p>' +
          esc(d.goal) +
          '</p><p>' +
          esc(d.concept) +
          '</p><p>' +
          d.plan.map(([k, m]) => k + ' ' + m + ' 分钟').join('　') +
          '</p><h3>阅读与查阅</h3>' +
          d.refs.map(([k, t]) => reading(k, t)).join('') +
          (d.kind === '理论学习' ? '<h3>随堂练习</h3>' : '<h3>动手实验</h3>') +
          tasks(j) +
          '<div class="pass">' +
          esc(d.check) +
          '</div>' +
          (c ? caseBlock(c, true) : '') +
          '</section>'
        );
      })
      .join('');
    document.body.append(list);
    window.addEventListener('afterprint', () => list.remove(), { once: true });
    window.print();
    return;
  }
  if (a === 'print') {
    dg.close();
    return window.print();
  }
  if (a === 'new' || a === 'newweek' || a === 'fromNote') return editor(null, a === 'new' ? '' : a);
  if (a === 'notes') return notes();
  if (a === 'read') return showEntry(entry(id));
  if (a === 'edit') return editor(entry(id));
  if (a === 'manage') {
    dialog(
      '管理专题',
      S.groups.length
        ? S.groups
            .map(
              (g, j) =>
                '<div class="item row"><b class="words">' +
                esc(g) +
                '</b><span>' +
                S.items.filter((x) => x.group === g).length +
                ' 条知识</span><div class="actions">' +
                B('rename:' + j, '重命名') +
                (S.items.concat(S.removed).some((x) => x.group === g)
                  ? ''
                  : B('dropGroup:' + j, '删除空专题', 'plain danger')) +
                '</div></div>',
            )
            .join('')
        : '<p>先新建一个专题，或在新增知识时填写专题名称。</p>',
    );
    return;
  }
  if (
    a === 'dropGroup' &&
    S.groups[i] &&
    !S.items.concat(S.removed).some((x) => x.group === S.groups[i])
  ) {
    S.groups.splice(i, 1);
    filter = '';
    save();
    render();
    handle('manage');
    return;
  }
  if (a === 'rename' && S.groups[i]) {
    const g = S.groups[i];
    dialog(
      '重命名专题',
      '<form id="renameForm"><label>名称<input id="renameText" required maxlength="60" value="' +
        esc(g) +
        '"></label>' +
        errorNode +
        '<button class="pri" type="submit">确认修改</button></form>',
    );
    $('#renameForm').onsubmit = (e) => {
      e.preventDefault();
      const n = $('#renameText').value.trim();
      if (!n || (n !== g && S.groups.includes(n))) return modalError('请填写不重复的专题名。');
      S.groups[i] = n;
      for (const x of [...S.items, ...S.removed]) if (x.group === g) x.group = n;
      dg.close();
      save();
      render();
    };
    return;
  }
  if (a === 'group') {
    dialog(
      '新建专题',
      '<form id="groupForm"><label>专题名称<input required maxlength="60" id="gname" placeholder="例如：智能体部署或第 17 周自主学习"></label>' +
        errorNode +
        '<button class="pri" type="submit">创建专题</button></form>',
    );
    $('#gname').focus();
    $('#groupForm').onsubmit = (e) => {
      e.preventDefault();
      const v = $('#gname').value.trim();
      if (!v || S.groups.includes(v)) return modalError('请填写新的专题名称。');
      S.groups.push(v);
      filter = 'g' + (S.groups.length - 1);
      query = '';
      dg.close();
      save();
      render();
      toast('已创建专题，可添加任意数量的条目');
    };
    return;
  }
  if (a === 'clear') {
    filter = query = '';
    render();
    return;
  }
  if (['finish', 'trash', 'restore', 'purge'].includes(a)) {
    let x = entry(id),
      y = S.removed.find((q) => q.id === id);
    if (a === 'finish' && x) x.done = !x.done;
    if (a === 'trash' && x) {
      S.items = S.items.filter((z) => z !== x);
      S.removed.unshift(x);
      toast('已移至回收站，可还原');
    }
    if (a === 'restore' && y) {
      if (
        S.items.some((z) => (z.group === y.group && z.title === y.title) || (z.url && z.url === y.url))
      )
        return toast('已有同名或同链接条目，请先处理冲突');
      S.removed = S.removed.filter((z) => z !== y);
      S.items.unshift(y);
      filter = '';
      toast('已还原');
    }
    if (a === 'purge' && y) {
      if (!confirm('永久删除这条知识？删除后只能通过备份恢复。')) return;
      S.removed = S.removed.filter((z) => z !== y);
    }
    dg.close();
    save();
    render();
    return;
  }
  if (a === 'backup') return backup();
  if (a === 'export')
    return download(
      'AI研习室-' + new Date().toISOString().slice(0, 10) + '.json',
      JSON.stringify(S, null, 2),
      'application/json',
    );
  if (a === 'markdown')
    return download(
      'AI学习笔记.md',
      [
        '# 课堂笔记',
        ...days
          .map((d, n) =>
            S.notes[n]?.trim() ? '## ' + when(n) + ' ' + d.title + '\n\n' + S.notes[n] : '',
          )
          .filter(Boolean),
        '# 扩展专题',
        ...S.items.map((x) => '## ' + x.group + ' / ' + x.title + '\n\n' + x.url + '\n\n' + x.body),
      ].join('\n\n'),
      'text/markdown',
    );
  if (a === 'import' && imported) {
    let prior = S;
    S = imported;
    if (!save()) {
      S = prior;
      return modalError('存储空间不足，已取消恢复。');
    }
    imported = null;
    jump('course');
    toast('备份已恢复');
    return;
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do]');
  if (b) handle(b.dataset.do);
});
document.addEventListener('input', (e) => {
  let el = e.target;
  if (el.id === 'range') threshold();
  if (el.id === 'note') {
    if (el.value) S.notes[S.day] = el.value;
    else delete S.notes[S.day];
    $('#saved').textContent = save() ? '已保存' : '请导出备份';
  }
  if (el.id === 'filterText') {
    query = el.value;
    results();
  }
  if (el.classList.contains('mark')) {
    S.marks[S.day] = all('.mark:checked').reduce((s, x) => s + +x.value, 0);
    save();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'filter') {
    filter = e.target.value;
    results();
  }
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !dg.open) {
    e.preventDefault();
    search();
  }
  if (e.key === 'Escape') $('#rail').classList.remove('open');
});
function start() {
  group = Math.floor(S.day / 16);
  render();
}

window.addEventListener('beforeprint', () => {
  let n = $('#note');
  if (n && !$('#printNote')) {
    const el = document.createElement('div');
    el.id = 'printNote';
    el.textContent = n.value;
    n.after(el);
  }
});
window.addEventListener('afterprint', () => $('#printNote')?.remove());
window.addEventListener('hashchange', start);
start();
