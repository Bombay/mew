# Mew — AI-Native Knowledge Wiki

> 작은 지식 조각이 쌓여 거대한 산호초가 된다.

## 구조

```
플러그인 (소프트웨어)              저장소 (데이터)
├── 위키 관리 방법을 안다          ├── 지식 데이터
├── 업데이트로 기능 개선           ├── 이 위키만의 커스텀 규칙
├── 스킬, 훅, 템플릿 포함          └── Git으로 버전 관리
└── 사용자는 설치만 하면 됨
```

## 플러그인

Claude Code 플러그인. TypeScript.

### 스킬
- `/mew:setup` — 위키 생성/참여
- `/mew:ingest` — 원본 수집 (raw/에 저장)
- `/mew:absorb` — 흡수 (raw → wiki 의미 통합)
- `/mew:query` — 질문 + 유의미한 답변은 위키에 기록
- `/mew:lint` — 검수 (모순, stale, 고아, 누락 참조, 데이터 갭)
- `/mew:sync` — 동기화 (git pull + commit + push)
- `/mew:status` — 통계

### 훅
- `SessionStart` — 위키 상태 한 줄 요약 주입 (<500자)
- `FileChanged(wiki/)` — 페이지 편집 시 frontmatter 검수

### 내장 지식
- 표준 디렉토리 구조
- 표준 frontmatter 스키마
- 기본 페이지 타입: person, project, process, decision, concept, era
- ingest/absorb/query/lint 절차 전체
- SSOT 규칙

## 저장소

Git 레포. 플러그인이 생성하고 관리.

### 구조

```
mew-wiki/
├── CLAUDE.md              ← 이 위키만의 커스텀 규칙 (선택)
├── index.md               ← 전체 페이지 카탈로그
├── log.md                 ← 시간순 변경 기록 (append-only)
├── _state/
│   ├── backlinks.json     ← 페이지 간 연결 그래프
│   └── absorb-log.json    ← 흡수 처리 이력
├── raw/                   ← 원본 (정보 단위로 구성)
│   ├── slack-thread-0408.md
│   └── meeting-0409/
│       ├── meeting-0409.md
│       └── whiteboard.png
├── wiki/                  ← AI가 관리하는 지식 페이지
│   └── (자연 발생)
├── .gitattributes         ← Git LFS
└── .gitignore
```

### 페이지 스키마

```yaml
---
title: 페이지 제목
type: person | project | process | decision | concept | era | (커스텀)
created: 2026-04-10T14:30:00+09:00
updated: 2026-04-10T15:45:12+09:00
owner: team-alpha
sources:
  - raw/meeting-0409/meeting-0409.md
tags: [payment, api]
summary: 한 줄 요약.
---
```

### SSOT 규칙

- 티켓 시스템 (Jira, Linear): 링크만. 상태 복사 안 함.
- 소멸 가능 소스 (Slack, Confluence, Outlook, SharePoint): raw/에 원본 복사.

### 핵심 파이프라인

```
Ingest: 원본 → raw/ (정보 단위로 구성)
Absorb: 미처리 raw → 의미 통합 → wiki/ 여러 페이지 영향 + 크로스레퍼런스
Query:  index.md → 관련 페이지 → 답변 + 유의미하면 위키에 기록
Lint:   모순, stale, 고아, 누락 참조, 데이터 갭 검사
```

### 커스텀 CLAUDE.md 예시

```markdown
# Mew Wiki: dev-division

## 커스텀 규칙
- 언어: 한국어
- 추가 페이지 타입: incident, service
- 톤: 격식체
- Jira: DEV- 프리픽스

## 팀
- owner 값: team-alpha, team-beta, shared
```

## 사용 시나리오

### 설치
```
claude plugin add mew
/mew:setup → create 또는 join
```

### 일상 (어떤 프로젝트에서든)
```
"이 회의록 위키에 넣어줘" → ingest + absorb
"결제 API 현황 알려줘"    → query (+ 결과 위키 기록)
"위키 정리해줘"           → lint
"위키 동기화"             → sync
```

### 코드 레포에서 위키 참조
```markdown
# CLAUDE.md
@~/mew/division-wiki/CLAUDE.md
```

## 설계 원칙

- 플러그인 = 소프트웨어 (관리 방법), 저장소 = 데이터 (지식)
- 사실 나열이 아닌 의미 통합
- 하나의 소스가 여러 페이지에 영향
- 쿼리 결과도 위키에 기록 (복리 축적)
- 구조는 데이터에서 자연 발생
- SSOT 존중 (티켓=링크, 나머지=복사)

## 레퍼런스

- [Karpathy — LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- [Farzaa — Personal Knowledge Wiki](https://gist.github.com/farzaa/c35ac0cfbeb957788650e36aabea836d)
