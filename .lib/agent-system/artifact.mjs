import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';

import { packFilename, parsePackResult } from '../pack-result.cjs';
import { command as runCommand, report } from './command.mjs';
import { exactVersion, packageNames, selectAgentSystem } from './selector.mjs';
import { sourceVersion, stampManifests } from './source-version.mjs';

export async function runArtifactTask({ verbose, progress = () => {}, installPlugin }) {
  const [operation, selector, selectionFile] = process.argv.slice(2);
  async function stage(name, run) {
    progress('start', name);
    const result = await run();
    progress('complete', name);
    return result;
  }
  const loglevel = verbose ? 'verbose' : 'error';
  const temporary = [];
  let artifactDirectory;
  let succeeded = false;

  function command(program, args, options = {}) {
    return runCommand(program, args, { verbose, ...options });
  }

  async function prepare() {
    progress('start', 'source-resolution', { requested: selector });
    report(`Agent System requested: ${selector}`);
    let selection = selectAgentSystem(selector);
    if (selection.mode === 'repository') {
      const checkout = mkdtempSync(join(process.env.RUNNER_TEMP, 'openclaw-source.'));
      temporary.push(checkout);
      await command('git', ['init', '--quiet', checkout]);
      await command('git', [
        '-C',
        checkout,
        'fetch',
        '--quiet',
        '--tags',
        `https://github.com/${selection.repository}.git`,
        selection.ref,
      ]);
      await command('git', ['-C', checkout, 'checkout', '--quiet', '--detach', 'FETCH_HEAD']);
      const commit = await command('git', ['-C', checkout, 'rev-parse', 'HEAD'], { capture: true });
      const provenance = `github:${selection.repository}#${commit}`;
      progress('start', 'source-resolution', { resolved: provenance });
      report(`Agent System resolved: ${provenance}`);
      selection = { ...selectAgentSystem(checkout), source: provenance, checkout };
    }
    if (selection.mode === 'source') selection.version = await sourceVersion(selection, command);
    selection.selector = selector;
    progress('complete', 'source-resolution', {
      requested: selector,
      resolved: selection.source,
      version: selection.version,
    });
    report(
      `Agent System selected: ${selection.source}; version: ${selection.version || 'from artifact'}`,
    );
    writeFileSync(selectionFile, JSON.stringify(selection), { mode: 0o600 });
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(
        process.env.GITHUB_OUTPUT,
        `selection-file=${selectionFile}\nbun-version=${selection.bunVersion || ''}\n`,
      );
    }
    // The installation phase owns a prepared repository checkout from here onward.
    temporary.length = 0;
  }

  async function install() {
    const selection = JSON.parse(readFileSync(selectionFile, 'utf8'));
    if (selection.selector !== selector || selection.mode === 'none')
      throw new Error('Agent System selection does not match the requested selector');
    if (selection.checkout) temporary.push(selection.checkout);
    progress('start', 'artifact-preparation');
    const npmVersion = await command('npm', ['--version'], { capture: true }).catch(
      () => 'unavailable',
    );
    report(`toolchain: Node ${process.version}; npm ${npmVersion}`);
    let artifact = selection.path;
    if (selection.mode !== 'tarball') {
      artifactDirectory = mkdtempSync(join(process.env.RUNNER_TEMP, 'openclaw-artifact.'));
      let packageSource = `${selection.name}@${selection.version}`;
      let cwd;
      if (selection.mode === 'source') {
        cwd = mkdtempSync(join(process.env.RUNNER_TEMP, 'openclaw-build.'));
        temporary.push(cwd);
        cpSync(selection.path, cwd, {
          recursive: true,
          verbatimSymlinks: true,
          filter: (path) => !['.git', 'node_modules', 'dist'].includes(basename(path)),
        });
        const installArgs = ['install'];
        if (existsSync(join(cwd, 'bun.lock')) || existsSync(join(cwd, 'bun.lockb')))
          installArgs.push('--frozen-lockfile');
        installArgs.push('--ignore-scripts');
        if (verbose) installArgs.push('--verbose');
        await stage('dependencies', () => command('bun', installArgs, { cwd }));
        stampManifests(cwd, selection.version);
        await stage('build', () => command('bun', ['run', 'build'], { cwd }));
        packageSource = '.';
      }
      artifact = await stage('pack', async () => {
        const archive = await command(
          'npm',
          [
            'pack',
            '--json',
            '--loglevel',
            loglevel,
            '--pack-destination',
            artifactDirectory,
            packageSource,
          ],
          { cwd, capture: true },
        );
        const pack = parsePackResult(archive, report);
        return join(artifactDirectory, packFilename(pack, report));
      });
    }
    progress('start', 'artifact-verification');
    const manifest = JSON.parse(
      await command('tar', ['-xOf', artifact, 'package/package.json'], { capture: true }),
    );
    if (
      !packageNames.includes(manifest.name) ||
      (selection.name && selection.name !== manifest.name) ||
      !exactVersion.test(manifest.version || '') ||
      (selection.version && selection.version !== manifest.version)
    )
      throw new Error('packed Agent System identity or version does not match the selection');
    progress('complete', 'artifact-verification');
    const pluginPath = await installPlugin({ artifact, manifest, command, stage });
    const outputs = {
      'agent-system-version': manifest.version,
      'agent-system-source': selection.source,
      'agent-system-artifact-path': artifact,
      'agent-system-plugin-path': pluginPath,
    };
    for (const [key, value] of Object.entries(outputs)) {
      if (/[\r\n\0]/.test(value))
        throw new Error('Agent System output must be a single-line value');
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
      appendFileSync(
        process.env.GITHUB_ENV,
        `${key.replaceAll('-', '_').toUpperCase()}=${value}\n`,
      );
    }
    console.log(`Installed Agent System ${manifest.version}`);
  }

  try {
    if (operation === 'prepare') await prepare();
    else if (operation === 'install') await install();
    else if (operation === 'cleanup') {
      const contents = readFileSync(selectionFile, 'utf8');
      const selection = contents ? JSON.parse(contents) : {};
      if (selection.checkout) temporary.push(selection.checkout);
      rmSync(selectionFile);
    } else throw new Error('expected prepare, install, or cleanup');
    succeeded = true;
  } catch (error) {
    report(`error: ${error.message}`);
    process.exitCode = error.exitCode || 1;
  } finally {
    for (const path of temporary) rmSync(path, { recursive: true, force: true });
    if (artifactDirectory && !succeeded)
      rmSync(artifactDirectory, { recursive: true, force: true });
  }
}
