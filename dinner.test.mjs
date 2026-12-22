import test from 'node:test';
import assert from 'node:assert/strict';
import { dinner } from './dinner.mjs';

const env = { CF_ACCOUNT_ID:'account', CF_API_KEY:'cloud', GITHUB_TOKEN:'github',
  GITHUB_REPOSITORY:'owner/repo', GITHUB_RUN_ID:'111', GITHUB_RUN_ATTEMPT:'2' };
const meal = {menu:'김치찌개',reason:'칼칼한 국물',side:'달걀말이',description:'kimchi stew'};
for (const response of [meal, JSON.stringify(meal)]) {
  test('메뉴와 이미지 연결, 한국 날짜 및 인증 분리 ' + typeof response, async () => {
    const calls = [];
    const results = [{result:{response}}, {result:{image:'/9j/2Q=='}},
      {commit:{sha:'abc'}}, {html_url:'issue-link'}];
    const mock = async (url, options) => {
      calls.push({url,...options,body:JSON.parse(options.body)});
      return Response.json(results.shift());
    };
    assert.equal(await dinner(env,mock,new Date('2026-12-21T15:00:00Z')), 'issue-link');
    const [text,photo,upload,issue] = calls;
    assert.equal(calls.length,4);
    assert.match(text.body.messages[0].content,/2026-12-22/);
    assert.match(photo.body.prompt,/kimchi stew/);
    assert.equal(upload.method,'PUT');
    assert.match(upload.url,/contents\/images\/2026-12-22-111-2.jpg$/);
    assert.match(issue.body.title,/김치찌개/);
    assert.match(issue.body.body,/raw.githubusercontent.com\/owner\/repo\/abc\/images\/2026-12-22-111-2.jpg/);
    assert.match(issue.body.body,/달걀말이/);
    for (const call of calls) assert.equal(call.headers.Authorization,
      call.url.startsWith('https://api.github.com/')?'Bearer github':'Bearer cloud');
  });
}
test('설정 누락 시 외부 요청 차단', async () => {
  await assert.rejects(dinner({...env,CF_API_KEY:''},assert.fail),/CF_API_KEY/);
});
test('잘못된 이미지로 이슈를 생성하지 않음', async () => {
  let count=0;
  await assert.rejects(dinner(env,async()=>Response.json({result:++count===1?{response:meal}:{image:'bad'}})),/이미지 형식/);
  assert.equal(count,2);
});
test('호출 한도 초과 시 즉시 중단', async () => {
  await assert.rejects(dinner(env,async()=>new Response('',{status:429})),/429/);
});
