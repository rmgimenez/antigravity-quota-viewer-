#!/usr/bin/env node
'use strict';

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE_PATH = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'quota_cache.json');
const BAR_WIDTH = 12;
const WEEK_SECONDS = 7 * 24 * 60 * 60;

function getRemainingFraction(bucket) {
  if (!bucket || typeof bucket !== 'object') return null;
  if (bucket.remaining_fraction != null) {
    return Math.max(0, Math.min(1, Number(bucket.remaining_fraction)));
  }
  if (bucket.remaining_percentage != null) {
    return Math.max(0, Math.min(1, Number(bucket.remaining_percentage) / 100));
  }
  return null;
}

function getResetRemainingSeconds(bucket, updatedAt = 0) {
  if (!bucket || typeof bucket !== 'object') return null;
  if (bucket.reset_time && !String(bucket.reset_time).startsWith('1970-01-01')) {
    const ms = new Date(bucket.reset_time).getTime();
    if (!Number.isNaN(ms)) {
      return Math.max(0, Math.floor((ms - Date.now()) / 1000));
    }
  }
  if (typeof bucket.reset_in_seconds === 'number' && bucket.reset_in_seconds > 0) {
    const elapsed = updatedAt > 0 ? Math.max(0, Math.floor((Date.now() - updatedAt) / 1000)) : 0;
    return Math.max(0, Math.floor(bucket.reset_in_seconds - elapsed));
  }
  return null;
}

function formatShortDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  if (mins > 0) {
    return `${mins}m`;
  }
  return '<1m';
}

function estimateWeeklyRunway(bucket, updatedAt = 0) {
  const remaining = getRemainingFraction(bucket);
  const resetSec = getResetRemainingSeconds(bucket, updatedAt);
  if (remaining == null || resetSec == null) return null;
  if (remaining <= 0) return { exhausted: true, resetSec };

  const used = 1 - remaining;
  const elapsedSec = WEEK_SECONDS - resetSec;
  if (used < 0.001 || elapsedSec < 60) return null;

  const runwaySec = Math.floor((remaining * elapsedSec) / used);
  const lastsUntilReset = runwaySec >= resetSec;
  return { exhausted: false, runwaySec, resetSec, lastsUntilReset };
}

function formatWeeklyRunwayShort(runway) {
  if (!runway) return null;
  if (runway.exhausted) return 'esgotada';
  if (runway.lastsUntilReset && runway.runwaySec > 30 * 86400) return 'dura >reset';
  return `dura ~${formatShortDuration(runway.runwaySec)}`;
}

function formatWeeklyRunwayLong(runway) {
  if (!runway) return null;
  if (runway.exhausted) return 'cota semanal esgotada';
  if (runway.lastsUntilReset) {
    if (runway.runwaySec > 30 * 86400) return 'dura até o reset (consumo baixo)';
    return `~${formatShortDuration(runway.runwaySec)} no ritmo atual (dura até o reset)`;
  }
  return `~${formatShortDuration(runway.runwaySec)} no ritmo atual (acaba antes do reset)`;
}

function formatBar(fraction) {
  const clamped = Math.max(0, Math.min(1, Number(fraction) || 0));
  const filled = Math.round(clamped * BAR_WIDTH);
  return `[${'█'.repeat(filled)}${'░'.repeat(BAR_WIDTH - filled)}]`;
}

function formatReset(isoString) {
  if (!isoString || isoString.startsWith('1970-01-01')) {
    return 'sem uso ativo';
  }
  const resetDate = new Date(isoString);
  if (Number.isNaN(resetDate.getTime())) {
    return isoString;
  }
  const diffMs = resetDate.getTime() - Date.now();
  const localStr = resetDate.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  if (diffMs <= 0) {
    return `resetado (${localStr})`;
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 && days === 0) parts.push(`${mins}m`);
  if (parts.length === 0) parts.push('<1m');

  return `em ${parts.join(' ')} (${localStr})`;
}

function saveQuotaCache(quotaObj) {
  if (!quotaObj || typeof quotaObj !== 'object' || Array.isArray(quotaObj) || Object.keys(quotaObj).length === 0) {
    return;
  }
  try {
    const dir = path.dirname(CACHE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const payload = {
      ...quotaObj,
      updated_at: Date.now(),
    };
    fs.writeFileSync(CACHE_PATH, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // Non-critical: never break statusline or CLI output on cache write errors
  }
}

function extractBucketsFromUsageJson(data) {
  const groups = data?.command?.data?.groups;
  if (!Array.isArray(groups)) return null;

  const buckets = {};
  const now = Date.now();
  for (const group of groups) {
    for (const bucket of group.buckets || []) {
      if (!bucket?.id) continue;
      let resetInSeconds = 0;
      if (bucket.reset_time && !String(bucket.reset_time).startsWith('1970-01-01')) {
        const ms = new Date(bucket.reset_time).getTime() - now;
        if (!Number.isNaN(ms)) {
          resetInSeconds = Math.max(0, Math.floor(ms / 1000));
        }
      }
      buckets[bucket.id] = {
        remaining_fraction: bucket.remaining_fraction,
        reset_time: bucket.reset_time,
        reset_in_seconds: resetInSeconds,
      };
    }
  }
  return Object.keys(buckets).length > 0 ? buckets : null;
}

function renderLive(data) {
  const groups = data?.command?.data?.groups;
  if (!Array.isArray(groups) || groups.length === 0) {
    console.log('Nenhum dado de cota encontrado.');
    return;
  }

  const buckets = extractBucketsFromUsageJson(data);
  if (buckets) {
    saveQuotaCache(buckets);
  }

  console.log('=== Cota de Uso do Antigravity ===\n');
  for (const group of groups) {
    console.log(`${group.name}`);
    for (const bucket of group.buckets || []) {
      const pct = Math.round((bucket.remaining_fraction ?? 0) * 100);
      const label = bucket.window === '5h' ? '5 horas' : bucket.window === 'weekly' ? 'Semanal' : bucket.name;
      const bar = formatBar(bucket.remaining_fraction);
      const reset = formatReset(bucket.reset_time);
      console.log(`  ${label.padEnd(8)} ${bar} ${String(pct).padStart(3)}% restante  | reset: ${reset}`);
      if (bucket.window === 'weekly') {
        const runwayText = formatWeeklyRunwayLong(estimateWeeklyRunway(bucket));
        if (runwayText) {
          console.log(`  ${'Ritmo'.padEnd(8)} ${runwayText}`);
        }
      }
    }
    console.log('');
  }
}

function renderCache() {
  if (!fs.existsSync(CACHE_PATH)) {
    throw new Error(`Arquivo de cache não encontrado: ${CACHE_PATH}`);
  }
  const cache = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
  const updatedAtNum = typeof cache.updated_at === 'number' ? cache.updated_at : 0;
  const updatedAt = cache.updated_at ? new Date(cache.updated_at).toLocaleString('pt-BR') : 'desconhecido';
  console.log(`=== Cota de Uso do Antigravity (Cache: ${updatedAt}) ===\n`);

  const entries = [
    ['Gemini Models - 5 horas', cache['gemini-5h'], false],
    ['Gemini Models - Semanal', cache['gemini-weekly'], true],
    ['Claude/GPT    - 5 horas', cache['3p-5h'], false],
    ['Claude/GPT    - Semanal', cache['3p-weekly'], true],
  ];

  for (const [label, bucket, isWeekly] of entries) {
    if (!bucket) continue;
    const pct = Math.round((bucket.remaining_fraction ?? 0) * 100);
    const bar = formatBar(bucket.remaining_fraction);
    const reset = formatReset(bucket.reset_time);
    console.log(`  ${label.padEnd(24)} ${bar} ${String(pct).padStart(3)}% restante  | reset: ${reset}`);
    if (isWeekly) {
      const runwayText = formatWeeklyRunwayLong(estimateWeeklyRunway(bucket, updatedAtNum));
      if (runwayText) {
        console.log(`  ${'  └ Ritmo semanal'.padEnd(24)} ${runwayText}`);
      }
    }
  }
}

function readStdinJson(timeoutMs = 150) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) {
      resolve(null);
      return;
    }

    let input = '';
    let settled = false;

    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        process.stdin.pause();
      } catch {
        // ignore
      }
      const trimmed = input.trim();
      if (!trimmed) {
        resolve(null);
        return;
      }
      try {
        const parsed = JSON.parse(trimmed);
        resolve(parsed && typeof parsed === 'object' ? parsed : null);
      } catch {
        resolve(null);
      }
    };

    const timer = setTimeout(done, timeoutMs);
    if (timer.unref) timer.unref();

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      input += chunk;
    });
    process.stdin.on('end', done);
    process.stdin.on('error', done);
  });
}

function formatPct(bucket) {
  const frac = getRemainingFraction(bucket);
  return frac == null ? '--' : `${Math.round(frac * 100)}%`;
}

function formatGroupStatus(prefix, b5h, bWeekly, updatedAt = 0) {
  const pct5h = formatPct(b5h);
  const reset5h = getResetRemainingSeconds(b5h, updatedAt);
  const pctW = formatPct(bWeekly);
  const resetW = getResetRemainingSeconds(bWeekly, updatedAt);
  const runwayW = estimateWeeklyRunway(bWeekly, updatedAt);

  if (prefix === '3p' && reset5h == null && resetW == null) {
    return `3p: ${pct5h}/${pctW}`;
  }

  const part5h = reset5h != null ? `${pct5h} (reset ${formatShortDuration(reset5h)})` : pct5h;
  const details = [];
  if (resetW != null) details.push(`reset ${formatShortDuration(resetW)}`);
  const rw = formatWeeklyRunwayShort(runwayW);
  if (rw) details.push(rw);
  const partW = details.length ? `${pctW} (${details.join(' · ')})` : pctW;

  return `${prefix} 5h: ${part5h} · Sem: ${partW}`;
}

async function renderStatusLine() {
  try {
    const stdinData = await readStdinJson(150);
    let quotaObj = null;

    if (stdinData && stdinData.quota && typeof stdinData.quota === 'object') {
      quotaObj = stdinData.quota;
      saveQuotaCache(quotaObj);
    } else if (fs.existsSync(CACHE_PATH)) {
      quotaObj = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    }

    if (!quotaObj) {
      process.stdout.write('Cota: --');
      return;
    }

    const updatedAt = typeof quotaObj.updated_at === 'number' ? quotaObj.updated_at : 0;
    const hasBuckets =
      quotaObj['gemini-5h'] != null ||
      quotaObj['gemini-weekly'] != null ||
      quotaObj['3p-5h'] != null ||
      quotaObj['3p-weekly'] != null;

    if (hasBuckets) {
      const geminiStr = formatGroupStatus('Gemini', quotaObj['gemini-5h'], quotaObj['gemini-weekly'], updatedAt);
      const thirdPartyStr = formatGroupStatus('3p', quotaObj['3p-5h'], quotaObj['3p-weekly'], updatedAt);
      process.stdout.write(`${geminiStr} | ${thirdPartyStr}`);
    } else if (quotaObj.remaining_fraction != null || quotaObj.remaining_percentage != null) {
      process.stdout.write(`Cota: ${formatPct(quotaObj)}`);
    } else {
      process.stdout.write('Cota: --');
    }
  } catch {
    process.stdout.write('Cota: --');
  }
}

function setupStatusLine() {
  const settingsPath = path.join(os.homedir(), '.gemini', 'antigravity-cli', 'settings.json');
  let settings = {};
  if (fs.existsSync(settingsPath)) {
    const raw = fs.readFileSync(settingsPath, 'utf8').trim();
    if (raw) {
      settings = JSON.parse(raw);
    }
  }

  const scriptPath = path.resolve(__filename);
  const formattedPath = /\s/.test(scriptPath) ? `"${scriptPath}"` : scriptPath;
  const command = `node ${formattedPath} --statusline`;

  settings.statusLine = {
    type: 'command',
    command,
    enabled: true,
    stack_with_default: true,
  };

  const dir = path.dirname(settingsPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
  console.log(`statusLine configurada em: ${settingsPath}`);
  console.log(`Comando: ${command}`);
}

async function main() {
  if (process.argv.includes('--setup-statusline')) {
    setupStatusLine();
    return;
  }

  if (process.argv.includes('--statusline')) {
    await renderStatusLine();
    return;
  }

  const useCacheOnly = process.argv.includes('--cache');
  if (useCacheOnly) {
    renderCache();
    return;
  }

  try {
    const stdout = execFileSync('agy', ['usage', '--json'], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    renderLive(JSON.parse(stdout));
  } catch (err) {
    console.error(`Aviso: falha ao consultar 'agy usage --json' (${err.message}). Exibindo cache local:\n`);
    renderCache();
  }
}

main();
