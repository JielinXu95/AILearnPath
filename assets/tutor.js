// Copyright 2026 Jielin Xu · SPDX-License-Identifier: Apache-2.0
'use strict';

// Never mix a connection with course state, URLs, logs, or exported records.
const Tutor = (() => {
  const services = {
    deepseek: ['DeepSeek', 'https://api.deepseek.com', 'deepseek-flash'],
    openai: ['OpenAI', 'https://api.openai.com/v1', 'gpt-4.1-mini'],
    ollama: ['本地模型 · Ollama', 'http://127.0.0.1:11434/v1', 'qwen3:4b'],
    custom: ['自定义兼容接口', '', ''],
  };
  const relay =
    document.querySelector('meta[name="local-tutor"]')?.content === 'enabled' &&
    location.hostname === '127.0.0.1';
  let session = null,
    pending = null;
  const cancel = () => {
    pending?.abort();
    pending = null;
  };
  const status = (text, error = false) => {
    const node = $('#aiStatus');
    if (!node) return;
    node.textContent = text;
    node.classList.toggle('error', error);
  };
  function endpoint(input, provider) {
    let url;
    try {
      url = new URL(input.trim());
    } catch {
      throw Error('请填写完整的接口地址。');
    }
    if (url.username || url.password || url.search || url.hash)
      throw Error('请使用不含账号、密码、查询参数和片段的接口地址。');
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      throw Error('远程接口必须使用 HTTPS。本机服务可使用 HTTP。');
    const base = url.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    if (provider !== 'custom' && base !== services[provider][1])
      throw Error('预设服务地址已锁定。请通过自定义兼容接口更换地址。');
    return base + '/chat/completions';
  }
  async function request(c, messages, signal) {
    const payload = { model: c.model, messages, stream: false };
    const headers = { 'Content-Type': 'application/json' };
    if (c.token) headers.Authorization = 'Bearer ' + c.token;
    const viaRelay = relay && c.provider !== 'custom';
    let response;
    try {
      response = await fetch(viaRelay ? '/tutor/' + c.provider : c.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal,
      });
    } catch (e) {
      if (signal.aborted) throw Error('请求已停止或超时。');
      throw Error('连接失败。请检查网络、接口地址和跨域权限。预设服务也可改用本机启动方式。');
    }
    if (!response.ok)
      throw Error(
        ({
          401: '认证失败，请检查密钥。',
          403: '访问被拒绝，请检查模型权限或服务端来源限制。',
          404: '找不到模型或接口路径，请核对名称和地址。',
          429: '请求过于频繁或额度不足，请稍后再试。',
          502: '无法连接上游服务，请确认网络或本地模型已经启动。',
        }[response.status] || '服务返回错误，请检查模型和参数。') +
          '（HTTP ' +
          response.status +
          '）',
      );
    const data = await response.json().catch(() => null);
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim())
      throw Error('未收到有效文本。请确认服务兼容 Chat Completions。');
    return answer.trim();
  }
  function run(button, c, messages, success) {
    if (pending) return;
    const ctl = new AbortController();
    pending = ctl;
    const timeout = setTimeout(() => ctl.abort(), 90000);
    button.disabled = true;
    $('#aiCancel').hidden = false;
    status('正在请求 ' + new URL(c.url).host + ' …');
    request(c, messages, ctl.signal)
      .then((answer) => {
        if (ctl === pending && !ctl.signal.aborted) success(answer);
      })
      .catch((err) => {
        if (ctl === pending) status(ctl.signal.aborted ? '请求已取消或超时。' : err.message, true);
      })
      .finally(() => {
        clearTimeout(timeout);
        if (ctl === pending) {
          pending = null;
          button.disabled = false;
          if ($('#aiCancel')) $('#aiCancel').hidden = true;
        }
      });
  }
  function bindCancel() {
    $('#aiCancel').onclick = () => pending?.abort();
  }
  function settings(next, lesson) {
    cancel();
    const id = session?.provider || 'deepseek';
    dialog(
      'AI 接口设置',
      '<p class="tutorInfo">' +
        (session
          ? '已连接 · ' + esc(session.model) + '。重新测试将替换当前连接。'
          : '尚未连接。先测试接口，再使用本课提问或练习反馈。') +
        '</p>' +
        '<form class="tutorForm" id="aiForm" autocomplete="off">' +
        '<label>服务商预设<select id="aiProvider">' +
        Object.entries(services)
          .map(([k, p]) => option(k, p[0], id === k))
          .join('') +
        '</select></label>' +
        '<label>接口地址<input required type="url" id="aiBase" placeholder="https://example.org/v1"></label>' +
        '<p class="tutorHint" id="aiRoute"></p>' +
        '<label>模型名称<input required id="aiModel" maxlength="150" placeholder="填写可调用的模型名称"></label>' +
        '<label>API Key<input id="aiSecret" type="password" autocomplete="off" spellcheck="false" maxlength="4096"></label>' +
        '<p class="tutorHint">仅在当前页面内存中使用。刷新或断开后清除。仅使用自己的限额或短期密钥，切勿输入共享主密钥。测试会发送一句问候，可能产生费用。</p>' +
        '<details class="tutorInfo"><summary>连接方式与隐私</summary><p>请先核对目标域名。使用自定义地址时，密钥会发给该地址的运营方。服务商可能记录请求。</p><p>浏览器直连需要服务商允许跨域。使用预设时，可下载完整项目，解压后在项目目录运行 <code>python tools/study.py</code>，打开终端显示的本机地址。自定义服务始终直连。</p></details>' +
        '<div id="aiStatus" class="tutorStatus" role="status"></div><div class="actions">' +
        '<button class="pri" id="aiTest" type="submit">测试并连接</button><button type="button" id="aiCancel" hidden>取消请求</button>' +
        (session ? '<button type="button" id="aiOff">断开并清除</button>' : '') +
        '</div></form>',
    );
    const form = $('#aiForm'),
      provider = $('#aiProvider'),
      base = $('#aiBase'),
      model = $('#aiModel'),
      key = $('#aiSecret');
    function preset(first) {
      const p = provider.value,
        custom = p === 'custom';
      base.readOnly = !custom;
      base.value = first && session ? session.url.replace(/\/chat\/completions$/, '') : services[p][1];
      model.value = first && session ? session.model : services[p][2];
      key.value = '';
      key.required = ['deepseek', 'openai'].includes(p);
      key.placeholder = key.required ? '请输入个人密钥' : '无认证服务可留空';
      $('#aiRoute').textContent =
        (relay && !custom ? '本机转发' : '浏览器直连') +
        ' · 自动补齐 /chat/completions' +
        (p === 'ollama' ? '，请填写本机已安装的模型。' : '。');
    }
    preset(true);
    provider.onchange = () => preset(false);
    base.addEventListener('input', () => {
      key.value = '';
    });
    form.addEventListener('input', () => {
      if (pending) {
        cancel();
        $('#aiTest').disabled = false;
        $('#aiCancel').hidden = true;
      }
      status('');
    });
    bindCancel();
    if ($('#aiOff'))
      $('#aiOff').onclick = () => {
        cancel();
        session = null;
        key.value = '';
        dg.close();
        chrome();
        refreshPanel();
        toast('已断开并清除本页密钥');
      };
    form.onsubmit = (e) => {
      e.preventDefault();
      try {
        const c = {
          provider: provider.value,
          url: endpoint(base.value, provider.value),
          model: model.value.trim(),
          token: key.value.trim(),
        };
        if (!c.model || (key.required && !c.token)) throw Error('请补全模型名称和密钥。');
        if (c.token && !/^[!-~]+$/.test(c.token)) throw Error('密钥含空格或无效字符。');
        const test = [{ role: 'user', content: '你好，请只回复 OK。' }];
        run($('#aiTest'), c, test, () => {
          key.value = '';
          session = c;
          chrome();
          refreshPanel();
          toast('接口连接成功');
          if (next === 'config') dg.close();
          else ask(next, lesson);
        });
      } catch (err) {
        status(err.message, true);
      }
    };
  }
  function refreshPanel() {
    const hint = $('.aiBox small');
    if (hint) hint.textContent = session ? '已连接 · ' + session.model : '选配功能 · 不影响离线学习';
  }
  function ask(mode, lesson) {
    const check = mode === 'feedback',
      c = session;
    const material = [lesson.title, lesson.goal, lesson.concept, ...lesson.tasks, lesson.check].join(
      '\n',
    );
    dialog(
      check ? '练习反馈' : '本课提问',
      '<p class="tutorInfo">' +
        esc(lesson.title) +
        ' · ' +
        esc(c.model) +
        '</p>' +
        '<details><summary>查看将发送的课程内容</summary><p class="reply">' +
        esc(material) +
        '</p></details>' +
        '<form id="aiQuestion" class="tutorForm"><label>' +
        (check ? '你的答案或实验结果' : '你的问题') +
        '<textarea required class="aiQuery" maxlength="5000" id="aiInput" placeholder="' +
        (check ? '粘贴脱敏后的答案，说明你卡在哪一步。' : '例如，能用一个小例子解释这个概念吗？') +
        '"></textarea></label>' +
        '<p class="tutorHint">发送至 ' +
        esc(new URL(c.url).host) +
        '。只发送本课材料和本次输入，不附带笔记、知识库或历史对话。请勿输入个人资料或密钥。</p>' +
        '<div class="actions"><button class="pri" type="submit" id="aiSend">' +
        (check ? '获取反馈' : '发送问题') +
        '</button><button id="aiCancel" hidden type="button">取消请求</button></div>' +
        '<p class="tutorStatus" id="aiStatus" role="status"></p><div class="reply" id="aiAnswer" aria-live="polite"></div></form>',
    );
    bindCancel();
    $('#aiInput').focus();
    $('#aiQuestion').onsubmit = (e) => {
      e.preventDefault();
      const text = $('#aiInput').value.trim();
      if (!text) return status('请先填写内容。', true);
      if (c.token && text.includes(c.token)) return status('请先移除输入中的密钥。', true);
      const instruction =
        '你是中文 AI 课程助教。围绕本课材料回答，用简短纯文本，说明不确定之处，不虚构运行结果。' +
        (check
          ? '依据验收标准，分别指出已做到的内容、缺失证据和一条可执行的改进建议，不代替教师评分。'
          : '先解释关键概念，再给一个小例子和一个自检问题。');
      run(
        $('#aiSend'),
        c,
        [
          { role: 'system', content: instruction },
          { role: 'user', content: '本课材料\n' + material + '\n学生输入\n' + text },
        ],
        (answer) => {
          $('#aiAnswer').textContent = answer;
          status('AI 回复仅供参考，请结合原始资料核对。');
          $('#aiAnswer').scrollIntoView({ block: 'nearest' });
        },
      );
    };
  }
  const modal = document.querySelector('#dlg');
  modal.addEventListener('close', () => {
    if (modal.open) return;
    cancel();
    if (modal.querySelector('.tutorForm')) modal.replaceChildren();
  });
  window.addEventListener('pagehide', () => {
    session = null;
    cancel();
    if (modal.querySelector('.tutorForm')) {
      modal.close();
      modal.replaceChildren();
    }
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      chrome();
      refreshPanel();
    }
  });
  return {
    connected: () => Boolean(session),
    model: () => session?.model || '',
    open(mode, lesson) {
      if (mode === 'config' || !session) settings(mode, lesson);
      else ask(mode, lesson);
    },
  };
})();
