const { execFileSync } = require('node:child_process');

// GitHub status, not version syntax, decides which rolling tags may move.
function releaseTags(stable, edge) {
  const { RELEASE_NODE_ID, GITHUB_SERVER_URL } = process.env;
  if (!RELEASE_NODE_ID) throw new Error('release event is missing its GitHub node ID');

  const query =
    'query($id: ID!) { node(id: $id) { __typename ... on Release { isLatest isPrerelease } } }';
  const response = JSON.parse(
    execFileSync(
      'gh',
      [
        'api',
        'graphql',
        '--hostname',
        new URL(GITHUB_SERVER_URL).host,
        '-f',
        `query=${query}`,
        '-F',
        `id=${RELEASE_NODE_ID}`,
      ],
      { encoding: 'utf8' },
    ),
  );
  const release = response.data?.node;
  if (
    response.errors?.length ||
    release?.__typename !== 'Release' ||
    typeof release.isLatest !== 'boolean' ||
    typeof release.isPrerelease !== 'boolean'
  ) {
    throw new Error('GitHub did not return a valid release status');
  }
  if (release.isPrerelease) {
    if (edge === stable || edge === 'latest')
      throw new Error('Prereleases cannot move stable tags');
    return [edge];
  }
  return release.isLatest ? [stable, edge] : [];
}

function registryTags(stable = 'latest', edge = 'edge') {
  const tags = releaseTags(stable, edge);
  if (tags.length) return tags;

  // Both CLIs default to latest without explicit tags. Use one tag per release instead.
  const id = process.env.RELEASE_ID;
  if (!/^[0-9]+$/.test(id)) throw new Error('Missing or invalid GitHub release ID');
  const tag = `release-${id}`;
  if (tag === stable || tag === edge)
    throw new Error('Release tag conflicts with configured channel');
  return [tag];
}

module.exports = { releaseTags, registryTags };
