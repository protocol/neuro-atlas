"""Reproduce the Nov 30 test-only PR144 copy edge from fixed accepted Git parents.

No worktree source/HEAD reads, source generation, installs, or historical writes.
Run: python3 tests/helpers/build-pr144-nov30-copy-fixture.py [--output PATH]
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
PR = '20a5939579e1f96d4e948f2837796afe57c13364'
BASE = 'df97d0d70736465657ac50bc9569bbc1b60e6095'
MAIN = 'a5931c3951a486ff6d2fab2393fc55f971589882'
MERGE = 'bb8b49293c5f7722f7fb880931d64a60054f5888'
CONFLICT_COUNTS = {
    'src/app/funding/page.tsx': 1,
    'src/app/milestones/page.tsx': 1,
    'src/components/draft-chart-plot.tsx': 8,
    'src/components/publication-charts.tsx': 2,
}


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def blob(ref, path):
    return git('show', ref + ':' + path)


def once(text, before, after):
    assert text.count(before) == 1, before
    return text.replace(before, after)


def resolve(path, ours, main):
    if path in ['src/app/funding/page.tsx', 'src/app/milestones/page.tsx']:
        assert ours == '  const source = (await searchParams)?.source;\n'
        assert main == '  const source = (await props?.searchParams)?.source;\n'
        return main
    if path == 'src/components/draft-chart-plot.tsx':
        if ours.startswith('import type'):
            assert 'DraftHorizontalReference' in main
            return main + ours.split('\n', 1)[1]
        if 'const isBitrate' in ours:
            assert main.startswith('  const referenceTrendlines = ')
            return ours + main.split('\n', 1)[1]
        if 'const top = ' in ours:
            result = once(main, '(fittedLabels.length && benchmark ? 16 : 0)',
                          '(benchmark && (fittedLabels.length || (tissue && benchmarkProgress > 0)) ? 16 : 0)')
            result = once(result, '  const xs = plot.points.map(point => point.x);\n',
                          next(line for line in ours.splitlines(keepends=True) if 'const xs = ' in line))
            return once(result, '  const ys = (acquisition ? sourcePlot : plot).points.map(point => point.y);\n',
                        next(line for line in ours.splitlines(keepends=True) if 'const ys = ' in line))
        if 'Context expands only the display domain' in ours:
            assert 'Static anatomical context' in main
            return main
        if 'const markerRadius' in ours:
            assert 'const ringStep' in main
            return once(main, 'ringStep * plot.points.slice(index + 1)', 'ringStep * shown.slice(index + 1)')
        if 'const referenceLabelRegions' in ours:
            assert '...anatomicalLabels.map' in main
            return main + '  const referenceLabelRegions = benchmarkLabelRegions;\n'
        if '{fits.map(fit' in ours:
            prefix, marker = ours.split('      {shown.map', 1)
            assert '      {plot.points.map' in main
            return prefix + main.split('      {plot.points.map', 1)[0] + '      {shown.map' + marker
        assert '!modalSlots && !inlineDetail' in ours and 'visibleNeuronReferences' in main
        result = once(main, '!modalSlots && <p', '!modalSlots && !inlineDetail && <p')
        result = once(result, '!modalSlots && <AnatomicalSources', '!modalSlots && !inlineDetail && <AnatomicalSources')
        return once(result, 'referenceControls ? { ...plot, visibleNeuronReferences: visibleReferences.map(ref => ref.id) } : plot',
                    'referenceControls ? { ...sourcePlot, visibleNeuronReferences: visibleReferences.map(ref => ref.id) } : acquisition ? plot : sourcePlot')
    assert path == 'src/components/publication-charts.tsx'
    if ours.startswith('function PublicationCard'):
        assert 'provenance?:PublicationProvenance' in main
        return main.split('\n', 1)[0] + '\n' + ours.split('\n', 1)[1]
    assert '(open||(!href&&exporting))' in ours and 'provenance={provenance}' in main
    return once(ours, 'anchor={anchor}/>', 'anchor={anchor} provenance={provenance}/>')


def build(output):
    assert git('merge-base', PR, MAIN).decode().strip() == BASE
    assert git('show', '-s', '--format=%P', MERGE).decode().split() == [PR, MAIN]
    # Read only the original path inventory from the fixed first parent.
    original = json.loads(blob(PR, 'tests/fixtures/sitewide-copy-delta-20261125.json'))
    old = json.loads(blob(PR, 'tests/fixtures/pr144-main-copy-integration.json'))
    paths = [entry['path'] for entry in original['files']]
    assert len(paths) == 49 and len(set(paths)) == 49
    with tempfile.TemporaryDirectory(prefix='pr144-nov30-accepted-parents-') as temporary:
        directory = Path(temporary)
        for path in paths:
            inputs = []
            for name, ref in [('ours', PR), ('base', BASE), ('main', MAIN)]:
                target = directory / name / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(blob(ref, path))
                inputs.append(str(target))
            merged = subprocess.run(['git', 'merge-file', '-p', '-L', 'ours', '-L', 'base', '-L', 'main', *inputs], capture_output=True)
            assert merged.returncode == CONFLICT_COUNTS.get(path, 0), (path, merged.returncode, merged.stderr)
            text, count = re.subn(r'<<<<<<< ours\n(.*?)=======\n(.*?)>>>>>>> main\n',
                                  lambda match: resolve(path, *match.groups()), merged.stdout.decode(), flags=re.S)
            assert count == CONFLICT_COUNTS.get(path, 0) and '<<<<<<<' not in text, path
            if path == 'src/components/publication-charts.tsx':
                # Git cannot flag the PR-only standalone branch; compose main's
                # acquisition provenance there too, exactly as in the accepted merge.
                text = once(text, 'data={data} anchor={anchor} /> : null;',
                            'data={data} anchor={anchor} provenance={provenance} /> : null;')
            assert text.encode() == blob(MERGE, path), path + ': independently composed accepted-parent bytes'
            target = directory / 'composed' / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text)
        generated = directory / 'edge.json'
        subprocess.run(['node', 'scripts/qa/build-reviewed-delta.mjs', '--base-dir', str(directory / 'main'),
                        '--candidate-dir', str(directory / 'composed'), '--baseline-sha', MAIN,
                        '--output', str(generated), *paths], cwd=ROOT, check=True)
        edge = json.loads(generated.read_text())
        expected = [entry['path'] for entry in old['files'] if entry['path'] not in
                    ['src/app/funding/page.tsx', 'src/app/milestones/page.tsx']]
        assert [entry['path'] for entry in edge['files']] == expected and len(expected) == 9
        for entry in edge['files']:
            assert entry['encoding'] == 'lines', 'No scientific/source fixtures are generated'
            if entry['path'] not in CONFLICT_COUNTS:
                assert entry == next(previous for previous in old['files'] if previous['path'] == entry['path'])
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(generated.read_bytes())
        # #155 is newer than the existing neuron/CorTec main layers. Its one
        # overlapping copy file needs a separate exact main-only edge, not a
        # refreshed historical copy lock or scientific/source fixture.
        publication_edge = directory / 'publication-edge.json'
        subprocess.run(['node', 'scripts/qa/build-reviewed-delta.mjs', '--base-dir', str(directory / 'base'),
                        '--candidate-dir', str(directory / 'main'), '--baseline-sha', BASE,
                        '--output', str(publication_edge), 'src/components/publication-charts.tsx'], cwd=ROOT, check=True)
        publication_output = output.with_name('pr144-publication-copy-main-delta-20261130.json')
        publication_output.write_bytes(publication_edge.read_bytes())
        # Additional bounded ledger/code edges for the frozen title + neuron
        # binding + style source. These are accepted Git objects, not worktree
        # snapshots; no data, source catalogue or scientific fixture is emitted.
        frozen = '99a42ea8ac8962ed6a1262a2d00557ef659a8869'
        assert git('merge-base', MERGE, frozen).decode().strip() == MERGE
        def fixed_edge(name, before, after, names):
            for side, ref in [('left', before), ('right', after)]:
                for path in names:
                    target = directory / name / side / path
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(blob(ref, path))
            target = directory / (name + '.json')
            subprocess.run(['node', 'scripts/qa/build-reviewed-delta.mjs', '--base-dir', str(directory / name / 'left'),
                            '--candidate-dir', str(directory / name / 'right'), '--baseline-sha', before,
                            '--output', str(target), *names], cwd=ROOT, check=True)
            value = json.loads(target.read_text())
            assert [entry['path'] for entry in value['files']] == names
            assert all(entry['encoding'] == 'lines' for entry in value['files'])
            output.with_name(name + '.json').write_bytes(target.read_bytes())
        fixed_edge('pr144-neuron-main-integration-20261130', MAIN, MERGE,
                   ['src/lib/field-velocity/navigation.ts', 'src/lib/chart-export.ts', 'src/lib/neuron-reference-url.ts'])
        fixed_edge('pr144-copy-runtime-delta-20261130', MERGE, frozen,
                   ['src/components/draft-chart-plot.tsx', 'src/components/draft-chart-plot.css', 'src/components/performance-curves.tsx',
                    'src/components/publication-charts.tsx', 'src/lib/chart-export.ts'])
        print('Verified all 49 compositions against the fixed accepted merge; wrote exact PR/main/publication/frozen-runtime code-only edges.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=ROOT / 'tests/fixtures/pr144-main-copy-integration-20261130.json')
    build(parser.parse_args().output)
