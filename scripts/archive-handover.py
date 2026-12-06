"""Snapshot source satu repo beserta hash dan riwayat Git; tanpa credential/data operasional.

Dipanggil npm run handover:archive dari FE atau salinan script yang sama di BE.
Tidak commit/tag/push, mengubah visibilitas repo atau menyentuh database.
"""
from pathlib import Path
from datetime import datetime, timezone
from urllib.parse import urlsplit, unquote
import hashlib
import json
import os
import re
import subprocess
import sys
import uuid
import zipfile

ROOT = Path(__file__).resolve().parents[1]
EXCLUDED = {'.git', '.tools', '.vercel', 'node_modules', 'dist', 'test-results',
            'playwright-report', 'releases', 'research-data', 'coverage', '__pycache__'}
PRIVATE_FILES = {'.npmrc', '.netrc', 'id_rsa', 'id_ed25519', 'credentials', 'credentials.json'}

def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], stderr=subprocess.DEVNULL)

def allowed(name):
    parts = Path(name).parts
    lower = name.lower()
    return (not any(part.lower() in EXCLUDED for part in parts)
            and not any(part.lower().startswith('.env') for part in parts)
            and Path(name).name.lower() not in PRIVATE_FILES
            and not lower.endswith(('.log', '.pem', '.key', '.p12', '.pfx', '.db', '.sqlite',
                                    '.sqlite3', '.sql', '.dump', '.bak', '.zip', '.tar.gz', '.webm'))
            and '.db-' not in lower)

def local_secrets():
    # Nilai hanya berada dalam memori untuk pemeriksaan; tidak dicetak atau dimasukkan manifest.
    values = set()
    for path in ROOT.glob('.env*'):
        if not path.is_file():
            continue
        for line in path.read_text(encoding='utf-8-sig', errors='replace').splitlines():
            match = re.match(r'\s*(\w+)\s*=\s*(.*?)\s*$', line)
            if not match:
                continue
            key, value = match.groups()
            value = value.strip('"\'')
            if re.search(r'PASSWORD|SECRET|TOKEN|DATABASE_URL', key):
                if re.search(r'PASSWORD|REPLACE|YOUR_|KONEKSI_|CONNECTION_STRING|MINIMAL_', value, re.I):
                    continue
                if len(value) >= 8:
                    values.add(value.encode())
                if 'DATABASE_URL' in key:
                    try:
                        password = unquote(urlsplit(value).password or '')
                        if len(password) >= 8:
                            values.add(password.encode())
                    except ValueError:
                        pass
    return values

def check_secret(name, data, secrets):
    if (any(value in data for value in secrets)
            or re.search(rb'npg_[A-Za-z0-9]{10,}', data)
            or re.search(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----', data)):
        raise ValueError('Arsip dibatalkan: indikasi credential pada ' + name)

def main():
    # Root arsip selalu dihitung dari script, tidak menerima target hapus/move dari argumen.
    if len(sys.argv) > 1:
        raise ValueError('Script tidak menerima argumen. Jalankan npm run handover:archive.')
    names = set(git('ls-files', '--cached', '--others', '--exclude-standard', '-z').decode().split('\0'))
    secrets = local_secrets()
    files = []
    for name in sorted(filter(None, names)):
        if not allowed(name):
            continue
        candidate = ROOT / name
        # Tolak symlink, termasuk symlink pada direktori induk, agar tidak mengambil file luar repo.
        if candidate.is_symlink() or any(parent.is_symlink() for parent in candidate.parents if parent != ROOT):
            raise ValueError('Arsip dibatalkan: symlink pada ' + name)
        path = candidate.resolve()
        if not path.is_relative_to(ROOT) or not path.is_file():
            if not candidate.exists():  # file tracked yang sudah dihapus tidak masuk snapshot
                continue
            raise ValueError('Path arsip tidak valid: ' + name)
        files.append((name.replace('\\', '/'), path))

    package = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))
    moment = datetime.now(timezone.utc)
    prefix = f"{package['name']}-v{package['version']}-{moment.strftime('%Y%m%dT%H%M%SZ')}-{uuid.uuid4().hex[:6]}"
    output = ROOT / 'releases'
    output.mkdir(exist_ok=True)
    if output.is_symlink() or output.resolve().parent != ROOT:
        raise ValueError('Folder releases harus berada di root repo dan bukan symlink.')
    history = git('log', '-100', '--format=%h %aI %an %s')
    check_secret('GIT-HISTORY.txt', history, secrets)
    manifest = {
        'project': 'Time to Study', 'repository': package['name'], 'version': package['version'],
        'contributors': {'webDevelopment': 'Doni Syahtria',
                         'conceptProposalInitialHtml': 'Asyura Nur Agisha'},
        'createdAtUtc': moment.isoformat(), 'baseCommit': git('rev-parse', 'HEAD').decode().strip(),
        'workingTreeHasChanges': bool(git('status', '--porcelain').strip()),
        'historyScope': 'Latest 100 commits at most; Git directory not included',
        'notes': 'Working tree snapshot, including non-ignored untracked files. Hashes show integrity, not a legal ownership determination or independent timestamp.',
        'excluded': 'All .env* including examples; credentials; Git internals; dependencies; builds; test outputs; operational research data; local databases and SQL dumps; earlier archives.',
        'files': [],
    }
    # Semua pemeriksaan dilakukan sebelum ZIP dibuat, supaya kegagalan tidak meninggalkan ZIP parsial.
    contents = []
    for name, path in files:
        data = path.read_bytes()
        check_secret(name, data, secrets)
        manifest['files'].append({'path': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
        contents.append((name, data))
    manifest_data = (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode()
    archive = output / (prefix + '.zip')
    with zipfile.ZipFile(archive, 'x', zipfile.ZIP_DEFLATED) as zipped:
        for name, data in contents:
            zipped.writestr(name, data)
        zipped.writestr('HANDOVER-MANIFEST.json', manifest_data)
        zipped.writestr('GIT-HISTORY.txt', history)
        zipped.writestr('HANDOVER-README.txt',
            'Snapshot source Time to Study. Review AUTHORS.md and LICENSE.md.\n'
            'All .env* are deliberately excluded, including examples. See deployment docs for required variables.\n'
            'No hosting/database credentials or operational user data are intended to be included.\n'
            'Review before sharing. CreatedAtUtc records archive generation, not original creation or submission.\n')
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    (output / (prefix + '.zip.sha256')).write_text(digest + '  ' + archive.name + '\n', encoding='utf-8')
    (output / (prefix + '.manifest.json')).write_bytes(manifest_data)
    print(f'Arsip siap: releases/{archive.name}')
    print(f'{len(contents)} file; manifest/hash dibuat; tidak ada commit/tag/push atau perubahan database.')

if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        # Jangan mencetak exception/subprocess yang berpotensi membawa nilai rahasia.
        print(str(error) if isinstance(error, ValueError) else 'Pembuatan arsip gagal. Periksa Python, Git dan izin folder.', file=sys.stderr)
        sys.exit(1)
