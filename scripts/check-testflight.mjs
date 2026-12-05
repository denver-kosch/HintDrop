import { testflightConfig } from './testflightConfig.cjs';

const { api, invite } = testflightConfig({ ...process.env, EXPO_PUBLIC_HINTDROP_EMAIL_ONLY: '1' });
const request = url => fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: 'manual',
});

const health = await request(api + '/healthz');
if (!health.ok || (await health.json().catch(() => null))?.status !== 'ok') {
    throw new Error('The public API health check failed.');
}
const lists = await request(api + '/lists');
if (lists.status !== 401) throw new Error('The public lists route did not require sign-in.');
for (const path of ['/admin/', '/admin/api/me']) {
    const result = await request(api + path);
    if (![403, 404].includes(result.status)) throw new Error('Keep ' + path + ' off the public API host.');
}
const landing = await request(invite + '/invite/');
if (!landing.ok || !landing.headers.get('content-type')?.includes('text/html')) {
    throw new Error('The public invitation page is not serving HTML.');
}
console.log('API, sign-in requirement, private admin paths, and the invitation page passed preflight.');
