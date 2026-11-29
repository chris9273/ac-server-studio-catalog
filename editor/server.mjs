import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const CATALOG_PATH = path.join(REPO_ROOT, 'catalog.json');
const IMAGES_DIR = path.join(REPO_ROOT, 'images');
const HTML_PATH = path.join(__dirname, 'index.html');

const CATEGORIES = new Set(['traffic-pack', 'map', 'car-pack', 'tool']);
const CM_VERSION_SOURCES = new Set(['ui_json', 'fixed', 'none']);
const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const IMAGE_RE = /^(images\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)|https:\/\/.+)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function runGit(args) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd: REPO_ROOT, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || stdout || err.message || 'git failed').trim();
        reject(new Error(msg));
        return;
      }
      resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

function listImages() {
  if (!fs.existsSync(IMAGES_DIR)) return [];
  return fs
    .readdirSync(IMAGES_DIR)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => `images/${f}`);
}

function validateCatalog(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return ['Catalog must be a JSON object.'];
  }
  if (data.schemaVersion !== 1) errors.push('schemaVersion must be 1.');
  if (typeof data.updatedAt !== 'string' || !DATE_RE.test(data.updatedAt)) {
    errors.push('updatedAt must be YYYY-MM-DD.');
  }
  if (data.allowedDownloadHosts !== undefined) {
    if (!Array.isArray(data.allowedDownloadHosts)) {
      errors.push('allowedDownloadHosts must be an array of hostnames.');
    } else {
      for (const h of data.allowedDownloadHosts) {
        if (typeof h !== 'string' || h.trim().length < 3) {
          errors.push(`Invalid allowed host: "${h}"`);
        }
      }
    }
  }
  if (!Array.isArray(data.mods) || data.mods.length < 1) {
    errors.push('mods must contain at least 1 entry.');
    return errors;
  }

  const seenIds = new Set();
  data.mods.forEach((m, idx) => {
    const label = m?.id || `mod #${idx + 1}`;
    if (!m || typeof m !== 'object') {
      errors.push(`${label}: must be an object.`);
      return;
    }
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) {
      errors.push(`${label}: id must be 2–64 lowercase letters, digits, or hyphens.`);
    } else if (seenIds.has(m.id)) {
      errors.push(`Duplicate mod id: "${m.id}".`);
    } else {
      seenIds.add(m.id);
    }
    if (typeof m.name !== 'string' || m.name.length < 2 || m.name.length > 100) {
      errors.push(`${label}: name must be 2–100 characters.`);
    }
    if (typeof m.author !== 'string' || m.author.length < 1 || m.author.length > 80) {
      errors.push(`${label}: author must be 1–80 characters.`);
    }
    if (!CATEGORIES.has(m.category)) {
      errors.push(`${label}: invalid category "${m.category}".`);
    }
    if (typeof m.image !== 'string' || !IMAGE_RE.test(m.image)) {
      errors.push(`${label}: image must be "images/<name>.(jpg|jpeg|png|webp)" or an https:// URL.`);
    }
    if (typeof m.summary !== 'string' || m.summary.length < 10 || m.summary.length > 180) {
      errors.push(`${label}: summary must be 10–180 characters (currently ${m.summary?.length ?? 0}).`);
    }
    if (typeof m.description !== 'string' || m.description.length < 20 || m.description.length > 1000) {
      errors.push(`${label}: description must be 20–1000 characters (currently ${m.description?.length ?? 0}).`);
    }
    if (typeof m.siteUrl !== 'string' || !m.siteUrl.startsWith('https://')) {
      errors.push(`${label}: siteUrl must start with https://.`);
    }
    if (typeof m.siteLabel !== 'string' || m.siteLabel.length < 2 || m.siteLabel.length > 60) {
      errors.push(`${label}: siteLabel must be 2–60 characters.`);
    }
    if (m.extraLinks !== undefined) {
      if (!Array.isArray(m.extraLinks)) {
        errors.push(`${label}: extraLinks must be an array.`);
      } else {
        m.extraLinks.forEach((link, li) => {
          if (!link || typeof link !== 'object') {
            errors.push(`${label}: extraLinks[${li}] must be an object.`);
            return;
          }
          if (typeof link.label !== 'string' || link.label.trim().length < 2 || link.label.trim().length > 80) {
            errors.push(`${label}: extraLinks[${li}].label must be 2–80 characters.`);
          }
          if (typeof link.url !== 'string' || !link.url.startsWith('https://')) {
            errors.push(`${label}: extraLinks[${li}].url must start with https://.`);
          }
        });
      }
    }
    if (m.cmDownloadUrl !== undefined && (typeof m.cmDownloadUrl !== 'string' || !m.cmDownloadUrl.startsWith('https://'))) {
      errors.push(`${label}: cmDownloadUrl must start with https://.`);
    }
    if (m.cmVersionSource !== undefined && !CM_VERSION_SOURCES.has(m.cmVersionSource)) {
      errors.push(`${label}: cmVersionSource must be ui_json, fixed, or none.`);
    }
    if (!Array.isArray(m.installNotes) || m.installNotes.length < 1) {
      errors.push(`${label}: installNotes must have at least 1 line.`);
    } else {
      m.installNotes.forEach((n, ni) => {
        if (typeof n !== 'string' || n.length < 5 || n.length > 300) {
          errors.push(`${label}: installNotes[${ni}] must be 5–300 characters.`);
        }
      });
    }
    if (!Array.isArray(m.tags) || m.tags.length < 1 || m.tags.length > 6) {
      errors.push(`${label}: tags must have 1–6 items.`);
    } else {
      m.tags.forEach((t, ti) => {
        if (typeof t !== 'string' || t.length < 2 || t.length > 30) {
          errors.push(`${label}: tag[${ti}] must be 2–30 characters.`);
        }
      });
    }
    if (m.installRules !== undefined && (!m.installRules || typeof m.installRules !== 'object' || Array.isArray(m.installRules))) {
      errors.push(`${label}: installRules must be an object when provided.`);
    }
  });

  return errors;
}

function cleanCatalog(raw) {
  const today = new Date().toISOString().slice(0, 10);

  const ruleKeys = ['carPrefixes', 'carIds', 'carSubstrings', 'trackPrefixes', 'trackIds', 'trackSubstrings'];
  const mods = (raw.mods || []).map((m) => {
    const out = {
      id: String(m.id || '').trim(),
      name: String(m.name || '').trim(),
      author: String(m.author || '').trim(),
      category: String(m.category || 'map').trim(),
      image: String(m.image || '').trim(),
      summary: String(m.summary || '').trim(),
      description: String(m.description || '').trim(),
      siteUrl: String(m.siteUrl || '').trim(),
      siteLabel: String(m.siteLabel || '').trim(),
    };
    const extraLinks = (Array.isArray(m.extraLinks) ? m.extraLinks : [])
      .filter((l) => l && typeof l === 'object')
      .map((l) => ({
        label: String(l.label || '').trim(),
        url: String(l.url || '').trim(),
      }))
      .filter((l) => l.label && l.url.startsWith('https://'));
    if (extraLinks.length > 0) {
      out.extraLinks = extraLinks;
    }
    if (m.cmDownloadUrl && String(m.cmDownloadUrl).trim()) {
      out.cmDownloadUrl = String(m.cmDownloadUrl).trim();
    }
    if (m.cmVersion && String(m.cmVersion).trim()) {
      out.cmVersion = String(m.cmVersion).trim();
    }
    if (m.cmVersionSource && String(m.cmVersionSource).trim()) {
      out.cmVersionSource = String(m.cmVersionSource).trim();
    }
    if (m.recommendedAiPreset && String(m.recommendedAiPreset).trim()) {
      out.recommendedAiPreset = String(m.recommendedAiPreset).trim();
    }
    out.installNotes = (Array.isArray(m.installNotes) ? m.installNotes : [])
      .map((s) => String(s).trim())
      .filter(Boolean);
    out.tags = (Array.isArray(m.tags) ? m.tags : [])
      .map((s) => String(s).trim())
      .filter(Boolean);

    const rules = {};
    const srcRules = m.installRules && typeof m.installRules === 'object' ? m.installRules : {};
    for (const k of ruleKeys) {
      const list = (Array.isArray(srcRules[k]) ? srcRules[k] : [])
        .map((s) => String(s).trim())
        .filter(Boolean);
      if (list.length > 0) rules[k] = list;
    }
    if (Object.keys(rules).length > 0) {
      out.installRules = rules;
    }
    return out;
  });

  return {
    schemaVersion: 1,
    updatedAt: today,
    mods,
  };
}

function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (e) {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
};

async function getGitSummary() {
  try {
    const [status, branch] = await Promise.all([
      runGit(['status', '--short', 'catalog.json', 'images']),
      runGit(['branch', '--show-current']),
    ]);
    return {
      branch: branch.stdout || 'main',
      changes: status.stdout ? status.stdout.split(/\r?\n/).filter(Boolean) : [],
    };
  } catch (e) {
    return { branch: 'unknown', changes: [], error: e.message };
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);

    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      const html = fs.readFileSync(HTML_PATH, 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/images/')) {
      const file = path.basename(pathname);
      const full = path.join(IMAGES_DIR, file);
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(full).pipe(res);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/catalog') {
      const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
      const git = await getGitSummary();
      sendJson(res, 200, { catalog, images: listImages(), git, repoRoot: REPO_ROOT });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/catalog') {
      const body = await readJsonBody(req);
      const cleaned = cleanCatalog(body);
      const errors = validateCatalog(cleaned);
      if (errors.length > 0) {
        sendJson(res, 400, { ok: false, errors });
        return;
      }
      // Remove any local images/<file> that belonged to a deleted mod and is no longer referenced.
      const removedImages = [];
      try {
        const prev = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
        const nextImgs = new Set(cleaned.mods.map((m) => m.image));
        for (const m of prev.mods || []) {
          if (typeof m.image === 'string' && m.image.startsWith('images/') && !nextImgs.has(m.image)) {
            const full = path.join(IMAGES_DIR, path.basename(m.image));
            if (fs.existsSync(full) && fs.statSync(full).isFile()) {
              fs.unlinkSync(full);
              removedImages.push(m.image);
            }
          }
        }
      } catch {}

      const tmp = `${CATALOG_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(cleaned, null, 2) + '\n', 'utf8');
      fs.renameSync(tmp, CATALOG_PATH);
      const git = await getGitSummary();
      sendJson(res, 200, { ok: true, catalog: cleaned, images: listImages(), removedImages, git });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/upload-image') {
      const { filename, dataUrl } = await readJsonBody(req);
      if (!filename || typeof dataUrl !== 'string') {
        sendJson(res, 400, { ok: false, error: 'Missing filename or image data.' });
        return;
      }
      const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i);
      if (!match) {
        sendJson(res, 400, { ok: false, error: 'Only JPG, PNG, and WebP images are supported.' });
        return;
      }
      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const base = path
        .basename(String(filename), path.extname(String(filename)))
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'mod-image';
      const safeName = `${base}.${ext}`;
      fs.mkdirSync(IMAGES_DIR, { recursive: true });
      fs.writeFileSync(path.join(IMAGES_DIR, safeName), Buffer.from(match[2], 'base64'));
      const git = await getGitSummary();
      sendJson(res, 200, { ok: true, path: `images/${safeName}`, images: listImages(), git });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/git-pull') {
      const out = await runGit(['pull', '--rebase', 'origin', 'main']);
      const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
      const git = await getGitSummary();
      sendJson(res, 200, { ok: true, output: out.stdout || 'Already up to date.', catalog, images: listImages(), git });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/git-push') {
      const { message } = await readJsonBody(req);
      const commitMsg = String(message || '').trim() || `Update mods catalog (${new Date().toISOString().slice(0, 10)})`;
      await runGit(['add', '-A', 'catalog.json', 'images']);
      const statusAfterAdd = await runGit(['status', '--short', 'catalog.json', 'images']);
      let commitOut = '';
      if (statusAfterAdd.stdout) {
        const committed = await runGit(['commit', '-m', commitMsg]);
        commitOut = committed.stdout;
      }
      const pushed = await runGit(['push', 'origin', 'main']);
      const git = await getGitSummary();
      sendJson(res, 200, {
        ok: true,
        output: [commitOut, pushed.stdout || pushed.stderr || 'Pushed to origin/main'].filter(Boolean).join('\n'),
        git,
      });
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  }
});

const PREFERRED_PORT = Number(process.env.PORT || 4177);

function openBrowser(url) {
  if (process.env.NO_OPEN === '1') return;
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  }
}

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    // Port busy — let the OS pick any available local port instead of crashing.
    server.listen(0, '127.0.0.1');
    return;
  }
  console.error('Server error:', err);
  process.exit(1);
});

server.on('listening', () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : PREFERRED_PORT;
  const url = `http://127.0.0.1:${actualPort}`;
  console.log(`AC Server Studio Catalog Editor running at ${url}`);
  console.log(`Editing: ${CATALOG_PATH}`);
  console.log('Press Ctrl+C to stop.');
  openBrowser(url);
});

server.listen(PREFERRED_PORT, '127.0.0.1');
