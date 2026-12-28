/**
 * Fake WPGraphQL endpoint for tests/next/run.sh. Plain Node, no dependencies.
 *
 * Control (GET):
 *   /state    current version and mode
 *   /bump     increase the version
 *   /break    GraphQL answers with an error (HTTP 200)
 *   /repair   GraphQL answers normally again
 *
 * GraphQL (POST, any path): a query containing PostBySlug gets data.post,
 * every other query gets data.posts. The post title and first source title
 * carry the version: title-v<N>, src-v<N>.
 */
import http from 'node:http';

const port = Number(process.env.CMS_PORT);
if (!Number.isInteger(port) || port <= 0) {
  throw new Error('CMS_PORT must be a positive integer');
}

const state = { version: 1, mode: 'ok' };

function currentPost() {
  const v = state.version;
  return {
    id: 'alpha',
    databaseId: 1,
    slug: 'alpha',
    title: `title-v${v}`,
    sources: [{ title: `src-v${v}` }],
  };
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');

  if (req.method === 'GET') {
    switch (url.pathname) {
      case '/state':
        return sendJson(res, 200, state);
      case '/bump':
        state.version += 1;
        return sendJson(res, 200, state);
      case '/break':
        state.mode = 'broken';
        return sendJson(res, 200, state);
      case '/repair':
        state.mode = 'ok';
        return sendJson(res, 200, state);
      default:
        return sendJson(res, 404, { error: 'not found' });
    }
  }

  if (req.method === 'POST') {
    if (state.mode === 'broken') {
      return sendJson(res, 200, {
        errors: [{ message: 'Internal server error' }],
        data: null,
      });
    }

    let query;
    try {
      query = JSON.parse(await readBody(req)).query ?? '';
    } catch {
      return sendJson(res, 400, { errors: [{ message: 'Invalid JSON body' }] });
    }

    const post = currentPost();
    if (String(query).includes('PostBySlug')) {
      return sendJson(res, 200, { data: { post } });
    }
    return sendJson(res, 200, {
      data: {
        posts: {
          nodes: [post],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      },
    });
  }

  return sendJson(res, 405, { error: 'method not allowed' });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`fake WPGraphQL listening on 127.0.0.1:${port}`);
});
