import { SlashCommand } from '../../../slash-commands/SlashCommand.js';
import { SlashCommandParser } from '../../../slash-commands/SlashCommandParser.js';

function getFloatingTitle() {
    let charName = '';
    try {
        const ctx = globalThis.SillyTavern?.getContext?.();
        if (typeof ctx?.name2 === 'string') charName = ctx.name2.trim();
    } catch {}
    if (!charName || charName === 'SillyTavern System') return '실리야 잠만기다려봐';
    const last = charName.charCodeAt(charName.length - 1);
    const hasBatchim = last >= 0xAC00 && last <= 0xD7A3 && (last - 0xAC00) % 28 !== 0;
    return `${charName}${hasBatchim ? '아' : '야'} 기다려봐, 좀!`;
}

function getPersonaInfo() {
    let name = '김챗시';
    let avatar = '';
    try {
        const ctx = globalThis.SillyTavern?.getContext?.();
        if (typeof ctx?.name1 === 'string' && ctx.name1.trim()) name = ctx.name1.trim();
        const rawAv = ctx?.user_avatar || ctx?.powerUserSettings?.default_persona;
        if (typeof rawAv === 'string' && rawAv.trim()) {
            const raw = rawAv.trim();
            avatar = raw.startsWith('http') || raw.startsWith('data:') || raw.startsWith('blob:')
                ? raw
                : raw.includes('/')
                    ? new URL(raw.startsWith('/') ? raw : `/${raw}`, location.origin).href
                    : new URL(`/User Avatars/${encodeURIComponent(raw)}`, location.origin).href;
        }
    } catch {}
    const domImg = document.querySelector(
        '#user_avatar_block img.avatar, #user_avatar_block img, .persona_container.selected img, .mes[is_user="true"] .avatar img, img[src*="User%20Avatars"], img[src*="User Avatars"]'
    );
    if (domImg?.src) avatar = domImg.src;
    return { name, avatar };
}

function getViewportBox() {
    const vv = window.visualViewport;
    return {
        vw: Math.floor(vv?.width || window.innerWidth || document.documentElement.clientWidth),
        vh: Math.floor(vv?.height || window.innerHeight || document.documentElement.clientHeight),
        ox: Math.floor(vv?.offsetLeft || 0),
        oy: Math.floor(vv?.offsetTop || 0),
    };
}

function clampPanelToViewport(overlay) {
    const panel = overlay?.querySelector('.st-mini-games-panel');
    if (!panel) return;
    const { vw, vh, ox, oy } = getViewportBox();
    const pad = 4;
    const rect = panel.getBoundingClientRect();
    if (vw < 100 || vh < 100 || rect.width < 10 || rect.height < 10) return;
    const maxW = Math.max(220, vw - pad * 2);
    const maxH = Math.max(280, vh - pad * 2);
    if (rect.width > maxW) panel.style.setProperty('width', `${maxW}px`, 'important');
    if (rect.height > maxH) panel.style.setProperty('height', `${maxH}px`, 'important');
    const r2 = panel.getBoundingClientRect();
    if (panel.style.transform === 'none') {
        const minL = ox + pad;
        const minT = oy + pad;
        const maxL = Math.max(minL, ox + vw - r2.width - pad);
        const maxT = Math.max(minT, oy + vh - r2.height - pad);
        panel.style.left = `${Math.min(maxL, Math.max(minL, r2.left))}px`;
        panel.style.top = `${Math.min(maxT, Math.max(minT, r2.top))}px`;
    }
}

function postHostState(overlay, type) {
    const frame = overlay?.querySelector('iframe');
    if (frame?.contentWindow) {
        frame.contentWindow.postMessage({ source: 'st-mini-games-host', type }, location.origin);
    }
}

function syncGameContext(overlay) {
    const titleEl = overlay.querySelector('.st-mini-games-title');
    if (titleEl) titleEl.textContent = getFloatingTitle();
    const frame = overlay.querySelector('iframe');
    if (frame?.contentWindow) {
        frame.contentWindow.postMessage({ source: 'st-mini-games-host', type: 'persona', ...getPersonaInfo() }, location.origin);
    }
}

function createOverlay() {
    let overlay = document.querySelector('#st-mini-games-overlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'st-mini-games-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'false');
    overlay.setAttribute('aria-label', '심심풀이');
    const panel = document.createElement('div');
    panel.className = 'st-mini-games-panel';
    const titlebar = document.createElement('div');
    titlebar.className = 'st-mini-games-titlebar';
    const titleText = document.createElement('span');
    titleText.className = 'st-mini-games-title';
    titleText.textContent = getFloatingTitle();
    const frame = document.createElement('iframe');
    frame.title = '심심풀이 미니게임';
    frame.allow = 'autoplay';
    const gameUrl = new URL('./game.html', import.meta.url);
    gameUrl.searchParams.set('v', '9.2.8');
    frame.src = gameUrl.href;
    frame.addEventListener('load', () => syncGameContext(overlay));
    const close = document.createElement('button');
    close.className = 'st-mini-games-close';
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', '게임 닫기');
    close.addEventListener('click', () => {
        postHostState(overlay, 'pause');
        overlay.classList.remove('active');
    });
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'st-mini-games-resize';
    resizeHandle.setAttribute('role', 'separator');
    resizeHandle.setAttribute('aria-label', '게임 창 크기 조절');
    titlebar.append(titleText, close);
    panel.append(titlebar, frame, resizeHandle);
    overlay.append(panel);
    let drag = null;
    titlebar.addEventListener('pointerdown', event => {
        if (event.target === close) return;
        const rect = panel.getBoundingClientRect();
        panel.style.transform = 'none';
        panel.style.left = `${rect.left}px`;
        panel.style.top = `${rect.top}px`;
        drag = { x: event.clientX - rect.left, y: event.clientY - rect.top };
        titlebar.setPointerCapture(event.pointerId);
    });
    titlebar.addEventListener('pointermove', event => {
        if (!drag) return;
        const maxX = Math.max(0, window.innerWidth - panel.offsetWidth);
        const maxY = Math.max(0, window.innerHeight - panel.offsetHeight);
        panel.style.left = `${Math.min(maxX, Math.max(0, event.clientX - drag.x))}px`;
        panel.style.top = `${Math.min(maxY, Math.max(0, event.clientY - drag.y))}px`;
    });
    titlebar.addEventListener('pointerup', () => { drag = null; });
    let resizing = null;
    resizeHandle.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        const rect = panel.getBoundingClientRect();
        panel.style.transform = 'none';
        panel.style.left = `${rect.left}px`;
        panel.style.top = `${rect.top}px`;
        resizing = { x: event.clientX, y: event.clientY, width: rect.width, height: rect.height, left: rect.left, top: rect.top, aspect: rect.width / Math.max(1, rect.height) };
        resizeHandle.setPointerCapture(event.pointerId);
    });
    resizeHandle.addEventListener('pointermove', event => {
        if (!resizing) return;
        const { vw, vh, ox, oy } = getViewportBox();
        const maxW = ox + vw - resizing.left - 4;
        const maxH = oy + vh - resizing.top - 4;
        const dx = event.clientX - resizing.x;
        const dy = event.clientY - resizing.y;
        let width = Math.abs(dx / resizing.width) >= Math.abs(dy / resizing.height)
            ? resizing.width + dx
            : (resizing.height + dy) * resizing.aspect;
        const minW = Math.min(200, maxW);
        width = Math.max(minW, Math.min(maxW, width));
        let height = width / resizing.aspect;
        if (height > maxH) {
            height = maxH;
            width = height * resizing.aspect;
        }
        panel.style.setProperty('width', `${width}px`, 'important');
        panel.style.setProperty('height', `${height}px`, 'important');
    });
    const stopResize = () => { resizing = null; };
    resizeHandle.addEventListener('pointerup', stopResize);
    resizeHandle.addEventListener('pointercancel', stopResize);
    const onWinResize = () => {
        if (overlay.classList.contains('active')) clampPanelToViewport(overlay);
    };
    window.addEventListener('resize', onWinResize);
    window.addEventListener('orientationchange', onWinResize);
    window.visualViewport?.addEventListener('resize', onWinResize);
    document.body.append(overlay);
    return overlay;
}

function openMiniGames() {
    // Let SillyTavern finish consuming the slash command before mounting the UI.
    window.setTimeout(() => {
        const overlay = createOverlay();
        syncGameContext(overlay);
        overlay.classList.add('active');
        window.requestAnimationFrame(() => clampPanelToViewport(overlay));
        postHostState(overlay, 'resume');
    }, 50);
    return '';
}

// Other extensions may open the game without depending on the wand menu DOM.
window.stMiniGamesOpen = openMiniGames;

function addWandMenuButton() {
    if (document.querySelector('#st-mini-games-wand')) return true;
    const menu = document.querySelector('#extensionsMenu');
    if (!menu) return false;

    const button = document.createElement('div');
    button.id = 'st-mini-games-wand';
    button.className = 'list-group-item flex-container flexGap5';
    button.setAttribute('role', 'button');
    button.setAttribute('tabindex', '0');
    button.setAttribute('title', '심심풀이 열기');

    const icon = document.createElement('div');
    icon.className = 'fa-solid fa-gamepad extensionsMenuExtensionButton';
    icon.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = '심심풀이';
    button.append(icon, label);

    const open = event => {
        event.preventDefault();
        event.stopPropagation();
        openMiniGames();
        document.querySelector('#extensionsMenuButton')?.click();
    };
    button.addEventListener('click', open);
    button.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') open(event);
    });
    menu.append(button);
    return true;
}

if (!addWandMenuButton()) {
    let attempts = 0;
    const wandTimer = window.setInterval(() => {
        attempts++;
        if (addWandMenuButton() || attempts >= 40) window.clearInterval(wandTimer);
    }, 250);
}

SlashCommandParser.addCommandObject(SlashCommand.fromProps({
    name: 'minigame',
    callback: openMiniGames,
    aliases: [],
    returns: 'void',
    helpString: '채팅을 변경하지 않고 심심풀이 미니게임 플로팅 창을 엽니다.',
    namedArgumentList: [],
    unnamedArgumentList: [],
}));
