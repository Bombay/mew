# Seogi (서기) — AI-Native Wiki Framework

> LLM이 직접 구축·유지하는 지식 위키 프레임워크.
> Karpathy의 LLM Wiki 사상 + Farzaa의 흡수 모델 기반.

## 철학

- 사실을 나열하지 않는다. **의미를 통합**한다.
- AI가 지루한 정리를 맡고, 인간은 사고에 집중한다.
- 외부 시스템의 진실은 존중한다 (SSOT).
- 구조는 사전 정의가 아니라 데이터에서 자연 발생한다.

---

## 용도

| 스코프 | 예시 |
|--------|------|
| **개인** | 생활 컨텍스트, 학습 기록, 개인 지식 체계 |
| **팀** | 팀 프로세스, 의사결정 기록, 프로젝트 현황 |
| **실/본부** | 크로스팀 공통 지식, 조직 차원 컨텍스트 |

---

## 아키텍처

### 워크스페이스 모델

```
~/seogi/                            ← 워크스페이스
├── .seogi.yml                      ← 설정 파일
├── division/                       ← git repo (실 전체 접근)
│   ├── schema.md
│   ├── index.md
│   ├── _backlinks.json
│   ├── _absorb_log.json
│   ├── raw-sources/
│   └── pages/
├── team-alpha/                     ← git repo (팀원만 접근)
│   ├── ...
└── team-beta/                      ← git repo (팀원만 접근)
    ├── ...
```

- 각 위키는 **독립된 Git 레포** → GitLab CE 레포 권한으로 접근 제어
- 위키 간 연결 시스템 없음 → **AI가 쿼리 시점에 런타임 연결**
- `.seogi.yml`이 워크스페이스 내 위키 목록과 조직 계층 정의

### 워크스페이스 설정

```yaml
# .seogi.yml
wikis:
  division:
    remote: git@gitlab.example.com:div-a/division-wiki.git
  team-alpha:
    remote: git@gitlab.example.com:div-a/team-alpha-wiki.git
  team-beta:
    remote: git@gitlab.example.com:div-a/team-beta-wiki.git

hierarchy:
  division:
    children: [team-alpha, team-beta]
```

---

## 단일 위키 구조

```
wiki-repo/
├── schema.md               ← AI가 읽는 운영 매뉴얼 (톤, 분류 규칙, 커스텀 설정)
├── index.md                ← 마스터 인덱스 (전 페이지 목록 + 한 줄 요약)
├── _backlinks.json         ← 역방향 연결 그래프
├── _absorb_log.json        ← 흡수 처리 이력 (어떤 raw를 처리했는지)
│
├── raw-sources/            ← 원본 보존 (커넥터가 저장)
│   ├── entries/            ← 텍스트 원본 (.md)
│   └── images/             ← 이미지 원본 (Git LFS)
│
└── pages/                  ← AI가 생성·관리하는 위키 페이지
    ├── people/
    ├── projects/
    ├── decisions/
    └── ...                 ← 디렉토리는 데이터에서 자연 발생
```

---

## 페이지 스키마

모든 위키 페이지는 YAML frontmatter 필수:

```yaml
---
title: Q2 DB 마이그레이션 계획
type: project                    # person | project | process | decision | concept | era
created: 2026-04-01
updated: 2026-04-07
sources:                         # 이 페이지의 근거가 된 원본들
  - raw-sources/entries/confluence-db-migration.md
  - raw-sources/entries/slack-infra-channel-0401.md
tags: [migration, postgres, infra]
share: team                      # team (기본) | division | public
summary: Q2에 PostgreSQL 14→16 업그레이드. 다운타임 2시간 예상.
---
```

### 페이지 타입별 구조 가이드

| 타입 | 구조 |
|------|------|
| **person** | 관계/역할 단계별 |
| **project** | 배경 → 진행 → 결과 |
| **process** | 목적 → 절차 → 예외 |
| **decision** | 맥락 → 선택지 → 결정 → 근거 |
| **concept** | 정의 → 적용 → 관련 개념 |
| **era** | 시대 배경 → 주요 사건 → 영향 |

---

## 핵심 파이프라인: ingest → absorb

### 1단계: ingest (기계적)

커넥터가 외부 소스에서 데이터를 가져와 `raw-sources/`에 저장.

```
[외부 서비스] ←MCP/CLI→ [커넥터] → raw-sources/ 에 마크다운으로 저장
```

원본 파일 frontmatter:

```yaml
---
source: confluence
source_url: https://wiki.company.com/pages/12345
ingested_at: 2026-04-07T14:30:00+09:00
title: API 설계 가이드 v2
---
```

- 파일 1개 = 소스 1개 (같은 소스 재수집 시 **덮어쓰기**)
- 변경 이력은 **Git이 추적** (스냅샷 파일 중복 생성 안 함)
- 이미지는 `raw-sources/images/`에 저장 (Git LFS)

### 2단계: absorb (지능적)

AI가 미처리 원본을 읽고 위키 페이지에 **의미 통합**.

- `_absorb_log.json`으로 처리된 원본 추적
- 새 원본 → 기존 페이지에 통합하거나 새 페이지 생성
- 업데이트된 원본 → git diff 기반으로 변경분만 위키 반영
- 이미지 → AI vision으로 분석 후 관련 페이지에 정보 통합
- 매 흡수 후 `index.md`, `_backlinks.json` 자동 갱신

---

## 커넥터

커넥터는 외부 서비스와의 **통신만** 담당. 가공/분류/위키 갱신은 프레임워크가 처리.

### 지원 커넥터

| 커넥터 | 관리 방식 | 비고 |
|--------|----------|------|
| **Jira** | 링크 참조 (live) | SSOT = Jira. 상태 복제 안 함 |
| **Confluence** | 원본 복사 + 업데이트 | 페이지 수정/삭제 가능 |
| **Slack** | 원본 복사 + 업데이트 | 메시지 삭제/편집 가능 |
| **Outlook** | 원본 복사 + 업데이트 | 메일 기반 정보 수집 |
| **SharePoint** | 원본 복사 + 업데이트 | 문서 이동/삭제 가능 |

### 커넥터 인터페이스

커넥터는 MCP 서버 또는 CLI 도구로 구현. 프레임워크가 정의하는 표준 인터페이스를 따름:

```
입력: 소스 식별자 + 옵션 (날짜 범위, 채널명 등)
출력: 마크다운 파일 (표준 frontmatter 포함) → raw-sources/에 저장
```

### 수집 트리거

- **주기적 폴링**: cron/스케줄러로 정기 수집
- **수동 명령**: `seogi ingest <connector> <options>`
- **웹훅** (미래): 외부 서비스 이벤트 → 자동 수집

---

## SSOT 원칙

```
Jira             → 위키에 복제 안 함. 링크만 참조. SSOT = Jira.
Confluence       → raw-sources/에 원본 복사. 재수집 시 덮어쓰기. Git이 이력 관리.
Slack            → 동일.
Outlook          → 동일.
SharePoint       → 동일.

원칙:
- 외부 시스템이 SSOT (Jira)면 → 링크 참조만
- 외부 시스템이 소멸 가능하면 → 원본 복사 + Git 이력
- 위키 자체 생성 지식 → 위키가 SSOT
```

---

## 접근 제어

GitLab CE 레포 권한 = 위키 접근 권한.

```
팀 위키     → 팀 멤버만 레포 접근 (Reader/Developer/Maintainer)
실 위키     → 실 전체 멤버 접근
본부 위키   → 전사 접근
```

### 팀 → 실 공유

- 사용자가 AI에게 지시: "이 내용 실 위키에도 올려줘"
- AI가 팀 위키 원본을 읽고 → 실 위키에 요약 페이지 생성
- frontmatter `share: division` 태그로 AI에게 힌트 제공 가능

### 조직 확장

```
본부 위키 ← 실A 위키 ← 팀1, 팀2 위키
                    ← 실B 위키 ← 팀3, 팀4 위키
```

`.seogi.yml`의 `hierarchy`로 계층 정의. 깊이 제한 없음.

---

## CLI 명령어

```bash
# 워크스페이스
seogi init                          # 위키 초기화 (schema, 폴더, git-lfs)
seogi clone                         # 워크스페이스 내 접근 가능한 위키 전부 클론
seogi pull                          # 모든 위키 git pull

# 핵심 파이프라인
seogi ingest <connector> [options]  # 원본 수집 → raw-sources/
seogi absorb                        # AI가 미처리 원본을 위키에 통합
seogi absorb --dry-run              # 변경 예정 사항 미리보기

# 쿼리
seogi query "질문"                   # 워크스페이스 전체 시멘틱 검색 + 답변

# 유지보수
seogi lint                          # 건강 검진 (모순, stale, 고아 페이지)
seogi cleanup                       # 품질 감사 + 자동 수정
seogi breakdown                     # 빠진 페이지/주제 탐지 + 생성 제안
seogi status                        # 통계 (페이지 수, 연결 밀도, 흡수율)
```

> CLI는 파워유저용. 대부분의 사용자는 AI 에이전트에게 자연어로 명령.
> AI가 오해 없이 읽을 수 있는 구조가 CLI 설계보다 우선.

---

## 기술 스택

| 영역 | 선택 | 이유 |
|------|------|------|
| **언어** | Python | 시멘틱 검색(FAISS), 한국어 처리(kiwipiepy), 커넥터 SDK |
| **저장소** | Git + Git LFS | 버전 추적 + 이미지 관리, GitLab CE 호환 |
| **배포** | `pip install seogi` | CLI 도구로 배포 |
| **위키 포맷** | Markdown + YAML frontmatter | AI/사람 모두 읽기 쉬움 |
| **벡터 DB** | FAISS (로컬) | 오프라인 시멘틱 검색, 의존성 최소 |
| **한국어** | kiwipiepy | 형태소 분석, 검색 품질 향상 |

---

## 설계 원칙

| 원칙 | 설명 |
|------|------|
| **AI가 접착제** | 위키 간 연결 시스템 없음. AI가 쿼리 시점에 런타임 연결 |
| **ingest ≠ absorb** | 수집은 기계적, 흡수는 지능적. 분리해서 재처리 가능 |
| **구조는 살아있다** | 디렉토리는 사전 정의 아닌 데이터에서 자연 발생 |
| **SSOT 존중** | 외부 시스템이 진실이면 링크. 소멸 가능하면 원본 복사 + 업데이트 |
| **프레임워크, 의견 아님** | 문체·분류·구조는 schema.md에서 사용자가 정의 |
| **단순함 우선** | 동기화 파이프라인, 연합 인덱스, 특수 링크 문법 없음 |

---

## 레퍼런스

- [Karpathy — LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)
- [Farzaa — Personal Knowledge Wiki Skill](https://gist.github.com/farzaa/c35ac0cfbeb957788650e36aabea836d)
