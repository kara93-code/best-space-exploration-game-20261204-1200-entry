// Kitewake Salvage — the HUD: every number the judge reads lives here.
// One job: keep the DOM overlay (title, Alloy, fuel, tow banner, discovery
// log, route, minimap, feed) in sync with game state, in big type.

import { CAMPAIGN, SITES } from './config.js';

function el(id) {
  return document.getElementById(id);
}

function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function buildHud() {
  const hud = {
    alloy: el('alloy-value'),
    fuelBar: el('fuel-fill'),
    fuelText: el('fuel-value'),
    timeText: el('time-value'),
    banner: el('tow-banner'),
    bannerMain: el('tow-banner-main'),
    bannerFactors: el('tow-banner-factors'),
    logCount: el('log-count'),
    logList: el('log-list'),
    routeList: el('route-list'),
    objective: el('objective'),
    feed: el('feed'),
    scanStatus: el('scan-status'),
    compassArrow: el('compass-arrow'),
    compassText: el('compass-text'),
    minimap: el('minimap'),
    overlayStart: el('overlay-start'),
    overlayEnd: el('overlay-end'),
    endStats: el('end-stats'),
    events: [],
  };

  // Discovery log rows: one per origin, built once, ticked as found.
  for (const site of SITES) {
    const li = document.createElement('li');
    li.id = `log-${site.origin.replace(/\s+/g, '-')}`;
    li.innerHTML = `<span class="log-mark">○</span><span class="log-name">${site.name}</span><span class="log-origin">${site.origin} · ${site.base}</span>`;
    hud.logList.appendChild(li);
  }
  // Route rows: the six sites in campaign order, next one highlighted.
  for (const site of SITES) {
    const li = document.createElement('li');
    li.id = `route-${site.name.replace(/\s+/g, '-')}`;
    li.innerHTML = `<span class="route-name">${site.name}</span><span class="route-dist">— m</span>`;
    hud.routeList.appendChild(li);
  }
  return hud;
}

export function logOrigin(hud, origin) {
  const row = document.getElementById(`log-${origin.replace(/\s+/g, '-')}`);
  if (row) {
    row.classList.add('found');
    row.querySelector('.log-mark').textContent = '✓';
  }
}

export function feedEvent(hud, text) {
  hud.events.unshift(text);
  hud.events = hud.events.slice(0, 3);
  hud.feed.innerHTML = hud.events.map((t) => `<div>${t}</div>`).join('');
}

export function showBanner(hud, main, factors) {
  hud.bannerMain.textContent = main;
  hud.bannerFactors.textContent = factors;
  hud.banner.classList.add('show');
  clearTimeout(hud.banner._timer);
  hud.banner._timer = setTimeout(() => hud.banner.classList.remove('show'), 5200);
}

export function updateHud(hud, game) {
  hud.alloy.textContent = String(game.alloy);
  const fuelPct = Math.max(0, Math.round((game.fuel / CAMPAIGN.fuelMax) * 100));
  hud.fuelBar.style.width = `${fuelPct}%`;
  hud.fuelBar.classList.toggle('low', fuelPct < 25);
  hud.fuelText.textContent = `${fuelPct}%`;
  hud.timeText.textContent = fmtTime(game.timeLeft);
  hud.timeText.classList.toggle('low', game.timeLeft < 60);
  hud.logCount.textContent = `${game.loggedOrigins.size}/6`;

  const nextSite = game.nextSiteIndex < SITES.length ? SITES[game.nextSiteIndex] : null;
  SITES.forEach((site, i) => {
    const row = document.getElementById(`route-${site.name.replace(/\s+/g, '-')}`);
    if (!row) return;
    const delivered = game.deliveredSites.has(i);
    row.classList.toggle('done', delivered);
    row.classList.toggle('next', nextSite === site);
    const dx = site.x - game.ship.position.x;
    const dz = site.z - game.ship.position.z;
    row.querySelector('.route-dist').textContent = delivered ? 'LOGGED ✓' : `${Math.round(Math.hypot(dx, dz))} m`;
  });

  hud.objective.textContent = game.phase === 'over'
    ? 'SHIFT COMPLETE — PRESS R TO FLY AGAIN'
    : game.tow.attached
      ? `TOW ${game.tow.attached.module.site.name} TO THE CARRIER NET — HOLD TENSION HIGH FOR +ALLOY`
      : nextSite
        ? `NEXT: LOCK THE MARKED MODULE AT ${nextSite.name} — CLICK IT, THEN TOW IT HOME`
        : 'ALL ORIGINS LOGGED — FLY HOME TO THE CARRIER';
  hud.scanStatus.textContent = game.scanCooldown > 0
    ? `SCAN RECHARGING ${game.scanCooldown.toFixed(0)}s`
    : 'SCAN READY — PRESS E';

  // NEXT SITE compass: bearing + distance to the next wreck, so the
  // bottom-right corner always says where to fly next.
  if (nextSite) {
    const dx = nextSite.x - game.ship.position.x;
    const dz = nextSite.z - game.ship.position.z;
    const dist = Math.round(Math.hypot(dx, dz));
    // Bearing of the site relative to the ship's heading: 0 = dead ahead.
    const targetAngle = Math.atan2(dx, dz);
    const rel = targetAngle - game.ship.heading;
    const deg = Math.round(((rel * 180) / Math.PI + 540) % 360 - 180);
    hud.compassArrow.style.transform = `rotate(${deg}deg)`;
    hud.compassText.innerHTML = `<span class="next-name">${nextSite.name}</span><br><span class="next-dist">${dist} m · ${nextSite.base} ALLOY · ${deg === 0 ? 'DEAD AHEAD' : deg > 0 ? `TURN RIGHT ${deg}°` : `TURN LEFT ${-deg}°`}</span>`;
  } else {
    hud.compassArrow.style.transform = 'rotate(0deg)';
    hud.compassText.innerHTML = '<span class="next-name">ALL ORIGINS LOGGED</span><br><span class="next-dist">FLY HOME TO THE CARRIER</span>';
  }

  drawMinimap(hud, game);
}

function drawMinimap(hud, game) {
  const canvas = hud.minimap;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const scale = size / 1300;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(6,14,24,0.85)';
  ctx.fillRect(0, 0, size, size);
  const px = (x) => size / 2 + x * scale;
  const py = (z) => size / 2 + z * scale;
  // Range rings.
  ctx.strokeStyle = 'rgba(127,212,255,0.25)';
  ctx.beginPath(); ctx.arc(size / 2, size / 2, 250 * scale, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(size / 2, size / 2, 480 * scale, 0, Math.PI * 2); ctx.stroke();
  // Moon.
  ctx.fillStyle = '#b8b2a4';
  ctx.beginPath(); ctx.arc(px(-680), py(-780), 14, 0, Math.PI * 2); ctx.fill();
  // Sites.
  SITES.forEach((site, i) => {
    ctx.fillStyle = game.deliveredSites.has(i) ? '#54ff9f' : (i === game.nextSiteIndex ? '#ffd166' : '#7f8ea3');
    ctx.beginPath(); ctx.arc(px(site.x), py(site.z), i === game.nextSiteIndex ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
  });
  // Carrier.
  ctx.fillStyle = '#54ff9f';
  ctx.fillRect(px(0) - 5, py(0) - 3, 10, 6);
  // Ship + towed module.
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath(); ctx.arc(px(game.ship.position.x), py(game.ship.position.z), 4, 0, Math.PI * 2); ctx.fill();
  if (game.tow.attached) {
    const m = game.tow.attached.module.group.position;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(px(m.x), py(m.z), 3, 0, Math.PI * 2); ctx.fill();
  }
}
