import { appendFile } from 'node:fs/promises';
import { randomInt } from 'node:crypto';

const textModel = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const imageModel = '@cf/black-forest-labs/flux-1-schnell';
const cuisines = ['한식', '일식', '중식', '양식', '동남아 요리', '분식'];

function photo(data) {
  const bytes = Buffer.from(data, 'base64');
  const header = bytes.subarray(0, 8).toString('hex');
  if (header.startsWith('ffd8ff')) return 'jpg';
  if (header === '89504e470d0a1a0a') return 'png';
  if (header.startsWith('52494646') && bytes.toString('ascii',8,12) === 'WEBP') return 'webp';
  throw new Error('이미지 형식을 확인할 수 없습니다.');
}

export async function dinner(env, request = fetch, now = new Date()) {
  for (const key of ['CF_ACCOUNT_ID','CF_API_KEY','GITHUB_TOKEN','GITHUB_REPOSITORY','GITHUB_RUN_ID','GITHUB_RUN_ATTEMPT']) {
    if (!env[key]?.trim()) throw new Error('설정 누락 — ' + key);
  }
  const account = env.CF_ACCOUNT_ID.trim();
  if (!/^[a-f0-9]{32}$/i.test(account)) {
    throw new Error('CF_ACCOUNT_ID에는 Cloudflare 계정 ID 32자리만 입력하세요.');
  }
  const token = env.CF_API_KEY.trim().replace(/^Bearer\s+/i, '').trim();
  if (!token || /[\s"']/.test(token) || /^Bearer$/i.test(token)) {
    throw new Error('CF_API_KEY 형식 오류 — API 토큰만 따옴표 없이 입력하세요.');
  }
  const repo = env.GITHUB_REPOSITORY;
  const date = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(now);
  const id = env.GITHUB_RUN_ID + '-' + env.GITHUB_RUN_ATTEMPT;
  async function send(url, token, data, stage, method = 'POST') {
    const result = await request(url, {
      method, redirect:'error', signal:AbortSignal.timeout(120000),
      headers: { Authorization:'Bearer ' + token.trim(), 'Content-Type':'application/json' },
      body:JSON.stringify(data),
    });
    if (stage.startsWith('@cf/') && [401,403].includes(result.status)) {
      // Only expose numeric provider codes, never request headers or raw responses.
      const payload = await result.json().catch(() => null);
      const code = payload?.errors?.[0]?.code;
      const suffix = Number.isSafeInteger(code) ? ' / CF ' + code : '';
      throw new Error(stage + ' 인증 실패 (HTTP ' + result.status + suffix +
        ') — CF_API_KEY는 Global API Key가 아닌 API Token이어야 합니다. 토큰 만료, 계정 범위, Workers AI Read/Edit 권한을 확인하세요.');
    }
    if (!result.ok) throw new Error(stage + ' 실패 (HTTP ' + result.status + ')');
    const json = await result.json();
    if (json.success === false) throw new Error(stage + ' 실패');
    return json;
  }
  async function ai(model, data) {
    const url = 'https://api.cloudflare.com/client/v4/accounts/' +
      account + '/ai/run/' + model;
    return (await send(url, token, data, model)).result;
  }
  const category = cuisines[randomInt(cuisines.length)];
  const fields = ['menu','reason','side','description'];
  const answer = await ai(textModel, {
    messages:[{role:'user',content:[
      date + ' 저녁으로 한국에서 흔히 먹을 수 있는 ' + category + ' 한 가지를 추천해 줘.',
      'menu는 한국어 메뉴명, reason은 맛과 식감 중심의 한국어 추천 이유 두 문장,',
      'side는 잘 어울리는 곁들임 한 가지를 한국어로 써 줘.',
      'description은 같은 메인 요리의 영문명과 재료, 색깔, 담는 방법을 영어로 묘사해 줘.',
      '각 필드는 마크다운과 링크 없이 작성해 줘.'
    ].join(' ')}],
    max_tokens:600,
    response_format:{type:'json_schema', json_schema:{
      type:'object', required:fields,
      properties:Object.fromEntries(fields.map(key=>[key,{type:'string'}]))
    }}
  });
  const raw = answer?.response ?? answer;
  const item = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!fields.every(key=>typeof item?.[key] === 'string' && item[key].trim())) {
    throw new Error('메뉴 응답이 불완전합니다.');
  }
  const clean = text => text.replace(/[\r\n]+/g,' ').replace(/[@<>\[\]]/g,'').trim();
  const name = clean(item.menu).slice(0,80);
  const image = await ai(imageModel, {
    prompt: 'Editorial food photograph of ' + item.description.slice(0,600) +
      '. Close-up, appetizing, warm side lighting, natural textures, ceramic plate on a wooden table, no text, no people.',
    steps:4
  });
  if (!image?.image) throw new Error('이미지 생성 결과가 비었습니다.');
  const path = 'images/' + date + '-' + id + '.' + photo(image.image);
  const api = 'https://api.github.com/repos/' + repo;
  const saved = await send(api + '/contents/' + path, env.GITHUB_TOKEN, {
    message:'Save dinner photo for ' + date + ' (' + id + ')', content:image.image
  }, 'GitHub 이미지 저장', 'PUT');
  if (!saved.commit?.sha) throw new Error('이미지 커밋을 확인하지 못했습니다.');
  const src = 'https://raw.githubusercontent.com/' + repo + '/' + saved.commit.sha + '/' + path;
  const issue = await send(api + '/issues', env.GITHUB_TOKEN, {
    title:'[' + date + '] 오늘 저녁은 ' + name + ' 🍽️',
    body:[
      '## ' + name,
      '![' + name + ' AI 생성 예시](' + src + ')',
      '### 오늘 이 메뉴를 고른 이유',
      clean(item.reason),
      '**같이 먹으면 좋은 메뉴**  ' + clean(item.side),
      '---',
      '_Cloudflare Workers AI로 생성한 추천과 예시 이미지입니다._'
    ].join('\n\n')
  }, 'GitHub 이슈 등록');
  return issue.html_url;
}

if (import.meta.main) {
  try {
    const url = await dinner(process.env);
    console.log('등록 완료', url);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,
      '[오늘 저녁 메뉴 확인하기](' + url + ')\n');
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'AI 또는 API 응답 JSON 형식 오류' : error.message);
    process.exitCode = 1;
  }
}
