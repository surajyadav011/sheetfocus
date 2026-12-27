import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

function copyDirRecursive(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const srcPath = path.join(from, entry.name);
    const dstPath = path.join(to, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function collectFiles(dir, base = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, base));
    } else {
      results.push(path.relative(base, full).replaceAll('\\', '/'));
    }
  }
  return results.sort();
}

function validateManifestAndSyntax(distDir) {
  const manifestPath = path.join(distDir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  if (manifest.manifest_version !== 3) {
    throw new Error(`Expected manifest_version 3, got ${manifest.manifest_version}`);
  }

  const requiredRefs = [
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    manifest.action?.default_popup,
    manifest.background?.service_worker,
    ...(manifest.content_scripts || []).flatMap((cs) => [...(cs.js || []), ...(cs.css || [])])
  ].filter(Boolean);

  for (const rel of new Set(requiredRefs)) {
    const abs = path.join(distDir, rel);
    if (!fs.existsSync(abs)) {
      throw new Error(`Missing manifest reference in dist/: ${rel}`);
    }
  }

  const jsFiles = collectFiles(distDir).filter((f) => f.endsWith('.js'));
  for (const rel of jsFiles) {
    execFileSync(process.execPath, ['--check', path.join(distDir, rel)], { stdio: 'pipe' });
  }

  return { manifest, fileCount: collectFiles(distDir).length, jsCount: jsFiles.length };
}

function build() {
  if (!fs.existsSync(SRC)) {
    throw new Error(`Source directory not found: ${SRC}`);
  }

  // Clean dist/
  fs.rmSync(DIST, { recursive: true, force: true });
  copyDirRecursive(SRC, DIST);

  const { manifest, fileCount, jsCount } = validateManifestAndSyntax(DIST);

  // Sync package.json version check
  const pkgPath = path.join(ROOT, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg.version !== manifest.version) {
      console.warn(
        `[warn] package.json version (${pkg.version}) differs from manifest.json (${manifest.version})`
      );
    }
  }

  console.log(`Built ${manifest.short_name || manifest.name} v${manifest.version} -> dist/`);
  console.log(`Verified ${fileCount} files (${jsCount} JS files syntax-checked, manifest references OK).`);
}

build();
