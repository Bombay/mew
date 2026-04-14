---
name: mew:visualize
description: 위키의 온톨로지 그래프를 인터랙티브 HTML로 시각화. "위키 시각화", "그래프 보여줘" 시 사용.
allowed-tools: Read Bash(node *) Bash(open *) Write
---

# Visualize — 위키 그래프 인터랙티브 시각화

위키의 `_state/graph.json`을 인터랙티브 HTML 그래프로 변환해 브라우저에서 탐색할 수 있게 한다. 노드는 위키 페이지(인물·프로젝트·결정 등), 엣지는 페이지 간 관계(leads, affects, depends_on …)를 의미한다.

> 핵심 원칙: **그래프는 위키의 전체 구조를 한눈에 드러낸다.** 텍스트로는 보이지 않는 클러스터, 허브, 고립된 섬을 발견하는 도구다.

---

## 0단계: 위키 경로 확인

위키 경로를 아래 우선순위로 결정한다:

1. **`$MEW_WIKI_PATH` 환경변수가 설정되어 있으면 그것을 사용**한다.
2. **비어 있거나 미설정이면 현재 작업 디렉토리(pwd)를 검사**한다.
   `wiki/`, `raw/`, `_state/` 가 모두 존재하면 pwd를 위키 경로로 사용한다 (개인 시나리오).
3. pwd도 위키가 아니면 안내 후 중단한다.

> 이 PWD fallback은 개인 위키 시나리오를 위한 것이다 (위키와 코드가 같은 레포).

```bash
WIKI="${MEW_WIKI_PATH:-}"
if [ -z "$WIKI" ]; then
  if [ -d "wiki" ] && [ -d "raw" ] && [ -d "_state" ]; then
    WIKI="$(pwd)"
  else
    echo "MEW_WIKI_PATH가 설정되어 있지 않고, 현재 디렉토리도 Mew 위키가 아닙니다."
    echo "먼저 /mew:setup 으로 위키를 생성하거나 연결해주세요."
    exit 1
  fi
fi
echo "$WIKI"
```

- **MEW_WIKI_PATH도 비어있고 pwd도 위키 구조가 아님**: 사용자에게 안내하고 중단한다:
  ```
  MEW_WIKI_PATH가 설정되어 있지 않고, 현재 디렉토리도 Mew 위키가 아닙니다.
  먼저 /mew:setup 으로 위키를 생성하거나 연결해주세요.
  ```
- **경로가 존재하지 않는 디렉토리**: 사용자에게 안내하고 중단한다:
  ```
  MEW_WIKI_PATH({경로})가 존재하지 않습니다.
  /mew:setup 으로 위키를 다시 설정해주세요.
  ```
- **필수 하위 폴더(`raw/`, `wiki/`, `_state/`) 중 하나라도 없음**: 안내 후 중단:
  ```
  위키 구조가 손상되었습니다. 누락: {목록}
  /mew:setup 으로 복구하거나 수동으로 폴더를 생성해주세요.
  ```

이하 모든 단계에서 위키 경로를 `{WIKI}` 로 표기한다.

---

## 1단계: graph.json과 index.md 사전 확인

Read 도구로 아래 두 파일을 먼저 확인한다:

1. `{WIKI}/_state/graph.json` — 엣지 배열의 존재와 길이
2. `{WIKI}/index.md` — 노드 라벨/요약 매핑 소스

### 빈 그래프 처리

`graph.json`이 없거나 `edges` 배열이 비어 있으면 **렌더링 단계로 진입하지 말고** 아래 메시지로 안내한다:

```
🌱 위키 그래프가 비어 있습니다.

먼저 원본을 위키에 흡수해주세요:
  /mew:ingest — 원본 수집
  /mew:absorb — 위키에 의미 통합

흡수 과정에서 페이지 간 관계가 graph.json에 누적됩니다.
```

이 경우 2단계 이후를 건너뛰고 종료한다.

### index.md가 없을 때

`index.md`가 없거나 비어 있어도 시각화는 가능하다(노드 ID로만 라벨을 만든다). 다만 사용자에게 한 줄로 알려준다:

```
ℹ index.md를 찾지 못해 노드 라벨이 ID로만 표시됩니다.
  /mew:absorb 후 index.md가 갱신되면 더 풍부해집니다.
```

---

## 2단계: visualize.mjs 실행으로 HTML 생성

`scripts/visualize.mjs` 를 호출해 그래프 HTML을 생성한다. 스크립트가 graph.json + index.md 파싱, 노드 추출, vis-network 기반 HTML 빌드까지 모두 수행한다.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/visualize.mjs ${WIKI}
```

성공 시 표준출력으로 다음을 출력한다:

```
graph.html 생성 완료: {WIKI}/_state/graph.html
  nodes: {N}
  edges: {M}
  types: person, org, project, ...
```

생성된 결과물은 `{WIKI}/_state/graph.html` 단일 파일이다(자기완결형 HTML, vis-network는 CDN에서 로드).

### 실패 처리

스크립트가 비정상 종료(exit code != 0)하면 그 stderr 메시지를 그대로 사용자에게 보여주고 중단한다. 흔한 원인:

| Exit | 원인 | 안내 |
|------|------|------|
| 2    | graph.json 없음 | `/mew:absorb` 권장 |
| 3    | graph.json 파싱 실패 | 수동으로 graph.json 점검 (JSON 형식 오류) |
| 4    | edges 배열이 비어 있음 | `/mew:absorb` 권장 |

---

## 3단계: 브라우저에서 열기

생성된 HTML을 OS 기본 브라우저로 연다.

```bash
# macOS
open ${WIKI}/_state/graph.html

# Linux
xdg-open ${WIKI}/_state/graph.html

# Windows (Git Bash / WSL)
start ${WIKI}/_state/graph.html
```

플랫폼은 `uname` 으로 감지하거나, 첫 명령이 실패하면 다음 명령을 시도하는 방식으로 폴백한다. 헤드리스 환경(예: SSH)에서 브라우저가 없으면 열기 단계는 건너뛰고 파일 경로만 안내한다.

---

## 4단계: 결과 보고

사용자에게 아래 형식으로 깔끔하게 보고한다:

```
📊 위키 그래프 시각화 완료

  파일 위치 : {WIKI}/_state/graph.html
  노드 수   : {N}개
  엣지 수   : {M}개
  타입 분포 : person {n1}, project {n2}, decision {n3}, ...

🖱  사용법
  • 검색         : 좌측 상단 검색창에 노드 이름 입력 → 실시간 필터
  • 타입 필터    : 우측 상단 체크박스로 타입별 토글 (예: incident만 보기)
  • 클릭         : 노드 클릭 → 좌측 하단에 요약·메타 표시
  • 더블클릭     : 노드 더블클릭 → 해당 위키 페이지를 새 탭으로 열기
  • 드래그       : 노드를 잡아당겨 레이아웃 수동 조정
  • 휠 / 트랙패드 : 줌 인·아웃, 우클릭 드래그로 패닝

💡 팁
  • 새 페이지를 흡수한 뒤에는 /mew:visualize 를 다시 실행해 그래프를 갱신하세요.
  • graph.html 은 자기완결형 단일 파일이라 누구에게 공유해도 됩니다 (인터넷 연결만 있으면 vis-network CDN으로 렌더링).
```

타입별 카운트는 스크립트 stdout에서 그대로 가져오거나, 보고 단계에서 graph.json/index.md를 다시 훑어 직접 집계해도 된다.

---

## 주의사항

- **graph.html 은 git에 커밋하지 않는다.** 템플릿 `.gitignore` 에 등록되어 있다. 사용자 위키에도 동일 규칙이 들어가 있는지 한 번 확인해주면 친절하다.
- **노드 ID 형식 가정**: ID는 `{type-dir}/{slug}` 꼴(예: `people/alice`, `projects/grpc-migration`)이라고 가정한다. 다른 형식이면 type이 `unknown` 으로 떨어지고 회색 점으로 표시된다.
- **인터넷이 필요하다**: vis-network.js 를 CDN에서 가져온다. 오프라인 환경에서 열면 흰 화면이 뜬다. 이 경우 사용자에게 인터넷을 켜달라고 안내하거나, 향후 확장으로 vis-network 로컬 번들을 고려한다.
- **개인 정보 노출 주의**: graph.html 을 외부에 공유하면 위키의 페이지 이름·요약·관계가 모두 노출된다. 민감한 위키는 외부 공유 전 한 번 더 확인한다.
- **재실행 안전**: 같은 위키에 대해 여러 번 실행해도 안전하다. 매 실행마다 `_state/graph.html` 을 덮어쓴다.
