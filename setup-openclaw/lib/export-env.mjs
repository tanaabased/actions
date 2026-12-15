const resolvers = {
  OPENCLAW_STATE_DIR: 'resolveStateDir',
  OPENCLAW_CONFIG_PATH: 'resolveConfigPath',
  OPENCLAW_OAUTH_DIR: 'resolveOAuthDir',
};

export function selectExports(input = '') {
  const value = input.trim();
  if (!value || value === 'false') return [];
  if (value === 'true') return Object.keys(resolvers);
  const names = value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  for (const name of names) {
    if (!Object.hasOwn(resolvers, name)) {
      throw new Error(
        `unknown export-env name: ${name}. expected true, false or one per line from ${Object.keys(resolvers).join(', ')}`,
      );
    }
  }
  return [...new Set(names)];
}

export function resolveExports(names, env, loadSdk) {
  let sdk;
  const paths = {};
  for (const name of names) {
    const resolver = resolvers[name];
    let value = env[name];
    if (!value) {
      try {
        sdk ??= loadSdk();
        value = sdk[resolver](env);
      } catch {
        throw new Error(
          `export-env: installed openclaw/plugin-sdk/state-paths could not provide ${resolver} for ${name}`,
        );
      }
    }
    if (typeof value !== 'string' || !value || /[\r\n]/.test(value)) {
      throw new Error(`export-env: invalid path for ${name}`);
    }
    paths[name] = value;
  }
  return paths;
}
