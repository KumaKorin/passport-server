export interface DebugUiDefaults {
    passportUrl: string
    frontendUrl: string
    defaultRole: string
    infoEndpointDisplay: string
}

const escapeHtml = (input: string): string =>
    input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')

export const renderDebugUiHtml = (defaults: DebugUiDefaults): string => {
    const safeDefaultsJson = JSON.stringify(defaults).replace(/</g, '\\u003c')

    return `<!doctype html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Mock Verifier &amp; Info Debug Console</title>
    <style>
        :root {
            color-scheme: dark;
            --bg: #0f1117;
            --panel: #171a23;
            --border: #2a3040;
            --text: #e6ebf5;
            --muted: #93a0b8;
            --accent: #60a5fa;
            --accent-hover: #3b82f6;
            --ok: #34d399;
            --warn: #fbbf24;
            --err: #f87171;
            --input: #0c0e14;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            padding: 24px;
            font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: var(--bg);
            color: var(--text);
            line-height: 1.5;
        }
        .container { max-width: 1200px; margin: 0 auto; display: grid; gap: 20px; }
        header {
            display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;
            padding: 16px 20px; background: var(--panel); border: 1px solid var(--border); border-radius: 10px;
        }
        header h1 { margin: 0; font-size: 18px; }
        .sub { color: var(--muted); font-size: 13px; margin-top: 4px; }
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 20px; }
        .card {
            background: var(--panel); border: 1px solid var(--border); border-radius: 10px;
            padding: 18px 20px; display: flex; flex-direction: column; gap: 14px;
        }
        .card h2 { margin: 0; font-size: 15px; display: flex; justify-content: space-between; align-items: center; }
        .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .field { display: flex; flex-direction: column; gap: 5px; }
        .field.full { grid-column: 1 / -1; }
        label { font-size: 12px; color: var(--muted); }
        input[type="text"], input[type="number"], select, textarea {
            width: 100%; padding: 8px 10px; border-radius: 6px; border: 1px solid var(--border);
            background: var(--input); color: var(--text); font-size: 13px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        }
        .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
        .checkboxes { display: flex; gap: 16px; flex-wrap: wrap; font-size: 13px; }
        .checkboxes label { display: flex; align-items: center; gap: 6px; color: var(--text); cursor: pointer; }
        button {
            padding: 8px 14px; border-radius: 6px; border: 1px solid var(--border);
            background: #232938; color: var(--text); font-size: 13px; cursor: pointer;
        }
        button:hover { background: #2d3548; }
        button.primary { background: var(--accent); color: #09111f; border-color: transparent; font-weight: 600; }
        button.primary:hover { background: var(--accent-hover); }
        button.danger { border-color: #7f1d1d; color: var(--err); }
        button.sm { padding: 4px 10px; font-size: 12px; }
        pre {
            margin: 0; padding: 12px; background: var(--input); border: 1px solid var(--border);
            border-radius: 6px; overflow: auto; max-height: 280px; font-size: 12px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre-wrap; word-break: break-all;
        }
        .url-box { display: flex; gap: 8px; align-items: center; }
        .url-box input { flex: 1; }
        .badge {
            display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px;
            background: #232938; color: var(--muted);
        }
        .badge.ok { color: var(--ok); background: rgba(52, 211, 153, 0.12); }
        .badge.warn { color: var(--warn); background: rgba(251, 191, 36, 0.12); }
        .badge.err { color: var(--err); background: rgba(248, 113, 113, 0.12); }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--border); vertical-align: top; }
        th { color: var(--muted); font-weight: 500; }
        .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; word-break: break-all; }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <div>
                <h1>MIAOMC Mock Verifier &amp; Info Server</h1>
                <div class="sub">Info Callback Endpoint: <span class="mono">${escapeHtml(defaults.infoEndpointDisplay)}</span></div>
            </div>
            <div class="row">
                <label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text);">
                    <input type="checkbox" id="autoRefresh" checked /> 自动刷新 (2s)
                </label>
                <button id="refreshAllBtn" class="sm">刷新状态</button>
            </div>
        </header>

        <div class="grid">
            <section class="card">
                <h2>1. 生成假 Verifier 链接</h2>
                <div class="form-grid">
                    <div class="field">
                        <label for="playerName">player_name</label>
                        <input id="playerName" type="text" value="DebugPlayer" />
                    </div>
                    <div class="field">
                        <label for="action">action</label>
                        <select id="action">
                            <option value="login">login</option>
                            <option value="bind_player">bind_player</option>
                            <option value="reset_password">reset_password</option>
                            <option value="conflict">conflict</option>
                        </select>
                    </div>
                    <div class="field full">
                        <label for="playerUuid">player_uuid</label>
                        <div class="row">
                            <input id="playerUuid" type="text" style="flex:1" />
                            <button id="randUuidBtn" type="button">随机 UUID</button>
                        </div>
                    </div>
                    <div class="field">
                        <label for="role">模拟玩家组 (Info /group)</label>
                        <select id="role">
                            <option value="member">member</option>
                            <option value="moderator">moderator</option>
                            <option value="staff">staff</option>
                            <option value="owner">owner</option>
                        </select>
                    </div>
                    <div class="field">
                        <label for="ttlSec">有效期 TTL (秒)</label>
                        <input id="ttlSec" type="number" value="600" />
                    </div>
                    <div class="field full">
                        <label for="passportUrl">Passport Server Base URL</label>
                        <input id="passportUrl" type="text" />
                    </div>
                    <div class="field full">
                        <label for="frontendUrl">前端 Verifier 页面 URL (可选)</label>
                        <input id="frontendUrl" type="text" placeholder="http://localhost:5173/verifier" />
                    </div>
                    <div class="field full">
                        <div class="checkboxes">
                            <label><input type="checkbox" id="oneTime" /> 一次性 Token (one-time)</label>
                            <label><input type="checkbox" id="expired" /> 故意生成已过期数据</label>
                            <label><input type="checkbox" id="badHash" /> 故意破坏 Hash</label>
                        </div>
                    </div>
                </div>
                <div class="row">
                    <button id="generateBtn" class="primary" type="button">生成 Verifier 链接</button>
                    <button id="sendBtn" type="button" disabled>模拟客户端请求 Passport API</button>
                    <a id="openFrontendLink" href="#" target="_blank" rel="noreferrer" style="display:none;color:var(--accent);font-size:13px;">打开前端 Verifier 链接 ↗</a>
                </div>
                <div class="field">
                    <label>Passport API URL (GET /api/v1/verifier?...)</label>
                    <div class="url-box">
                        <input id="apiUrlOut" type="text" readonly />
                        <button class="sm" type="button" data-copy="apiUrlOut">复制</button>
                    </div>
                </div>
                <div class="field">
                    <label>Frontend Verifier URL</label>
                    <div class="url-box">
                        <input id="frontendUrlOut" type="text" readonly />
                        <button class="sm" type="button" data-copy="frontendUrlOut">复制</button>
                    </div>
                </div>
                <div class="field">
                    <label>生成详情 (Payload / Token / Hash)</label>
                    <pre id="genMetaOut">点击“生成 Verifier 链接”开始调试...</pre>
                </div>
            </section>

            <section class="card">
                <h2>2. 假 Verifier 客户端响应 <span id="sendStatusBadge" class="badge">等待请求</span></h2>
                <div class="field">
                    <label>Set-Cookie Headers</label>
                    <pre id="cookiesOut">(尚未发送请求)</pre>
                </div>
                <div class="field">
                    <label>Response Body</label>
                    <pre id="responseOut">(尚未发送请求)</pre>
                </div>
            </section>
        </div>

        <div class="grid">
            <section class="card">
                <h2>
                    3. 已注册 Token 列表
                    <button id="clearTokensBtn" class="sm danger" type="button">清空 Token</button>
                </h2>
                <div style="overflow:auto; max-height:260px;">
                    <table>
                        <thead>
                            <tr><th>token_uuid</th><th>玩家 / 动作</th><th>类型</th><th>已核销次数</th></tr>
                        </thead>
                        <tbody id="tokensTbody"></tbody>
                    </table>
                </div>
            </section>

            <section class="card">
                <h2>4. 最近 InfoClient 回调日志</h2>
                <div style="overflow:auto; max-height:260px;">
                    <table>
                        <thead>
                            <tr><th>时间</th><th>请求</th><th>状态</th><th>详情</th></tr>
                        </thead>
                        <tbody id="logsTbody"></tbody>
                    </table>
                </div>
            </section>
        </div>
    </div>

    <script>
        const DEFAULTS = ${safeDefaultsJson};

        const $ = (id) => document.getElementById(id);
        const genUuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
        }));

        const esc = (str) => String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

        $('playerUuid').value = genUuid();
        $('passportUrl').value = DEFAULTS.passportUrl || 'http://localhost:3000';
        $('frontendUrl').value = DEFAULTS.frontendUrl || '';
        $('role').value = DEFAULTS.defaultRole || 'member';

        $('randUuidBtn').addEventListener('click', () => {
            $('playerUuid').value = genUuid();
        });

        document.querySelectorAll('[data-copy]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const target = $(btn.getAttribute('data-copy'));
                if (!target || !target.value) return;
                await navigator.clipboard.writeText(target.value);
                const old = btn.textContent;
                btn.textContent = '已复制';
                setTimeout(() => { btn.textContent = old; }, 1200);
            });
        });

        async function refreshState() {
            try {
                const [tokensRes, logsRes] = await Promise.all([
                    fetch('/_debug/tokens'),
                    fetch('/_debug/logs')
                ]);
                const tokensData = await tokensRes.json();
                const logsData = await logsRes.json();

                const tokensBody = $('tokensTbody');
                if (!tokensData.tokens || tokensData.tokens.length === 0) {
                    tokensBody.innerHTML = '<tr><td colspan="4" style="color:var(--muted)">暂无注册 Token</td></tr>';
                } else {
                    tokensBody.innerHTML = tokensData.tokens.map((t) =>
                        '<tr>' +
                        '<td class="mono">' + esc(t.token_uuid) + '</td>' +
                        '<td>' + esc(t.playerName || '-') + ' / ' + esc(t.action || '-') + '</td>' +
                        '<td>' + (t.oneTime ? '一次性' : '可重复') + '</td>' +
                        '<td>' + esc(t.usedCount) + '</td>' +
                        '</tr>'
                    ).join('');
                }

                const logsBody = $('logsTbody');
                if (!logsData.logs || logsData.logs.length === 0) {
                    logsBody.innerHTML = '<tr><td colspan="4" style="color:var(--muted)">暂无回调日志</td></tr>';
                } else {
                    logsBody.innerHTML = logsData.logs.map((l) => {
                        const cls = l.status >= 400 ? 'err' : 'ok';
                        return '<tr>' +
                            '<td class="mono">' + esc(l.time) + '</td>' +
                            '<td class="mono">' + esc(l.method + ' ' + l.path) + '</td>' +
                            '<td><span class="badge ' + cls + '">' + esc(l.status) + '</span></td>' +
                            '<td>' + esc(l.detail) + '</td>' +
                            '</tr>';
                    }).join('');
                }
            } catch (e) {
                console.error(e);
            }
        }

        $('generateBtn').addEventListener('click', async () => {
            const body = {
                playerName: $('playerName').value.trim() || 'DebugPlayer',
                playerUuid: $('playerUuid').value.trim() || genUuid(),
                action: $('action').value,
                role: $('role').value,
                ttlSec: Number($('ttlSec').value) || 600,
                passportUrl: $('passportUrl').value.trim(),
                frontendUrl: $('frontendUrl').value.trim(),
                oneTime: $('oneTime').checked,
                expired: $('expired').checked,
                badHash: $('badHash').checked
            };

            const res = await fetch('/_debug/generate', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(body)
            });
            const data = await res.json();
            if (!res.ok) {
                $('genMetaOut').textContent = '生成失败: ' + JSON.stringify(data, null, 2);
                return;
            }

            $('apiUrlOut').value = data.apiUrl || '';
            $('frontendUrlOut').value = data.frontendUrl || '';
            $('sendBtn').disabled = !data.apiUrl;

            const linkEl = $('openFrontendLink');
            if (data.frontendUrl) {
                linkEl.href = data.frontendUrl;
                linkEl.style.display = 'inline';
            } else {
                linkEl.style.display = 'none';
            }

            $('genMetaOut').textContent = JSON.stringify({
                payload: data.payload,
                verifierToken: data.verifierToken,
                hash: data.hash,
                dataLength: data.data ? data.data.length : 0
            }, null, 2);

            await refreshState();
        });

        $('sendBtn').addEventListener('click', async () => {
            const apiUrl = $('apiUrlOut').value.trim();
            if (!apiUrl) return;
            const badge = $('sendStatusBadge');
            badge.className = 'badge warn';
            badge.textContent = '请求中...';

            const res = await fetch('/_debug/send', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ apiUrl })
            });
            const data = await res.json();
            if (!res.ok) {
                badge.className = 'badge err';
                badge.textContent = '请求失败';
                $('cookiesOut').textContent = '-';
                $('responseOut').textContent = JSON.stringify(data, null, 2);
                return;
            }

            badge.className = data.status >= 400 ? 'badge err' : 'badge ok';
            badge.textContent = 'HTTP ' + data.status + ' ' + (data.statusText || '');
            $('cookiesOut').textContent = (data.setCookies && data.setCookies.length)
                ? data.setCookies.join('\\n')
                : '(无 Set-Cookie)';
            $('responseOut').textContent = data.bodyJson
                ? JSON.stringify(data.bodyJson, null, 2)
                : (data.bodyText || '(空响应)');

            await refreshState();
        });

        $('clearTokensBtn').addEventListener('click', async () => {
            await fetch('/_debug/tokens', { method: 'DELETE' });
            await refreshState();
        });

        $('refreshAllBtn').addEventListener('click', refreshState);

        refreshState();
        setInterval(() => {
            if ($('autoRefresh').checked) refreshState();
        }, 2000);
    </script>
</body>
</html>`
}
