"""B22 publishing validates the entire artifact set before touching a destination."""
import hashlib
import json
import sys

import pytest

from scripts import prepare_schedule_artifacts as deployment


def data(tmp_path):
    source = tmp_path/'source'
    source.mkdir()
    manifest = {'feeds': {}}
    for name in ('subway','b'):
        payload = ('reviewed-' + name).encode()
        (source/(name+'.sqlite.gz')).write_bytes(payload)
        manifest['feeds'][name] = {'artifact':name+'.sqlite.gz',
            'artifact_sha256':hashlib.sha256(payload).hexdigest()}
    path = tmp_path/'reviewed.json'
    path.write_text(json.dumps(manifest),encoding='utf-8')
    return source,path,manifest


def test_deployment_preserves_reviewed_manifest(tmp_path,monkeypatch):
    source,manifest,_ = data(tmp_path)
    original = manifest.read_bytes()
    output = tmp_path/'deployed'
    monkeypatch.setattr(deployment,'MANIFEST',manifest)
    monkeypatch.setattr(sys,'argv',['prepare','--source-dir',str(source),'--output',str(output)])
    deployment.main()
    assert (output/'manifest.json').read_bytes() == original == manifest.read_bytes()
    deployment.verify(output,json.loads(original))


def test_missing_or_changed_artifact_never_partially_publishes(tmp_path,monkeypatch):
    source,manifest,_ = data(tmp_path)
    output = tmp_path/'deployed'
    output.mkdir()
    previous = output/'subway.sqlite.gz'
    previous.write_bytes(b'previous-working-version')
    (source/'b.sqlite.gz').write_bytes(b'changed')
    monkeypatch.setattr(deployment,'MANIFEST',manifest)
    monkeypatch.setattr(sys,'argv',['prepare','--source-dir',str(source),'--output',str(output)])
    with pytest.raises(ValueError):
        deployment.main()
    assert previous.read_bytes() == b'previous-working-version'
    assert not (output/'manifest.json').exists()


def test_manifest_cannot_reference_unexpected_artifact_paths(tmp_path):
    source,_,manifest = data(tmp_path)
    manifest['feeds']['subway']['artifact'] = '../unrelated.sqlite.gz'
    with pytest.raises(ValueError):
        deployment.verify(source,manifest)


def reviewed_manifest():
    return {'imported_at': '2026-11-25T04:02:13+00:00', 'bus_discovery_snapshot_sha256': 'abc',
            'feeds': {'subway': {'artifact': 'subway.sqlite.gz', 'artifact_sha256': 'a' * 64,
                                 'source_sha256': 's' * 64, 'counts': {'trips': 3}}}}


def test_rebuild_may_differ_only_in_artifact_bytes():
    reviewed = reviewed_manifest()
    rebuilt = json.loads(json.dumps(reviewed))
    rebuilt['imported_at'] = '2026-11-30T00:00:00+00:00'
    rebuilt['feeds']['subway']['artifact_sha256'] = 'b' * 64
    deployed = deployment.compare_rebuild(reviewed, rebuilt)
    assert deployed['feeds']['subway']['artifact_sha256'] == 'b' * 64
    assert deployed['imported_at'] == reviewed['imported_at']
    assert deployed['deployment_rebuild']['reviewed_artifact_sha256'] == {'subway': 'a' * 64}
    assert reviewed['feeds']['subway']['artifact_sha256'] == 'a' * 64


@pytest.mark.parametrize('change', [
    lambda m: m['feeds']['subway']['counts'].update(trips=4),
    lambda m: m['feeds']['subway'].update(source_sha256='t' * 64),
    lambda m: m['feeds'].update(b={}),
    lambda m: m.update(bus_discovery_snapshot_sha256='other'),
])
def test_rebuild_rejects_any_reviewed_field_change(change):
    reviewed = reviewed_manifest()
    rebuilt = json.loads(json.dumps(reviewed))
    change(rebuilt)
    with pytest.raises(ValueError):
        deployment.compare_rebuild(reviewed, rebuilt)


def test_rebuild_verified_installs_deployment_manifest(tmp_path, monkeypatch):
    reviewed = reviewed_manifest()
    payload = b'rebuilt-subway'
    tracked = tmp_path/'tracked'/'manifest.json'
    tracked.parent.mkdir()
    tracked.write_text(json.dumps(reviewed), encoding='utf-8')
    original = tracked.read_bytes()

    def fake_import(download_dir, output):
        output.mkdir(parents=True)
        (output/'subway.sqlite.gz').write_bytes(payload)
        rebuilt = json.loads(json.dumps(reviewed))
        rebuilt['feeds']['subway']['artifact_sha256'] = hashlib.sha256(payload).hexdigest()
        (output/'manifest.json').write_text(json.dumps(rebuilt), encoding='utf-8')

    monkeypatch.setattr(deployment, 'MANIFEST', tracked)
    monkeypatch.setattr(deployment, 'run_import', fake_import)
    output = tmp_path/'deploy'
    monkeypatch.setattr(sys, 'argv', ['prepare', '--rebuild-verified', '--download-dir', str(tmp_path/'zips'),
                                      '--output', str(output)])
    deployment.main()
    installed = json.loads((output/'manifest.json').read_text(encoding='utf-8'))
    assert installed['feeds']['subway']['artifact_sha256'] == hashlib.sha256(payload).hexdigest()
    deployment.verify(output, installed)
    assert tracked.read_bytes() == original


def test_rebuild_verified_refuses_tracked_directory(tmp_path, monkeypatch):
    tracked = tmp_path/'manifest.json'
    tracked.write_text(json.dumps(reviewed_manifest()), encoding='utf-8')
    monkeypatch.setattr(deployment, 'MANIFEST', tracked)
    with pytest.raises(ValueError):
        deployment.rebuild_verified(tmp_path/'zips', tmp_path)


def test_store_accepts_relative_directory(tmp_path, monkeypatch):
    """Render's build passes --output var/schedules; sqlite file URIs need absolute paths."""
    import gzip, sqlite3
    from contextlib import closing
    from app.services.schedule_store import ScheduleStore
    database = tmp_path/'plain.sqlite'
    with closing(sqlite3.connect(database)) as connection:
        connection.execute('CREATE TABLE stop_times (x)')
        connection.execute('INSERT INTO stop_times VALUES (1)')
        connection.commit()
    folder = tmp_path/'var'/'schedules'
    folder.mkdir(parents=True)
    with database.open('rb') as source, gzip.open(folder/'subway.sqlite.gz', 'wb') as target:
        target.write(source.read())
    digest = hashlib.sha256((folder/'subway.sqlite.gz').read_bytes()).hexdigest()
    (folder/'manifest.json').write_text(json.dumps({'imported_at': 'x', 'feeds': {
        'subway': {'artifact': 'subway.sqlite.gz', 'artifact_sha256': digest}}}), encoding='utf-8')
    monkeypatch.chdir(tmp_path)
    with closing(ScheduleStore('var/schedules').connect('subway')) as connection:
        assert connection.execute('SELECT x FROM stop_times').fetchone() == (1,)
