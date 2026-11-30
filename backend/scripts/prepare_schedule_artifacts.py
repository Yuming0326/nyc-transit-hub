"""B22: install only schedules that match the reviewed manifest; never refresh transit sources.

Use --source-dir for existing Yuming-built artifacts, or --download-dir to rebuild
from the pinned official archives. A changed archive/hash stops the build.

--rebuild-verified is the hosted build path (Render). It rebuilds from the pinned
official archives (source SHA-256 still enforced), then requires every reviewed
manifest field (counts, headers, crosswalk gaps, route IDs, calendar ranges,
feed_info, ...) to match exactly. Only the compressed artifact bytes may differ,
because SQLite/zlib versions change the binary layout of identical data. The
result is written to a separate deployment directory (served via SCHEDULE_DIR)
with a deployment manifest that records both the rebuilt and the reviewed hashes;
the tracked manifest is never modified. With --prepare, each feed is decompressed
once and its .gz removed so requests never decompress.
"""
import argparse
import copy
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

BACKEND = Path(__file__).resolve().parents[1]
MANIFEST = BACKEND / 'app/data/generated/schedules/manifest.json'


def sha(path):
    value = hashlib.sha256()
    with path.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            value.update(chunk)
    return value.hexdigest()


def verify(directory, manifest):
    for name, entry in manifest['feeds'].items():
        if entry['artifact'] != name + '.sqlite.gz':
            raise ValueError('Invalid artifact filename in reviewed manifest')
        path = directory / entry['artifact']
        if not path.is_file() or sha(path) != entry['artifact_sha256']:
            raise ValueError('Missing or mismatched reviewed schedule: ' + name)


def run_import(download_dir, output):
    subprocess.run([sys.executable,str(BACKEND/'scripts/import_schedules.py'),
        '--from-manifest',str(MANIFEST),'--download-dir',str(Path(download_dir).resolve()),
        '--output',str(output)],cwd=BACKEND,check=True)


def compare_rebuild(reviewed, rebuilt):
    """Return the deployment manifest, or raise if anything but artifact bytes differ."""
    if reviewed.get('bus_discovery_snapshot_sha256') != rebuilt.get('bus_discovery_snapshot_sha256'):
        raise ValueError('Rebuilt schedules used a different bus discovery snapshot')
    if set(reviewed['feeds']) != set(rebuilt['feeds']):
        raise ValueError('Rebuilt schedule feed set differs from the reviewed manifest')
    for name, entry in reviewed['feeds'].items():
        other = rebuilt['feeds'][name]
        differing = sorted(key for key in set(entry) | set(other)
                           if key != 'artifact_sha256' and entry.get(key) != other.get(key))
        if differing:
            raise ValueError(f'Rebuilt {name} schedule differs from review in: ' + ', '.join(differing))
    deployed = copy.deepcopy(reviewed)
    for name in deployed['feeds']:
        deployed['feeds'][name]['artifact_sha256'] = rebuilt['feeds'][name]['artifact_sha256']
    deployed['deployment_rebuild'] = {
        'rebuilt_at': datetime.now(timezone.utc).isoformat(),
        'basis': 'Rebuilt from the pinned official archives; every reviewed field matched except compressed artifact bytes.',
        'reviewed_artifact_sha256': {name: entry['artifact_sha256'] for name, entry in reviewed['feeds'].items()},
    }
    return deployed


def install(source, output, manifest_bytes, entries):
    output.mkdir(parents=True,exist_ok=True)
    for entry in entries:
        original, destination = source/entry['artifact'], output/entry['artifact']
        if original.resolve() != destination.resolve():
            staged = destination.with_suffix('.tmp')
            shutil.copyfile(original,staged)
            staged.replace(destination)
    if output.resolve() != MANIFEST.parent.resolve():
        staged = output/'manifest.json.tmp'
        staged.write_bytes(manifest_bytes)
        staged.replace(output/'manifest.json')


def prepare(output):
    """Decompress every feed once (verifying hashes) and drop the .gz copies."""
    sys.path.insert(0, str(BACKEND))
    from contextlib import closing
    from app.services.schedule_store import ScheduleStore
    store = ScheduleStore(output)
    for name, entry in store.manifest['feeds'].items():
        with closing(store.connect(name)):
            pass
        (output/entry['artifact']).unlink(missing_ok=True)
        print(f'{name}: ready ({store.path(name).name})', flush=True)


def rebuild_verified(download_dir, output, *, prepare_files=False):
    if output.resolve() == MANIFEST.parent.resolve():
        raise ValueError('--rebuild-verified writes a deployment manifest; choose an --output outside the tracked schedules directory')
    reviewed = json.loads(MANIFEST.read_text(encoding='utf-8'))
    with tempfile.TemporaryDirectory() as temporary:
        stage = Path(temporary)/'schedules'
        run_import(download_dir, stage)
        rebuilt = json.loads((stage/'manifest.json').read_text(encoding='utf-8'))
        deployed = compare_rebuild(reviewed, rebuilt)
        verify(stage, deployed)
        install(stage, output, (json.dumps(deployed,indent=2)+'\n').encode('utf-8'), deployed['feeds'].values())
    if prepare_files:
        prepare(output)
    print('Installed rebuilt schedules matching every reviewed field; tracked manifest unchanged.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir',type=Path)
    parser.add_argument('--download-dir',type=Path)
    parser.add_argument('--output',type=Path,default=MANIFEST.parent)
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--rebuild-verified',action='store_true',
                        help='Rebuild from pinned archives into a deployment directory (requires --download-dir and --output)')
    parser.add_argument('--prepare',action='store_true',
                        help='With --rebuild-verified: decompress each feed once and remove the .gz files')
    args = parser.parse_args()
    manifest = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if args.rebuild_verified:
        if args.source_dir or not args.download_dir:
            parser.error('--rebuild-verified needs --download-dir and no --source-dir')
        rebuild_verified(args.download_dir,args.output,prepare_files=args.prepare)
        return
    if args.prepare:
        parser.error('--prepare is only supported with --rebuild-verified')
    if args.check:
        verify(args.output,manifest)
        print('All reviewed schedule artifacts verified.')
        return
    if args.source_dir and args.download_dir:
        parser.error('Choose source-dir or download-dir, not both')
    if not args.source_dir and not args.download_dir:
        parser.error('Provide --source-dir or --download-dir; no network download is implicit')
    with tempfile.TemporaryDirectory() as temporary:
        stage = Path(temporary)
        if args.source_dir:
            source = args.source_dir.resolve()
        else:
            source = stage / 'schedules'
            run_import(args.download_dir, source)
        verify(source,manifest)
        # Verify the entire set before replacing any destination. Run before
        # starting/restarting Flask, not against an active ScheduleStore.
        install(source, args.output, MANIFEST.read_bytes(), manifest['feeds'].values())
    print('Installed all reviewed schedules; tracked manifest unchanged.')


if __name__ == '__main__':
    main()
