---
name: mew:setup
description: Mew 위키를 생성하거나 기존 위키에 참여. "위키 만들어줘", "위키 설정", "mew setup" 시 사용.
disable-model-invocation: true
allowed-tools: Bash(git *) Bash(glab *) Bash(mkdir *) Bash(cp *) Write Read Edit
---

# Mew Wiki Setup

사용자에게 Mew 위키를 생성하거나 기존 위키에 참여하는 과정을 안내한다.

## 1단계: 시나리오 선택

사용자에게 아래 4가지 중 하나를 선택하도록 물어본다:

```
Mew 위키 설정을 시작합니다. 어떤 작업을 하시겠어요?

1. 새 위키 만들기 (개인용)
2. 새 위키 만들기 (팀용 — GitLab 연동)
3. 기존 위키 참여 (Git URL로 clone)
4. 로컬 위키 연결 (이미 있는 폴더 연결)
```

사용자의 답변에 따라 아래 해당 시나리오로 진행한다.

---

## 시나리오 1: 새 위키 만들기 (개인용)

### 1-1. 위키 이름 질문

```
위키 이름을 정해주세요. (예: my-wiki, dev-notes, team-alpha)
```

### 1-2. 저장 경로 질문

```
위키를 저장할 경로를 정해주세요.
기본값: ~/mew/{위키이름}/
```

사용자가 빈 답변 또는 기본값을 원하면 `~/mew/{위키이름}/` 을 사용한다.

### 1-3. 위키 생성

**대상 경로 사전 검증**:

```bash
[ -d {대상경로} ] && [ "$(ls -A {대상경로} 2>/dev/null)" ]
```

비어있지 않은 디렉토리가 이미 존재하면:
  {대상경로}가 이미 존재하고 비어있지 않습니다.
  여기에 새 위키를 만들면 기존 파일이 손상될 수 있습니다.
  
  선택해주세요:
    1. 다른 경로 사용
    2. 기존 디렉토리 삭제 후 재시도 (주의: 복구 불가)
    3. 취소

아래 순서대로 실행한다:

1. 대상 디렉토리 생성:
```bash
mkdir -p {대상경로}
```

2. 템플릿 파일 복사 — `${CLAUDE_PLUGIN_ROOT}/templates/` 에서 dotfile 포함 모든 파일을 한 번에 복사:
```bash
cp -r ${CLAUDE_PLUGIN_ROOT}/templates/. {대상경로}/
```
끝의 `/.` 패턴이 중요하다. `*` 패턴은 dotfile을 빼먹는다.

3. CLAUDE.md의 `{{WIKI_NAME}}` 플레이스홀더를 실제 위키 이름으로 교체:
   - Read 도구로 `{대상경로}/CLAUDE.md` 읽기
   - Edit 도구로 `{{WIKI_NAME}}`을 실제 위키 이름으로 교체

4. Git 초기화 + 최초 커밋:
```bash
git -C {대상경로} init -b main 2>/dev/null || git -C {대상경로} init
git -C {대상경로} symbolic-ref HEAD refs/heads/main 2>/dev/null || true
git -C {대상경로} add -A
git -C {대상경로} commit -m "init: Mew 위키 생성 ({위키이름})"
```

**이유**: `git init -b main` 은 git 2.28 이상에서만 동작한다. 이후 `symbolic-ref` 로 HEAD를 강제로 main 에 고정하여 구버전 git 이나 `init.defaultBranch=master` 설정을 덮어쓴다.

**git 사용자 설정 확인**: 커밋 전에 `git -C {대상경로} config user.email` 과 `git -C {대상경로} config user.name` 이 설정되어 있는지 확인한다. 없으면 사용자에게 안내하고 `git config --global user.email/user.name` 을 먼저 설정하도록 안내한다. 일회성으로 `-c user.email=... -c user.name=...` 옵션을 제공할 수도 있지만, 글로벌 설정이 정석이다.

**Git 초기화/커밋 실패 시**:
  Git 초기화 또는 커밋에 실패했습니다.
  다음을 확인해주세요:
    - git 설치: git --version
    - 사용자 설정: 
        git config --global user.name "Your Name"
        git config --global user.email "you@example.com"
    - 대상 경로 권한: ls -la {상위 경로}
  
  설정 후 /mew:setup 을 다시 실행해주세요.

### 1-4. GitLab 푸시 여부 (선택)

```
GitLab에 원격 저장소를 만들어서 푸시할까요? (y/n)
```

- **y**: GitLab 저장소 생성 및 푸시:
```bash
glab repo create {위키이름} --private --description "Mew wiki: {위키이름}"
git -C {대상경로} remote add origin {생성된_URL}
git -C {대상경로} push -u origin main
```
- **n**: 건너뛴다.

**glab 실패 시 원인별 안내**:

**`glab: command not found`**:
  glab CLI가 설치되지 않았습니다. 설치 방법:
    https://gitlab.com/gitlab-org/cli
  또는 수동으로 원격을 추가하세요:
    1. GitLab에서 빈 프로젝트 생성
    2. git -C {대상경로} remote add origin <URL>
    3. git -C {대상경로} push -u origin main

**`glab authentication failed` / not logged in**:
  GitLab에 로그인이 필요합니다:
    glab auth login
  완료 후 다시 시도하세요.

**네트워크 오류**:
  GitLab에 연결할 수 없습니다.
  네트워크 또는 GitLab 서버 상태를 확인하세요.

**그 외**:
  에러 메시지:
    {glab 출력}
  
  수동으로 진행하려면:
    1. GitLab에서 {위키이름} 빈 프로젝트 생성
    2. git -C {대상경로} remote add origin <URL>
    3. git -C {대상경로} push -u origin main

### 1-5. Claude Code 연동 설정

아래 두 가지를 설정한다:

#### (a) ~/.claude/CLAUDE.md에 @import 추가

1. Read 도구로 `~/.claude/CLAUDE.md` 읽기
2. 파일 내에 기존 Mew @import가 있는지 확인 (패턴: `@` + 경로 + `/CLAUDE.md` 에서 `mew` 또는 위키 경로 포함)
3. **이미 있으면**: 사용자에게 교체할지 추가할지 물어본다:
```
~/.claude/CLAUDE.md에 이미 Mew 위키 import가 있습니다:
  {기존 import 라인}
교체할까요, 아니면 추가할까요? (교체/추가)
```
4. **없으면**: 파일 끝에 추가:
```
@{대상경로}/CLAUDE.md
```

#### (b) ~/.claude/settings.json에 MEW_WIKI_PATH 설정

1. Read 도구로 `~/.claude/settings.json` 읽기 (파일이 없으면 새로 생성)
2. JSON을 파싱하여 `env` 객체 안에 `MEW_WIKI_PATH` 키가 있는지 확인

**JSON 파싱 실패 시**:
  ~/.claude/settings.json 이 유효한 JSON이 아닙니다.
  
  복구 방법:
    1. 백업: cp ~/.claude/settings.json ~/.claude/settings.json.bak
    2. 원인 파악: cat ~/.claude/settings.json 으로 직접 확인
    3. 수동 수정 또는 초기화 후 /mew:setup 재실행

3. **이미 있으면**: 사용자에게 변경할지 물어본다:
```
MEW_WIKI_PATH가 이미 설정되어 있습니다: {기존값}
새 위키 경로로 변경할까요? (y/n)
```
4. **없거나 변경 동의**: `env.MEW_WIKI_PATH`를 `{대상경로}`로 설정
5. Write 도구로 settings.json 저장

**중요**: settings.json의 기존 내용을 보존해야 한다. `env` 키가 없으면 추가하고, 있으면 `MEW_WIKI_PATH`만 추가/수정한다.

**주의**: Claude Code가 Write 도구로 `.claude/settings.json` 수정을 거부할 수 있다 (sandbox 정책). 이 경우 Bash heredoc으로 생성한다:

```bash
mkdir -p $(dirname {경로}/.claude/settings.json)
cat > {경로}/.claude/settings.json << 'EOF'
{
  "env": {
    "MEW_WIKI_PATH": "{대상경로}"
  },
  "permissions": {
    "additionalDirectories": ["{대상경로}"]
  }
}
EOF
```

#### (c) ~/.claude/settings.json에 additionalDirectories 추가

위키가 다른 프로젝트에서도 접근 가능하려면 `permissions.additionalDirectories`에 위키 경로를 등록해야 한다.

1. (b)에서 읽은 settings.json에서 `permissions` 키 확인
   - **`permissions` 키 자체가 없으면**: `permissions: { additionalDirectories: [{대상경로}] }` 새로 추가
   - **`permissions` 는 있지만 `additionalDirectories` 가 없으면**: 빈 배열 생성 후 `{대상경로}` 추가
   - **`additionalDirectories` 가 있으면**: 이미 포함되어 있는지 확인 후 없을 때만 추가 (중복 방지)
2. Write 도구로 settings.json 저장 (기존 다른 키/값은 모두 보존)

```json
{
  "env": {
    "MEW_WIKI_PATH": "{대상경로}"
  },
  "permissions": {
    "additionalDirectories": ["{대상경로}"]
  }
}
```

이렇게 하면 어떤 프로젝트에서든 `--add-dir` 플래그 없이 위키 파일을 읽고 쓸 수 있다.

### 1-6. 완료 메시지

```
Mew 위키가 생성되었습니다!

  위키 경로: {대상경로}
  Git 상태: 초기화 완료
  Claude 연동: ~/.claude/CLAUDE.md에 @import 추가됨
  환경변수: MEW_WIKI_PATH={대상경로}

이제 어떤 프로젝트에서든 위키를 사용할 수 있습니다:
  /mew:ingest — 원본 수집
  /mew:query — 위키에 질문
```

---

## 시나리오 2: 새 위키 만들기 (팀용)

### 2-1. 위키 이름 질문

```
위키 이름을 정해주세요. (예: division-wiki, team-alpha-kb)
```

### 2-2. GitLab 그룹/경로 질문

```
GitLab 그룹 또는 네임스페이스를 입력해주세요. (예: my-team, my-org/sub-group)
```

### 2-3. 저장 경로 질문

```
로컬 저장 경로를 정해주세요.
기본값: ~/mew/{위키이름}/
```

### 2-4. 위키 생성

시나리오 1의 1-3 단계와 동일하게 실행한다 (디렉토리 생성, 템플릿 복사, CLAUDE.md 치환, git init + commit).

### 2-5. GitLab 저장소 생성 및 푸시

팀용이므로 반드시 GitLab에 올린다:

```bash
glab repo create {GitLab그룹}/{위키이름} --private --description "Mew wiki: {위키이름}"
git -C {대상경로} remote add origin {생성된_URL}
git -C {대상경로} push -u origin main
```

**glab 실패 시 원인별 안내**:

**`glab: command not found`**:
  glab CLI가 설치되지 않았습니다. 설치 방법:
    https://gitlab.com/gitlab-org/cli
  또는 수동으로 원격을 추가하세요:
    1. GitLab에서 빈 프로젝트 생성
    2. git -C {대상경로} remote add origin <URL>
    3. git -C {대상경로} push -u origin main

**`glab authentication failed` / not logged in**:
  GitLab에 로그인이 필요합니다:
    glab auth login
  완료 후 다시 시도하세요.

**네트워크 오류**:
  GitLab에 연결할 수 없습니다.
  네트워크 또는 GitLab 서버 상태를 확인하세요.

**그 외**:
  에러 메시지:
    {glab 출력}
  
  수동으로 진행하려면:
    1. GitLab에서 {위키이름} 빈 프로젝트 생성
    2. git -C {대상경로} remote add origin <URL>
    3. git -C {대상경로} push -u origin main

### 2-6. Claude Code 연동 설정

시나리오 1의 1-5 단계와 동일하게 실행한다 (@import + MEW_WIKI_PATH).

### 2-7. 완료 메시지

```
팀 Mew 위키가 생성되었습니다!

  위키 경로: {대상경로}
  원격 저장소: {GitLab_URL}
  Claude 연동: 설정 완료

팀원들에게 아래 URL을 공유하세요:
  {GitLab_URL}

팀원은 /mew:setup → "기존 위키 참여"로 합류할 수 있습니다.
```

---

## 시나리오 3: 기존 위키 참여 (Git clone)

### 3-1. Git URL 질문

```
참여할 위키의 Git URL을 입력해주세요.
(예: git@gitlab.com:team/wiki-name.git)
```

### 3-2. 클론 경로 질문

Git URL에서 레포 이름을 추출하여 기본값으로 제안한다:

```
로컬 저장 경로를 정해주세요.
기본값: ~/mew/{레포이름}/
```

### 3-3. Git Clone

**대상 경로 사전 검증**:
- `{대상경로}` 가 이미 존재하는지 확인. 존재하면 사용자에게 확인 후 이동/삭제 유도.
- 빈 디렉토리가 아니면 clone이 실패하므로 미리 알려준다.

```bash
git clone {Git_URL} {대상경로}
```

**clone 실패 시**:
- `fatal: repository ... does not exist` → URL 재확인
- `authentication failed` → SSH 키 또는 자격증명 점검 안내
- `destination path already exists` → 기존 디렉토리 이동 안내
- git stderr를 사용자에게 그대로 전달하여 원인 파악 도움

### 3-4. 위키 구조 검증

클론된 디렉토리에서 필수 파일/폴더가 존재하는지 확인한다:

- `CLAUDE.md` — 존재 확인
- `index.md` — 존재 확인
- `log.md` — 존재 확인
- `_state/` — 디렉토리 존재 확인 (graph.json, absorb-log.json 포함)
- `raw/` — 디렉토리 존재 확인
- `wiki/` — 디렉토리 존재 확인

```bash
# 검증 명령어
ls {대상경로}/CLAUDE.md {대상경로}/index.md {대상경로}/log.md {대상경로}/_state {대상경로}/raw {대상경로}/wiki
```

**하나라도 없으면**:
```
경고: 이 저장소가 Mew 위키 형식이 아닌 것 같습니다.
누락된 항목: {목록}
그래도 연결을 계속할까요? (y/n)
```
- **y**: 계속 진행
- **n**: 중단하고 `git clone`된 디렉토리를 그대로 둔다

### 3-5. Claude Code 연동 설정

시나리오 1의 1-5 단계와 동일하게 실행한다 (@import + MEW_WIKI_PATH).

### 3-6. 완료 메시지

```
기존 Mew 위키에 참여했습니다!

  위키 경로: {대상경로}
  원격 저장소: {Git_URL}
  Claude 연동: 설정 완료

/mew:status 로 위키 상태를 확인할 수 있습니다.
```

---

## 시나리오 4: 로컬 위키 연결

### 4-1. 경로 질문

```
연결할 위키 디렉토리 경로를 입력해주세요.
(예: ~/mew/my-wiki/, /path/to/wiki/)
```

### 4-2. 위키 구조 검증

시나리오 3의 3-4 단계와 동일하게 필수 파일/폴더 존재를 확인한다.

### 4-3. Claude Code 연동 설정

시나리오 1의 1-5 단계와 동일하게 실행한다 (@import + MEW_WIKI_PATH).

### 4-4. 완료 메시지

```
로컬 Mew 위키를 연결했습니다!

  위키 경로: {대상경로}
  Claude 연동: 설정 완료

/mew:status 로 위키 상태를 확인할 수 있습니다.
```

---

## 주의사항

- 모든 경로에서 `~`는 사용자의 홈 디렉토리로 확장한다.
- 템플릿 복사 시 숨김 파일(`.gitignore`, `.gitattributes`)도 반드시 복사한다.
- `settings.json` 수정 시 기존 설정을 절대 덮어쓰지 않는다. `env` 키만 추가/수정한다.
- `~/.claude/CLAUDE.md`가 존재하지 않으면 새로 생성하고 @import 라인만 넣는다.
- Git 커밋 메시지는 한국어로 작성한다.
- glab 명령어 실패 시 수동 안내를 제공한다 (URL + git remote add 명령어).
