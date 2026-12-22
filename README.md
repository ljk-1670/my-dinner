# 🍽️ my-dinner

[오늘 저녁 추천 실행](https://github.com/ljk-1670/my-dinner/actions/workflows/dinner.yml) · [추천 기록](https://github.com/ljk-1670/my-dinner/issues)

## 처음 한 번 설정

[Repository secrets](https://github.com/ljk-1670/my-dinner/settings/secrets/actions)에 두 값을 추가합니다.

| 이름 | 값 |
| --- | --- |
| `CF_ACCOUNT_ID` | Cloudflare 계정 ID |
| `CF_API_KEY` | [Workers AI REST API용 API 토큰](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) 원문. Bearer 접두사 없이 등록합니다. Global API Key는 사용할 수 없습니다. |

## 실행

Actions에서 **오늘의 저녁 메뉴 → Run workflow → main → Run workflow**를 선택합니다. 수동 실행만 지원하며 실행할 때마다 이슈 하나와 이미지 파일 하나를 추가합니다. 실행 결과 요약에서 이슈로 이동할 수 있습니다.

1. Node.js 24에서 한식, 일식, 중식, 양식, 동남아 요리, 분식 중 하나를 무작위 선택합니다.
2. Llama 3.3 70B Instruct FP8 Fast가 한국 날짜 기준으로 메뉴, 추천 이유, 곁들임과 영문 사진 설명을 작성합니다.
3. FLUX.1 schnell이 해당 설명으로 음식 이미지 한 장을 생성합니다.
4. 기본 브랜치의 `images/`에 이미지를 커밋하고 해당 커밋에 고정된 이미지 링크를 이슈 본문에 삽입합니다.

저장소는 공개 상태를 전제로 합니다. 기본 브랜치에 대한 Actions 쓰기와 Issues 기능이 필요합니다. GitHub 토큰은 자동 제공됩니다. 이슈 생성 단계만 실패하면 앞서 저장된 이미지는 남습니다.

## 비용과 테스트

[Workers AI 무료 제공량과 요금](https://developers.cloudflare.com/workers-ai/platform/pricing/)은 계정의 다른 작업과 공유합니다. 유료 플랜은 무료량을 초과하면 과금될 수 있습니다.

Node.js 24에서 `node --test`를 실행하면 외부 서비스 호출 없이 테스트합니다. HTTP 401/403은 토큰과 권한, 429는 호출 제한과 잔여 할당량을 확인하세요.
