// ==UserScript==
// @name         天府师大一中·校园论坛 功能合集
// @namespace    tfshiyi.combo
// @version      1.0.0
// @description  合并：消息推送入口 + 设置页安全问答 + 用户屏蔽管理
// @author       11451419198106767
// @match        https://tfshiyi.cn/*
// @match        http://tfshiyi.cn/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    /* ====================== 公共工具函数（三套脚本共用） ====================== */
    function ic(name, size) {
        try { return TF.ui.icon(name, size); } catch (e) { return ''; }
    }
    function toast(msg, type) {
        try { TF.ui.toast(msg, type || 'info'); } catch (e) { /* 忽略 */ }
    }
    function confirmBox(o) {
        if (TF.ui && TF.ui.modal && TF.ui.modal.confirm) return TF.ui.modal.confirm(o);
        return Promise.resolve(window.confirm(o.title + '\n' + (o.body || '')));
    }
    function me() {
        try { return TF.store.currentUser() || {}; } catch (e) { return {}; }
    }

    /* ====================== 模块1：消息推送（#/messages bbs‑head按钮 + #/push路由） ====================== */
    const SEND_ICON = '<svg class="icon" data-icon="send" viewBox="0 0 24 24" width="14" height="14" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false">' +
        '<path d="M20.6 3.4 3.6 10.2a.6.6 0 0 0 .04 1.13l6.7 2.33 2.33 6.7a.6.6 0 0 0 1.13.04L20.6 3.4Z"></path>' +
        '<path d="M20.6 3.4 10.34 13.66"></path></svg>';

    var MAX_RECIPIENTS = 50;
    var SEND_GAP = 500;
    var ROLE_LABEL = { student: '学生', mod: '版主', admin: '超管' };

    function recipients(target, role, username) {
        var self = me();
        var list = [];
        try {
            if (target === 'user') {
                var name = String(username || '').trim();
                if (!name) return [];
                var u = TF.store.findUserByUsername(name) || TF.store.getUser(name);
                if (u) list = [u];
            } else {
                var res = TF.store.listUsers({
                    role: target === 'role' ? (role || 'student') : '',
                    status: 'active',
                    size: 500,
                    page: 1
                }) || {};
                list = res.list || [];
            }
        } catch (e) { list = []; }
        list = list.filter(function (u) {
            return u && u.id !== undefined && u.id !== null && String(u.id) !== String(self.id || '');
        });
        return list.slice(0, MAX_RECIPIENTS);
    }
    function refreshEstimate(form) {
        if (!form) return;
        var est = form.querySelector('[data-push-est]');
        if (!est) return;
        var picked = form.querySelector('input[name="target"]:checked');
        var roleEl = form.querySelector('select[name="role"]');
        var userEl = form.querySelector('input[name="userId"]');
        var n = recipients(picked ? picked.value : 'all', roleEl ? roleEl.value : 'student', userEl ? userEl.value : '').length;
        est.textContent = String(n);
    }
    function formHTML() {
        var est = recipients('all', 'student', '').length;
        return '' +
            '<form class="form" data-action="push.send">' +
            '<div class="radiocards">' +
            '<label class="radiocard is-active">' +
            '<input type="radio" name="target" value="all" checked data-action-change="push.target">' +
            '<span class="radiocard__icon">' + ic('users', 16) + '</span>' +
            '<span><b>全体</b><i>所有没被封的成员</i></span>' +
            '</label>' +
            '<label class="radiocard">' +
            '<input type="radio" name="target" value="role" data-action-change="push.target">' +
            '<span class="radiocard__icon">' + ic('shield', 16) + '</span>' +
            '<span><b>按角色</b><i>只发学生或只发版主</i></span>' +
            '</label>' +
            '<label class="radiocard">' +
            '<input type="radio" name="target" value="user" data-action-change="push.target">' +
            '<span class="radiocard__icon">' + ic('user', 16) + '</span>' +
            '<span><b>某个人</b><i>只发给一个账号</i></span>' +
            '</label>' +
            '</div>' +
            '<div class="formgrid mt-3">' +
            '<div class="is-hidden" data-push-role>' +
            '<div class="field">' +
            '<label class="field__label" for="f-role">发给</label>' +
            '<select class="select" id="f-role" name="role" data-action-change="push.role">' +
            '<option value="student" selected>学生</option>' +
            '<option value="mod">版主</option>' +
            '<option value="admin">超管</option>' +
            '</select>' +
            '</div>' +
            '</div>' +
            '<div class="is-hidden" data-push-user>' +
            '<div class="field">' +
            '<label class="field__label" for="f-userId">用户名</label>' +
            '<span class="input-wrap">' +
            '<input class="input" type="text" id="f-userId" name="userId" placeholder="填对方登录用的用户名" value="" data-action-change="push.user">' +
            '</span>' +
            '<div class="field__hint">写错会发不出去</div>' +
            '</div>' +
            '</div>' +
            '</div>' +
            '<div class="mt-3">' +
            '<div class="field field--full">' +
            '<label class="field__label" for="f-title">标题<span class="req">*</span></label>' +
            '<span class="input-wrap">' +
            '<input class="input" type="text" id="f-title" name="title" placeholder="例如：周六运动会照常办" maxlength="30" required value="">' +
            '</span>' +
            '</div>' +
            '</div>' +
            '<div class="field field--full">' +
            '<label class="field__label" for="f-body">内容<span class="req">*</span></label>' +
            '<textarea class="textarea" id="f-body" name="body" placeholder="时间、地点、要带什么，说清楚" maxlength="300" required rows="5"></textarea>' +
            '</div>' +
            '<div class="cluster mt-3">' +
            '<span class="text-sm text-2">会发给 <b class="mono" data-push-est>' + est + '</b> 个人</span>' +
            '<span class="text-xs text-muted" data-push-progress></span>' +
            '<span class="spacer"></span>' +
            '<button type="submit" class="btn btn--primary btn--sm">' + ic('send', 13) + '<span>发出去</span></button>' +
            '<button type="reset" class="btn btn--ghost btn--sm">清空</button>' +
            '</div>' +
            '<p class="text-xs text-muted mt-2">按私信一条一条发，一次最多 ' + MAX_RECIPIENTS + ' 个人；发出后撤不回来。</p>' +
            '</form>';
    }
    function pushPageHTML() {
        return '' +
            '<div class="page" data-page="push">' +
            '<div class="bbs-head">' +
            '<div>' +
            '<div class="bbs-head__title">' + ic('send', 18) + '<span>消息推送</span></div>' +
            '<div class="bbs-head__desc">发给全体 / 某个角色 / 某个人；发出后撤不回</div>' +
            '</div>' +
            '<a class="btn btn--ghost" href="#/messages">' + ic('arrowLeft', 14) + '<span>回消息</span></a>' +
            '</div>' +
            '<div class="block block--box mt-4">' +
            '<div class="block__head"><h2 class="block__title">发通知</h2></div>' +
            '<div class="block__body">' + formHTML() + '</div>' +
            '</div>' +
            '</div>';
    }
    function onMessagesPage() {
        return /^#\/messages(\?|$)/.test(location.hash || '');
    }
    function injectPushEntry() {
        if (!onMessagesPage()) return;
        var head = document.querySelector('#page-host .page .bbs-head');
        if (!head || !head.querySelector) return;
        if (head.querySelector('[data-push-entry]')) return;
        var title = head.querySelector('.bbs-head__title');
        if (!title || String(title.textContent || '').indexOf('消息') < 0) return;
        var group = head.querySelector('.cluster');
        if (!group) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--ghost';
        btn.setAttribute('data-push-entry', '1');
        btn.setAttribute('data-action', 'push.open');
        btn.setAttribute('title', '消息推送');
        btn.innerHTML = SEND_ICON + '<span>消息推送</span>';
        group.insertBefore(btn, group.firstChild);
    }
    function sendAll(list, title, body, onTick) {
        var i = 0, ok = 0, fail = 0, streak = 0;
        return new Promise(function (resolve) {
            (function step() {
                if (i >= list.length) return resolve({ ok: ok, fail: fail });
                var u = list[i++];
                var r = null;
                try {
                    r = TF.store.sendMessage({
                        to: u.username || '',
                        toId: String(u.id),
                        title: title,
                        body: body
                    });
                } catch (e) {
                    r = { ok: false, error: '发送出错' };
                }
                if (r && r.ok === false) {
                    fail++; streak++;
                } else {
                    ok++; streak = 0;
                }
                if (onTick) onTick(ok + fail, list.length, ok, fail);
                if (streak >= 3) return resolve({ ok: ok, fail: fail, aborted: true });
                setTimeout(step, SEND_GAP);
            })();
        });
    }

    /* ====================== 模块2：安全问答卡片 #/settings ====================== */
    function hasSecurity(user) {
        user = user || me() || {};
        return !!(user.hasSecurity || String(user.securityQuestion || '').trim());
    }
    function secCardHTML() {
        var user = me() || {};
        var has = hasSecurity(user);
        var question = String(user.securityQuestion || '');
        var status = has
            ? (question ? '已设置，问题是「' + question + '」。想改就填新的，答案不会回显。' : '已设置。想改就填新的，答案不会回显。')
            : '还没设。设一个，忘了密码就能在登录页自己重置，不用等站长。';
        var qField = TF.ui.field({
            label: '问题', name: 'question', maxlength: 60, value: question,
            placeholder: '例如：我小学班主任姓什么'
        });
        var aField = TF.ui.field({
            label: '答案', name: 'answer', maxlength: 60,
            placeholder: '只有你自己知道的答案',
            hint: '答案区分大小写，忘了密码时靠它找回'
        });
        return '' +
            '<div class="settinggroup" data-sec-card>' +
            '<div class="settinggroup__head">' + ic('shield', 16) + '<span>安全问答</span></div>' +
            '<div class="settinggroup__body">' +
            '<div class="text-xs text-muted mb-3" data-sec-status>' + TF.util.esc(status) + '</div>' +
            '<form data-action="sec.save">' +
            qField +
            '<div class="mt-3">' + aField + '</div>' +
            '<div class="cluster gap-2 mt-4">' +
            '<button class="btn btn--primary" type="submit" data-sec-submit>' + (has ? '改安全问答' : '设置安全问答') + '</button>' +
            (has ? '<button class="btn btn--text" type="button" data-action="sec.clear">清除安全问答</button>' : '') +
            '</div>' +
            '</form>' +
            '</div>' +
            '</div>';
    }
    function paintState(has, question) {
        var card = document.querySelector('[data-sec-card]');
        if (!card) return;
        var status = card.querySelector('[data-sec-status]');
        if (status) {
            status.textContent = has
                ? (question ? '已设置，问题是「' + question + '」。想改就填新的，答案不会回显。' : '已设置。想改就填新的，答案不会回显。')
                : '还没设。设一个，忘了密码就能在登录页自己重置，不用等站长。';
        }
        var submit = card.querySelector('[data-sec-submit]');
        if (submit) submit.textContent = has ? '改安全问答' : '设置安全问答';
        var clear = card.querySelector('[data-action="sec.clear"]');
        var foot = card.querySelector('.cluster.gap-2');
        if (has && !clear && foot) {
            var b = document.createElement('button');
            b.type = 'button';
            b.className = 'btn btn--text';
            b.setAttribute('data-action', 'sec.clear');
            b.textContent = '清除安全问答';
            foot.appendChild(b);
        } else if (!has && clear && clear.parentNode) {
            clear.parentNode.removeChild(clear);
        }
    }
    function onSettingsPage() {
        return /^#\/settings(\?|$)/.test(location.hash || '');
    }
    function injectSecCard() {
        if (!onSettingsPage()) return;
        var page = document.querySelector('#page-host .page');
        if (!page) return;
        if (page.querySelector('[data-sec-card]')) return;
        var user = me();
        if (!user) return;
        var col = page.querySelector('.row .col.stack') || page.querySelector('.col.stack');
        var host = col || page;
        if (col) {
            col.insertAdjacentHTML('beforeend', secCardHTML());
        } else {
            host.insertAdjacentHTML('beforeend', '<div class="mt-4">' + secCardHTML() + '</div>');
        }
    }

    /* ====================== 模块3：用户屏蔽功能 ====================== */
    const STORAGE_KEY = "forum_block_users";
    let hideTimer = null;
    const HIDDEN_FLAG = "data-forum-blocked";
    const BTN_FLAG = "data-forum-block-btn";
    let blockPanel = null;
    let refreshListUI = null;

    function getBlockList() {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    }
    function saveBlockList(list) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }
    function isBlockedByRawText(rawText) {
        const t = rawText.trim();
        return getBlockList().some(blockName => t.includes(blockName));
    }
    function isNameBlocked(cleanName) {
        return getBlockList().includes(cleanName);
    }
    function toggleBlockUser(cleanName) {
        if (!cleanName.trim()) return;
        const list = getBlockList();
        const idx = list.indexOf(cleanName);
        if (idx >= 0) {
            list.splice(idx, 1);
        } else {
            list.push(cleanName);
        }
        saveBlockList(list);
        if(refreshListUI) refreshListUI();
        debounceFoldContent();
        refreshAllBlockBtnText();
    }
    function debounceFoldContent() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(foldBlockedContent, 80);
    }
    function foldBlockedContent() {
        const blockList = getBlockList();
        if (!blockList.length) return;
        document.querySelectorAll(`.commentitem.floor:not([${HIDDEN_FLAG}])`).forEach(el => {
            const nameLink = el.querySelector(".commentitem__head a[href*='/u/']");
            if (!nameLink) return;
            const rawName = nameLink.textContent;
            if (isBlockedByRawText(rawName)) {
                el.setAttribute(HIDDEN_FLAG, "1");
                const inner = el.innerHTML;
                el.innerHTML = `<div style="padding:8px;background:#f3f4f6;border-radius:6px;text-align:center;color:#666;cursor:pointer;" data-unfold>已屏蔽此用户</div>`;
                el.querySelector("[data-unfold]").onclick = () => { el.innerHTML = inner; el.removeAttribute(HIDDEN_FLAG); };
            }
        });
        document.querySelectorAll(`article.block--box:not([${HIDDEN_FLAG}])`).forEach(postBlock => {
            const nameLink = postBlock.querySelector(".listmeta a[href*='/u/']");
            if (!nameLink) return;
            const rawName = nameLink.textContent;
            if (isBlockedByRawText(rawName)) {
                postBlock.setAttribute(HIDDEN_FLAG, "1");
                const inner = postBlock.innerHTML;
                postBlock.innerHTML = `<div style="padding:12px;background:#f3f4f6;border-radius:6px;text-align:center;color:#666;cursor:pointer;" data-unfold>已屏蔽此用户</div>`;
                postBlock.querySelector("[data-unfold]").onclick = () => { postBlock.innerHTML = inner; postBlock.removeAttribute(HIDDEN_FLAG); };
            }
        });
        document.querySelectorAll(`.userchip, .noticerow:not([${HIDDEN_FLAG}])`).forEach(el => {
            const userLink = el.querySelector("a[href*='/u/']");
            if (!userLink) return;
            const rawName = userLink.textContent;
            if (isBlockedByRawText(rawName)) {
                el.setAttribute(HIDDEN_FLAG, "1");
                const inner = el.innerHTML;
                el.innerHTML = `<div style="padding:8px;background:#f3f4f6;border-radius:6px;text-align:center;color:#666;cursor:pointer;" data-unfold>已屏蔽此用户</div>`;
                el.querySelector("[data-unfold]").onclick = () => { el.innerHTML = inner; el.removeAttribute(HIDDEN_FLAG); };
            }
        });
    }
    function getCleanUserName(linkOrEl) {
        const avatarEl = linkOrEl.querySelector?.(".avatar");
        if (avatarEl && avatarEl.title?.trim()) return avatarEl.title.trim();
        const titleEl = document.querySelector(".bbs-head__title");
        if (titleEl?.textContent?.trim()) return titleEl.textContent.trim().replace(/\s+/g, " ").trim();
        return linkOrEl.textContent.trim();
    }
    function addBlockButton() {
        const allowedSelectors = [".commentitem__head a[href*='/u/']"];
        const nameLinks = document.querySelectorAll(allowedSelectors.join(","));
        nameLinks.forEach(link => {
            if (link.hasAttribute(BTN_FLAG)) return;
            const cleanName = getCleanUserName(link);
            if (!cleanName) return;
            link.setAttribute(BTN_FLAG, "1");
            const btn = document.createElement("button");
            btn.style.cssText = `margin-left:6px;font-size:12px;padding:1px 4px;border:none;border-radius:3px;cursor:pointer;background:#ef4444;color:white;`;
            btn.dataset.user = cleanName;
            btn.textContent = isNameBlocked(cleanName) ? "取消屏蔽" : "屏蔽";
            btn.title = `用户：${cleanName}`;
            btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); toggleBlockUser(cleanName); };
            link.after(btn);
        });
    }
    function addProfileBlockBtn() {
        const bbsHead = document.querySelector(".bbs-head");
        if (!bbsHead) return;
        if (bbsHead.querySelector("[data-profile-block-btn]")) return;
        const btnWrap = bbsHead.querySelector(".cluster.gap-2");
        if (!btnWrap) return;
        const cleanName = getCleanUserName(bbsHead);
        if (!cleanName) return;
        const blockBtn = document.createElement("button");
        blockBtn.className = "btn btn--ghost";
        blockBtn.setAttribute("data-profile-block-btn", "1");
        blockBtn.innerHTML = `
            <svg class="icon" data-icon="eye-off" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"></path>
                <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path>
                <path d="M6.61 6.61A13.52 13.52 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path>
                <line x1="2" y1="2" x2="22" y2="22"></line>
            </svg>
            <span>${isNameBlocked(cleanName) ? "取消屏蔽" : "屏蔽"}</span>
        `;
        blockBtn.onclick = () => toggleBlockUser(cleanName);
        btnWrap.appendChild(blockBtn);
    }
    function refreshAllBlockBtnText() {
        document.querySelectorAll(`button[data-user], button[data-profile-block-btn]`).forEach(btn => {
            const u = btn.dataset.user || getCleanUserName(document.querySelector(".bbs-head"));
            if (!u) return;
            btn.querySelector("span").textContent = isNameBlocked(u) ? "取消屏蔽" : "屏蔽";
        });
    }
    function renderBlockPanel() {
        if (document.getElementById("blockUserPanel")) return;
        blockPanel = document.createElement("div");
        blockPanel.id = "blockUserPanel";
        blockPanel.style.cssText = `position: fixed;right: 12px;top: 12px;z-index: 999999;background: #fff;border: 1px solid #cbd5e1;padding: 10px;width: 230px;font-size: 14px;border-radius: 8px;box-shadow: rgba(0,0,0,0.15) 0 3px 10px;display: none;`;
        blockPanel.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span style="font-weight:bold;">屏蔽用户管理</span>
                <button id="closePanelBtn" style="border:none;background:#eee;padding:2px 5px;border-radius:4px;cursor:pointer;">关闭</button>
            </div>
            <div>
                <input id="blockNameInput" placeholder="输入用户名添加屏蔽" style="width:100%;box-sizing:border-box;padding:5px;">
                <button id="addBlockBtn" style="margin:5px 0;width:100%;padding:5px;cursor:pointer;">添加屏蔽</button>
                <button id="clearAllBtn" style="margin:0 0 5px;width:100%;padding:5px;background:#fee2e2;color:#dc2626;border:none;border-radius:4px;cursor:pointer;">清空全部</button>
                <div id="blockListWrap" style="max-height:160px;overflow-y:auto;margin-top:6px;"></div>
            </div>
        `;
        document.body.appendChild(blockPanel);
        const input = document.getElementById("blockNameInput");
        const addBtn = document.getElementById("addBlockBtn");
        const clearBtn = document.getElementById("clearAllBtn");
        const closeBtn = document.getElementById("closePanelBtn");
        const listWrap = document.getElementById("blockListWrap");
        closeBtn.onclick = () => { blockPanel.style.display = "none"; };
        refreshListUI = function () {
            const list = getBlockList();
            listWrap.innerHTML = "";
            list.forEach((name, idx) => {
                const row = document.createElement("div");
                row.style.cssText = "display:flex;justify-content:space-between;padding:3px 0;";
                row.innerHTML = `<span>${name}</span><button data-idx="${idx}" style="border:none;background:transparent;color:red;cursor:pointer;">删除</button>`;
                listWrap.appendChild(row);
            });
        };
        addBtn.onclick = () => {
            const name = input.value.trim();
            if (!name) return;
            toggleBlockUser(name);
            input.value = "";
        };
        clearBtn.onclick = () => {
            if (confirm("确定清空全部屏蔽用户？")) {
                saveBlockList([]);
                refreshListUI();
                debounceFoldContent();
                refreshAllBlockBtnText();
            }
        };
        listWrap.addEventListener("click", e => {
            if (e.target.tagName === "BUTTON") {
                const idx = Number(e.target.dataset.idx);
                const list = getBlockList();
                const userName = list[idx];
                toggleBlockUser(userName);
            }
        });
        refreshListUI();
    }
    function injectBlockMenuItem() {
        const panel = document.querySelector(".usermenu__panel");
        if (!panel) return;
        if (panel.querySelector(".usermenu__item[data-block-menu]")) return;
        const settingItem = panel.querySelector('a[href="#/settings"]');
        if (!settingItem) return;
        const menuItem = document.createElement("a");
        menuItem.className = "usermenu__item";
        menuItem.setAttribute("data-block-menu", "1");
        menuItem.innerHTML = `
            <svg class="icon" data-icon="eye-off" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
                <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"></path>
                <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"></path>
                <path d="M6.61 6.61A13.52 13.52 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"></path>
                <line x1="2" y1="2" x2="22" y2="22"></line>
            </svg>
            <span>屏蔽管理</span>
        `;
        menuItem.href = "javascript:void(0);";
        menuItem.onclick = () => {
            if (!blockPanel) renderBlockPanel();
            blockPanel.style.display = blockPanel.style.display === "block" ? "none" : "block";
        };
        settingItem.after(menuItem);
    }

    /* ====================== TF.app 全部事件注册（合并三套脚本动作） ====================== */
    function registerActions() {
        /* ---- 消息推送 push.* ---- */
        TF.app.register('/push', function () {
            return { title: '消息推送', html: pushPageHTML() };
        });
        TF.app.on('push.open', function () { TF.app.go('/push'); });
        TF.app.on('push.target', function (ctx) {
            var form = ctx.form;
            if (!form) return;
            var v = ctx.el.value;
            var roleBox = form.querySelector('[data-push-role]');
            var userBox = form.querySelector('[data-push-user]');
            if (roleBox) roleBox.classList.toggle('is-hidden', v !== 'role');
            if (userBox) userBox.classList.toggle('is-hidden', v !== 'user');
            refreshEstimate(form);
        });
        TF.app.on('push.role', function (ctx) { refreshEstimate(ctx.form); });
        TF.app.on('push.user', function (ctx) { refreshEstimate(ctx.form); });
        TF.app.on('push.send', function (ctx) {
            var form = ctx.form;
            var v = ctx.values() || {};
            var target = v.target || 'all';
            var title = String(v.title || '').trim();
            var body = String(v.body || '').trim();
            if (title.length < 2) { toast('标题太短', 'error'); return; }
            if (body.length < 2) { toast('内容太短', 'error'); return; }
            if (target === 'user' && !String(v.userId || '').trim()) { toast('填一下用户名', 'error'); return; }
            var list = recipients(target, v.role, v.userId);
            if (!list.length) { toast(target === 'user' ? '查不到这个用户名' : '没有可以发的对象', 'error'); return; }
            var who = target === 'role' ? (ROLE_LABEL[v.role] || '学生') : (target === 'user' ? String(v.userId || '').trim() : '全体成员');
            confirmBox({
                title: '发给' + who + '（' + list.length + ' 人）？',
                body: '标题：' + title + '；一人一条私信，发出后撤不回来',
                okText: '发出去'
            }).then(function (ok) {
                if (!ok) return;
                var submit = form.querySelector('button[type="submit"]');
                var prog = form.querySelector('[data-push-progress]');
                if (submit) submit.disabled = true;
                if (prog) prog.textContent = '正在发 0/' + list.length + '…';
                sendAll(list, title, body, function (done, total, good, bad) {
                    if (prog) prog.textContent = '正在发 ' + done + '/' + total + '…';
                }).then(function (res) {
                    if (submit) submit.disabled = false;
                    if (prog) prog.textContent = '';
                    if (!res.ok && !res.fail) { toast('一条都没发出去，看一眼是不是掉线了', 'error'); return; }
                    toast('发给 ' + res.ok + ' 个人了' + (res.fail ? '，' + res.fail + ' 个没发出去' : ''), res.fail ? 'warn' : 'success');
                    try { form.reset(); } catch (e) { }
                    refreshEstimate(form);
                });
            });
        });

        /* ---- 安全问答 sec.* ---- */
        TF.app.on('sec.save', function (ctx) {
            var v = ctx.values() || {};
            var q = String(v.question || '').trim();
            var a = String(v.answer || '').trim();
            if (q.length < 2) { toast('问题写清楚一点（至少 2 个字）', 'error'); return; }
            if (!a) { toast('答案填一下（忘了密码时靠它找回）', 'error'); return; }
            var res = TF.store.setSecurityQuestion(q, a);
            if (!res || !res.ok) { toast((res && res.error) || '没存上，再试一次', 'error'); return; }
            toast('安全问答设好了，忘了密码可以自己重置', 'success');
            paintState(true, q);
            var form = ctx.form;
            if (form) {
                var ans = form.querySelector('input[name="answer"]');
                if (ans) ans.value = '';
            }
        });
        TF.app.on('sec.clear', function () {
            confirmBox({
                title: '清除安全问答？',
                body: '清除之后，忘了密码就只能找站长帮你重置了',
                okText: '清除',
                danger: true
            }).then(function (ok) {
                if (!ok) return;
                var res = TF.store.setSecurityQuestion('', '');
                if (!res || !res.ok) { toast((res && res.error) || '没成功，再试一次', 'error'); return; }
                toast('安全问答已经清掉了', 'success');
                paintState(false);
                var card = document.querySelector('[data-sec-card]');
                if (card) {
                    var q = card.querySelector('input[name="question"]');
                    var a = card.querySelector('input[name="answer"]');
                    if (q) q.value = '';
                    if (a) a.value = '';
                }
            });
        });
    }

    /* ====================== 统一调度：MutationObserver + hashchange + schedule ====================== */
    let globalTimer = null;
    function globalSchedule() {
        if (globalTimer) return;
        globalTimer = setTimeout(function () {
            globalTimer = null;
            try {
                injectPushEntry();
                injectSecCard();
                injectBlockMenuItem();
                addBlockButton();
                addProfileBlockBtn();
                debounceFoldContent();
            } catch (e) { }
        }, 50);
    }

    const root = document.getElementById('app') || document.body;
    const globalObserver = new MutationObserver(() => globalSchedule());

    /* ====================== Boot 等待 TF 环境就绪 ====================== */
    var tries = 0;
    function boot() {
        if (!(window.TF && TF.app && typeof TF.app.register === 'function' && TF.store && TF.ui && TF.util)) {
            if (++tries < 100) setTimeout(boot, 100);
            return;
        }
        registerActions();

        globalObserver.observe(root, { childList: true, subtree: true });
        window.addEventListener('hashchange', globalSchedule, false);

        renderBlockPanel();
        globalSchedule();

        if (location.hash === '#/push' && TF.app.refresh) TF.app.refresh();
    }
    boot();
})();
