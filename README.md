# AI가 빼놓은 답

AI에게 받은 추천 답을 붙여 넣으면, **다른 AI들은 말했는데 그 답에서 빠진 제품**을 찾아 주는 모바일 웹입니다. AI 추천만 보고 물건을 사기 직전에 씁니다.

1. ChatGPT 같은 AI에게 받은 추천 답을 붙여 넣습니다.
2. 어떤 물건인지 알아내고, 두 곳 이상의 AI가 말했는데 그 답에서 빠진 제품을 보여줍니다.
3. 빠진 제품까지 비교해 달라는 말을 복사해 쓰던 AI에 다시 묻습니다.

붙여 넣은 글은 기기 안에서만 확인하고, 보내거나 저장하지 않습니다. 받은 답이 없으면 물건과 AI를 골라서 볼 수 있습니다.

GenRank.com 개발·영상 공모전 2027 개발 부문 출품작입니다.

- 작품 주소: https://kangdh0331.github.io/missed-by-ai/
- 시연 영상: (촬영 후 적기)

## 정말 도움이 되나요?

### 빠진 제품을 보여주면 덜 놓치나

지난주(2026-12-20) 답으로 목록을 만들고 이번 주(2026-12-27) 답으로 채점했습니다. 질문 98개에서 AI 두 곳 이상이 말한 답 중 놓친 비율입니다.

| 방법 | 놓친 답 |
|---|---|
| AI 한 곳에만 묻기 | 52.0% |
| 더 묻지 않고 빼놓은 답 목록 보기 | 26.4% |
| 아무 AI나 한 곳 더 묻기 | 26.2% |

목록만 봐도 AI 한 곳에 더 묻는 만큼 놓친 답이 줄었습니다. 세 곳 이상이 말한 빼놓은 답은 83%가 다음 주에도 나왔습니다. 한 주만 비교한 결과이며 `scripts/check_benefit.py`로 다시 계산할 수 있습니다.

### 붙여 넣은 답을 제대로 읽나

규칙을 만들 때 보지 않은 물건들의 지난주 실제 AI 답변 384개로 채점했습니다(`scripts/check_match.mjs`).

- 답에 있는 제품 이름을 찾은 비율: 87.3%
- 찾은 이름이 GenRank가 센 것과 같은 비율: 80.1% (시리즈 이름처럼 더 넓은 이름을 함께 찾는 경우가 있습니다)
- 어떤 물건의 답인지 맞힌 비율: 92.7%

채점한 뒤 `Flip`과 `플립`처럼 제품군 이름의 한글·영어 표기를 더 맞췄습니다. 같은 답변으로 다시 채점하면 88.4%, 80.6%, 93.0%이지만, 이 물건들의 이름을 보고 고친 뒤라 처음 점수를 앞에 적었습니다.

틀리면 화면에서 물건을 바꾸거나 찾은 이름을 고칠 수 있습니다. 지금은 정해 둔 물건만 압니다.

## 데이터

**출처: [GenRank.com](https://www.genrank.com/)**

같은 질문에 AI 6곳이 한 답이 있어야만 누가 무엇을 놓쳤는지 알 수 있습니다. GenRank 데이터가 없으면 이 서비스는 만들 수 없습니다.

| 사용한 API | 쓰임 |
|---|---|
| `/api/v2/runs` | 측정이 끝난 최신 주 확인 |
| `/api/v2/models` | 측정하는 AI 목록 |
| `/api/v2/categories` | 주제 찾기 |
| `/api/v2/categories/{key}/questions` | 사기 전에 묻는 질문 찾기 |
| `/api/v2/questions/results` | 질문별 AI 답변에 나온 이름 |
| `/api/v2/questions/{slug}/results` | 지난주 답변 (검증용) |
| `/api/v2/entities/{id}` | 영어 이름의 한글 표기 |

1. `scripts/fetch.py`가 필요한 질문의 답변만 받아 `data/raw/`에 저장합니다. 원본은 저장소에 올리지 않습니다.
2. `scripts/build_data.py`가 이름마다 그 이름을 말한 AI를 모아 `web/data/items.json`을 만듭니다. 실패한 답변은 세지 않고, 같은 제품의 다른 이름은 `data/aliases.csv`로 합칩니다.
3. 화면은 이 JSON만 읽습니다. 빼놓은 답을 찾는 규칙은 `web/src/pick.js`, 붙여 넣은 글에서 이름을 찾는 규칙은 `web/src/match.js`에 있습니다.

많이 나온 답이 더 좋은 제품이라는 뜻은 아닙니다. AI는 물을 때마다 다르게 답할 수 있습니다.

## 실행

Python 3.10 이상과 Node.js 22 이상이 필요합니다.

```
# .env.example을 .env로 복사하고 키를 넣은 뒤
python scripts/fetch.py questions    # 질문 목록
python scripts/fetch.py answers      # data/questions.csv의 답변
python scripts/fetch.py aliases      # 한글 표기
python scripts/build_data.py         # 화면용 JSON. 후보까지 보려면 --preview
python scripts/check_benefit.py 2026-12-20   # 지난주 답으로 검증
node scripts/check_match.mjs 2026-12-20      # 이름 찾기 채점

cd web
npm ci
npm run dev                          # 후보까지 보는 내부 확인용 (build_data.py --preview 먼저)
npm run build                        # SITE_URL 환경 변수에 배포 주소가 필요
```

시험: `python -m unittest discover tests`, `cd web && npm test`

## 사용한 AI 도구

- Claude Code: 기획 보조, 데이터 수집·가공 코드, 화면 코드와 그림, 시험 코드, 문서 초안을 작성했습니다.
- 만든 사람: 주제 결정, 질문과 합칠 이름 승인, 배포와 영상 제작을 맡습니다.

## 외부 자료

- 글꼴: [Jua](https://fonts.google.com/specimen/Jua) (Google Fonts)
- 라이브러리: Vue, Vite
- 얼굴 그림은 직접 만든 SVG이며, 각 AI 회사의 로고가 아닙니다.
