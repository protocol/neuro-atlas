import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {commentsDatabaseFixture} from './comments-database-fixture.mjs';
// Each node:test file runs in an isolated process; import after setting the actual mounted base path.
process.env.NEXT_PUBLIC_BASE_PATH = '/neuro-atlas';
const {createLabosSignIn} = await import('../src/lib/labos-sign-in/server.ts');
const {createCommentRoutes} = await import('../src/lib/comments/server.ts');
const {createCommentStore} = await import('../src/lib/comments/store.ts');
const base = '/neuro-atlas';

const preview = 'https://neuro-atlas-git-feat-field-velocity-chart-comments-protocol.vercel.app';
const live = 'https://www.plneuro.xyz';
const devIdentity = 'https://directoryv2.dev.os.pl.xyz';
const env = {
  VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'feat/field-velocity-chart-comments',
  ATLAS_COMMENTS_STAGING: 'true', ATLAS_COMMENTS_ENABLED: 'true', LABOS_SIGN_IN_ENABLED: 'true',
  LABOS_SIGN_IN_ORIGIN: devIdentity, LABOS_API_ORIGIN: 'https://dev-directory.os.pl.xyz',
  LABOS_STAGING_INTEGRATION_KEY: 'synthetic-test-only', LABOS_STAGING_SESSION_SECRET: 'synthetic-staging-session-secret-only-011',
};
const make = (host, path, options) => new Request(`${host}${base}/api/${path}`, options);
const pair = value => value.split(';',1)[0];
const chart = 'latency-compression';

test('staging uses the registered preview callback and a session can post and reload a persisted comment', async t => {
  const pg = await PGlite.create();
  t.after(() => pg.close());
  await pg.exec(await readFile(new URL('../db/comments/001-comments.sql', import.meta.url), 'utf8'));
  const store = createCommentStore(commentsDatabaseFixture(pg));
  const signIn = createLabosSignIn({env, fetch: async (url, settings) => {
    assert.equal(url, 'https://dev-directory.os.pl.xyz/v1/integrations/sign-in/redeem');
    assert.equal(settings.headers.Authorization, 'Bearer synthetic-test-only');
    return Response.json({memberUid:'staging-fixture', name:'Staging fixture'});
  }});
  const start = await signIn.start(make(preview, 'labos/start'));
  assert.equal(start.status, 302, 'preview returns a LabOS authorization redirect');
  const location = new URL(start.headers.get('location'));
  assert.equal(location.origin, devIdentity);
  assert.equal(location.searchParams.get('redirect_uri'), `${preview}/neuro-atlas/api/labos/callback`);
  const stateCookie = start.headers.getSetCookie()[0];
  assert.match(stateCookie, /HttpOnly; SameSite=Lax; Secure$/);
  const done = await signIn.callback(make(preview, `labos/callback?state=${location.searchParams.get('state')}&code=synthetic`, {headers:{Cookie:pair(stateCookie)}}));
  assert.equal(done.status, 200);
  const Cookie = pair(done.headers.getSetCookie()[0]);
  const routes = createCommentRoutes({env:{...env, ATLAS_COMMENTS_MODERATOR_UIDS:'staging-fixture'}, store, signIn});
  const init = {method:'POST', headers:{Origin:preview, Cookie, 'Content-Type':'application/json'}, body:JSON.stringify({chart, body:'Disposable staging test comment'})};
  assert.equal((await routes.create(make(preview, 'comments', init))).status, 201);
  const reloaded = await routes.list(make(preview, `comments?chart=${chart}`, {headers:{Cookie}}));
  const thread = await reloaded.json();
  assert.equal(thread.canModerate, false, 'a production moderator list never applies to staging');
  const stagingRole = createCommentRoutes({env:{...env, ATLAS_COMMENTS_STAGING_MODERATOR_UIDS:'staging-fixture'}, store, signIn});
  assert.equal((await (await stagingRole.list(make(preview, `comments?chart=${chart}`, {headers:{Cookie}}))).json()).canModerate,true);
  assert.equal(thread.comments[0].body, 'Disposable staging test comment');
  assert.equal(thread.comments[0].author, 'Staging fixture');
  await pg.exec(await readFile(new URL('../db/comments/002-moderation.sql', import.meta.url), 'utf8'));
  const other = await store.add({chart,parentId:null,authorUid:'another-fixture',authorName:'Other fixture',body:'Other comment',pin:null,view:null});
  const remove = (routes, id) => routes.remove(make(preview, `comments/${id}`, {method:'DELETE',headers:{Origin:preview,Cookie}}),id);
  assert.equal((await remove(routes,other)).status,404);
  assert.equal((await remove(stagingRole,other)).status,204);
  assert.equal((await remove(routes,thread.comments[0].id)).status,204);
  assert.deepEqual((await pg.query('SELECT comment_id, moderator_uid FROM atlas_comments.moderation_log')).rows,[{comment_id:other,moderator_uid:'staging-fixture'}]);
  const logout = await signIn.signOut(make(preview, 'labos/sign-out', {method:'POST', headers:{Origin:preview, Cookie}}));
  assert.equal(logout.status, 204);
});

test('staging is confined to one Vercel branch and fails closed until dev credentials and its own database are configured', async () => {
  const liveSignIn = createLabosSignIn({env:{...env, ATLAS_COMMENTS_STAGING:undefined, VERCEL_ENV:undefined,
    LABOS_INTEGRATION_KEY:'synthetic-for-live', LABOS_SESSION_SECRET:'synthetic-live-session-secret-only-011'}});
  assert.equal((await liveSignIn.start(make(live, 'labos/start'))).status, 503);
  for (const changes of [{VERCEL_ENV:'production'}, {VERCEL_GIT_COMMIT_REF:'main'}, {VERCEL:undefined}, {ATLAS_COMMENTS_STAGING:undefined}, {LABOS_STAGING_INTEGRATION_KEY:undefined, LABOS_INTEGRATION_KEY:'synthetic-for-live'}, {LABOS_API_ORIGIN:'https://directory.os.pl.xyz'}]) {
    const signIn = createLabosSignIn({env:{...env, ...changes}});
    assert.ok([403,503].includes((await signIn.start(make(preview, 'labos/start'))).status));
  }
  const signIn = createLabosSignIn({env});
  for (const host of [live, 'https://another-preview.vercel.app']) {
    assert.equal((await signIn.start(make(host, 'labos/start'))).status, 403);
    assert.equal((await signIn.callback(make(host, 'labos/callback'))).status, 403);
  }
  const routes = createCommentRoutes({env:{...env, ATLAS_COMMENTS_DATABASE_URL:'postgres://invalid/live'}, signIn});
  assert.equal(routes.enabled, false);
  assert.equal((await routes.list(make(live, `comments?chart=${chart}`))).status, 403);
  assert.equal((await routes.create(make(preview, 'comments', {method:'POST', headers:{Origin:live}}))).status, 403);
});
