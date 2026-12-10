export const MINI_ORCA_TOAST_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: transparent; overflow: hidden; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; user-select: none; }
  .dock { position: fixed; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; gap: 8px; padding: 8px; pointer-events: none; }
  .toast { position: relative; pointer-events: auto; overflow: hidden; border-radius: 10px; border: 1px solid rgba(125,211,252,.36); background: linear-gradient(145deg, rgba(11,27,48,.96) 0%, rgba(8,17,32,.98) 100%); box-shadow: 0 10px 26px rgba(0,0,0,.48), 0 0 0 1px rgba(255,255,255,.04) inset; padding: 10px 10px 12px 10px; display: flex; align-items: center; gap: 10px; cursor: pointer; will-change: transform, opacity; }
  .toast:hover { border-color: rgba(125,211,252,.65); }
  .toast[data-variant="nudge"] { border-color: rgba(251,191,36,.52); background: linear-gradient(145deg, rgba(32,24,12,.96) 0%, rgba(14,16,26,.98) 100%); }
  .toast[data-variant="surf"] { border-color: rgba(34,211,238,.52); background: linear-gradient(145deg, rgba(10,38,56,.96) 0%, rgba(7,20,36,.98) 100%); }

  .toast.anim-splash { animation: splash-in 380ms cubic-bezier(.22,1.28,.36,1) forwards; }
  .toast.anim-splash.leaving { animation: splash-out 240ms ease-in forwards; }
  .toast.anim-nudge { animation: nudge-in 420ms cubic-bezier(.34,1.56,.64,1) forwards; }
  .toast.anim-nudge.leaving { animation: nudge-out 220ms ease-in forwards; }
  .toast.anim-surf { animation: surf-in 440ms cubic-bezier(.16,1,.3,1) forwards; }
  .toast.anim-surf.leaving { animation: surf-out 260ms ease-in forwards; }

  @keyframes splash-in { 0% { opacity: 0; transform: translateX(42px) translateY(6px) scale(.95); } 100% { opacity: 1; transform: translateX(0) translateY(0) scale(1); } }
  @keyframes splash-out { 0% { opacity: 1; transform: translateX(0) scale(1); } 100% { opacity: 0; transform: translateX(34px) scale(.96); } }
  @keyframes nudge-in { 0% { opacity: 0; transform: scale(.86) translateY(12px); } 65% { opacity: 1; transform: scale(1.03) translateY(-2px); } 100% { opacity: 1; transform: scale(1) translateY(0); } }
  @keyframes nudge-out { 0% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(.88) translateY(8px); } }
  @keyframes surf-in { 0% { opacity: 0; transform: translateX(76px) skewX(-3deg); } 72% { opacity: 1; transform: translateX(-5px) skewX(1deg); } 100% { opacity: 1; transform: translateX(0) skewX(0); } }
  @keyframes surf-out { 0% { opacity: 1; transform: translateX(0); } 100% { opacity: 0; transform: translateX(-34px) translateY(5px); } }

  .avatar { width: 54px; height: 46px; flex-shrink: 0; border-radius: 8px; overflow: hidden; background: radial-gradient(ellipse 80% 70% at 50% 15%, rgba(56,189,248,.28), rgba(7,16,29,.92)); border: 1px solid rgba(125,211,252,.22); display: flex; align-items: center; justify-content: center; }
  .toast[data-variant="nudge"] .avatar { background: radial-gradient(ellipse 80% 70% at 50% 15%, rgba(251,191,36,.24), rgba(20,16,12,.92)); border-color: rgba(251,191,36,.32); }
  .content { min-width: 0; flex: 1; }
  .meta { display: flex; align-items: center; gap: 6px; font-size: 10.5px; color: #7dd3fc; font-weight: 600; margin-bottom: 2px; }
  .toast[data-variant="nudge"] .meta { color: #fcd34d; }
  .toast[data-variant="surf"] .meta { color: #67e8f9; }
  .badge { font-size: 9.5px; padding: 1px 6px; border-radius: 999px; background: rgba(56,189,248,.16); border: 1px solid rgba(125,211,252,.26); color: #e0f2fe; font-weight: 500; white-space: nowrap; }
  .toast[data-variant="nudge"] .badge { background: rgba(251,191,36,.16); border-color: rgba(251,191,36,.36); color: #fef3c7; }
  .title { font-size: 12.5px; font-weight: 600; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .body { font-size: 11px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .close { appearance: none; border: none; background: transparent; color: #64748b; font-size: 15px; line-height: 1; padding: 2px 5px; border-radius: 4px; cursor: pointer; align-self: flex-start; }
  .close:hover { background: rgba(148,163,184,.18); color: #f8fafc; }

  .progress { position: absolute; left: 0; bottom: 0; height: 2.5px; width: 100%; transform-origin: left; background: linear-gradient(90deg, #38bdf8, #818cf8); animation: shrink var(--dur, 5200ms) linear forwards; }
  .toast[data-variant="nudge"] .progress { background: linear-gradient(90deg, #fbbf24, #f97316); }
  .toast[data-variant="surf"] .progress { background: linear-gradient(90deg, #22d3ee, #38bdf8); }
  .toast:hover .progress { animation-play-state: paused; }
  @keyframes shrink { from { transform: scaleX(1); } to { transform: scaleX(0); } }

  .wave-bg { position: absolute; inset: auto 0 0 0; height: 16px; opacity: .24; pointer-events: none; overflow: hidden; }
  .wave-bg svg { width: 200%; height: 100%; animation: wave-move 2.1s linear infinite; }
  @keyframes wave-move { from { transform: translateX(0); } to { transform: translateX(-50%); } }

  .orca-jump { transform-origin: 90px 84px; animation: orca-j .8s cubic-bezier(.34,1.56,.64,1) infinite; }
  .orca-nudge { transform-origin: 90px 84px; animation: orca-n .95s ease-in-out infinite; }
  .orca-dash { transform-origin: 90px 84px; animation: orca-d .45s ease-in-out infinite; }
  .orca-tail { transform-origin: 122px 86px; animation: orca-t .34s ease-in-out infinite; }
  .orca-spout { transform-origin: 74px 52px; animation: orca-s .78s ease-out infinite; }
  .orca-alert { animation: orca-a .85s ease-in-out infinite; }
  .orca-speed { animation: orca-sp .36s linear infinite; }

  @keyframes orca-j { 0%, 100% { transform: translateY(3px) scale(1.04,.96); } 45% { transform: translateY(-11px) scale(.95,1.06) rotate(-6deg); } }
  @keyframes orca-n { 0%, 100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-6px) rotate(-5deg); } }
  @keyframes orca-d { 0%, 100% { transform: translateY(1px) rotate(-6deg); } 50% { transform: translateY(-5px) rotate(3deg); } }
  @keyframes orca-t { 0%, 100% { transform: rotate(-16deg); } 50% { transform: rotate(16deg); } }
  @keyframes orca-s { 0% { transform: scale(.35) translateY(5px); opacity: .2; } 45% { transform: scale(1.05) translateY(-1px); opacity: 1; } 100% { transform: scale(1.18) translateY(-5px); opacity: 0; } }
  @keyframes orca-a { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
  @keyframes orca-sp { 0% { transform: translateX(0); opacity: .9; } 100% { transform: translateX(14px); opacity: 0; } }

  @media (prefers-reduced-motion: reduce) {
    .toast, .wave-bg svg, .orca-jump, .orca-nudge, .orca-dash, .orca-tail, .orca-spout, .orca-alert, .orca-speed { animation: none !important; }
  }
</style>
</head>
<body>
<div class="dock" id="dock"></div>
<script>
  const dock = document.getElementById('dock');
  const activeMap = new Map();

  function signal(path) { window.location.href = 'orca-toast://' + path; }
  function esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function orcaSvg(variant) {
    const bodyAnim = variant === 'nudge' ? 'orca-nudge' : variant === 'surf' ? 'orca-dash' : 'orca-jump';
    const extras = variant === 'nudge'
      ? '<g class="orca-alert"><circle cx="44" cy="40" r="12" fill="#fbbf24"/><text x="44" y="45" text-anchor="middle" fill="#18181b" font-size="15" font-weight="800" font-family="system-ui">!</text></g>'
      : variant === 'surf'
        ? '<g class="orca-speed" stroke="#67e8f9" stroke-width="2.6" stroke-linecap="round"><line x1="138" y1="62" x2="158" y2="62"/><line x1="144" y1="76" x2="166" y2="76"/><line x1="140" y1="102" x2="160" y2="102"/></g>'
        : '<g class="orca-spout"><path d="M74 52 C74 34 61 28 53 35" stroke="#7dd3fc" stroke-width="3.4" stroke-linecap="round" fill="none"/><path d="M74 52 C74 34 87 28 95 35" stroke="#bae6fd" stroke-width="3.4" stroke-linecap="round" fill="none"/><circle cx="50" cy="39" r="2.8" fill="#bae6fd"/><circle cx="98" cy="39" r="2.8" fill="#bae6fd"/><circle cx="74" cy="24" r="2.4" fill="#fff"/></g>';
    const face = variant === 'nudge'
      ? '<circle cx="56" cy="79" r="5.5" fill="#090d16"/><circle cx="54" cy="77.2" r="2.1" fill="#fff"/><path d="M41 88 Q46.5 93 52 89" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" fill="none"/>'
      : '<path d="M50.5 80.5 Q56 73.5 61.5 80.5" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M41 88 Q46.5 96.5 53 89 Z" fill="#fb7185" stroke="#f8fafc" stroke-width="1.2"/>';
    return '<svg width="52" height="44" viewBox="0 0 180 155" fill="none" aria-hidden="true">'
      + '<g class="' + bodyAnim + '">' + extras
      + '<g class="orca-tail"><path d="M118 82 C128 80 135 72 146 66 C152 63 156 67 151 74 C147 80 142 84 140 86 C144 89 151 94 152 100 C153 105 147 107 141 103 C133 98 126 95 117 94 Z" fill="#171d2b"/></g>'
      + '<path d="M81 56 C84 36 99 30 104 37 C107 41 101 49 99 59 Z" fill="#171d2b"/>'
      + '<path d="M35 84 C34 61 55 48 84 50 C110 52 128 67 128 86 C128 104 108 116 79 116 C51 116 36 104 35 84 Z" fill="#171d2b"/>'
      + '<path d="M37 89 C42 108 65 116 86 115 C103 114 115 107 122 97 C110 103 95 104 82 101 C68 98 54 98 37 89 Z" fill="#f8fafc"/>'
      + '<ellipse cx="73" cy="69" rx="11.5" ry="6.2" transform="rotate(-14 73 69)" fill="#f8fafc"/>'
      + '<ellipse cx="64" cy="88" rx="5.2" ry="2.8" fill="#fb7185" opacity="0.85"/>'
      + face + '</g></svg>';
  }

  function removeToast(id, reason) {
    const entry = activeMap.get(id);
    if (!entry || entry.leaving) return;
    entry.leaving = true;
    clearTimeout(entry.timer);
    entry.el.classList.add('leaving');
    setTimeout(() => {
      entry.el.remove();
      activeMap.delete(id);
      if (reason === 'close') signal('close/' + encodeURIComponent(id));
      if (activeMap.size === 0) signal('empty');
    }, 260);
  }

  window.__miniOrcaDismiss = (id) => removeToast(id, 'external');

  window.__miniOrcaPush = (payload) => {
    if (activeMap.has(payload.id)) {
      const old = activeMap.get(payload.id);
      clearTimeout(old.timer);
      old.el.remove();
      activeMap.delete(payload.id);
    }
    while (activeMap.size >= 2) {
      const oldestKey = activeMap.keys().next().value;
      const old = activeMap.get(oldestKey);
      clearTimeout(old.timer);
      old.el.remove();
      activeMap.delete(oldestKey);
      signal('close/' + encodeURIComponent(oldestKey));
    }

    const variant = payload.variant || 'splash';
    const duration = payload.durationMs || 5200;
    const el = document.createElement('div');
    el.className = 'toast anim-' + variant;
    el.dataset.variant = variant;
    el.style.setProperty('--dur', duration + 'ms');
    el.innerHTML =
      (variant === 'surf'
        ? '<div class="wave-bg"><svg viewBox="0 0 240 18" preserveAspectRatio="none"><path d="M0 9 Q15 2 30 9 T60 9 T90 9 T120 9 T150 9 T180 9 T210 9 T240 9 L240 18 L0 18 Z" fill="#22d3ee"/></svg></div>'
        : '')
      + '<div class="avatar">' + orcaSvg(variant) + '</div>'
      + '<div class="content">'
      +   '<div class="meta"><span>' + esc(payload.meta || 'Mini Orca') + '</span>'
      +   (payload.badge ? '<span class="badge">' + esc(payload.badge) + '</span>' : '')
      +   '</div>'
      +   '<div class="title">' + esc(payload.title) + '</div>'
      +   (payload.body ? '<div class="body">' + esc(payload.body) + '</div>' : '')
      + '</div>'
      + '<button class="close" aria-label="Close">&times;</button>'
      + '<div class="progress"></div>';

    const entry = { el, timer: null, remaining: duration, startedAt: Date.now(), leaving: false };
    function schedule() {
      entry.startedAt = Date.now();
      entry.timer = setTimeout(() => removeToast(payload.id, 'close'), entry.remaining);
    }

    el.addEventListener('mouseenter', () => {
      clearTimeout(entry.timer);
      entry.remaining = Math.max(400, entry.remaining - (Date.now() - entry.startedAt));
    });
    el.addEventListener('mouseleave', () => { if (!entry.leaving) schedule(); });
    el.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('.close')) {
        removeToast(payload.id, 'close');
        return;
      }
      signal('click/' + encodeURIComponent(payload.id));
      removeToast(payload.id, 'clicked');
    });

    activeMap.set(payload.id, entry);
    dock.appendChild(el);
    schedule();
  };
</script>
</body>
</html>`
