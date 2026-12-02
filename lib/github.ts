// GitHub 저장소(zzanghani/jadewater)와 이야기하는 아주 작은 도우미.
// '앱 점검' 화면의 '블루로 넘기기' 버튼이 쓴다: staging(그린)과 main(블루) 차이를 보고, 머지한다.
// 읽기(compare)는 공개 저장소라 토큰 없이도 되지만 한도가 낮아 토큰이 있으면 같이 보낸다.
// 쓰기(merge)는 GITHUB_TOKEN(저장소 contents 쓰기 권한)이 꼭 있어야 한다. 토큰 값은 절대 로그에 남기지 않는다.

const OWNER = "zzanghani";
const REPO = "jadewater";
export const GREEN_BRANCH = "staging";
export const BLUE_BRANCH = "main";

export type ReleaseCommit = { sha: string; message: string; date: string | null };
export type ReleaseDiff = {
  aheadBy: number;
  commits: ReleaseCommit[];
  sqlFiles: string[];
  greenSha: string;
  blueSha: string;
};

function headers(): HeadersInit {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "jadewater-app",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export function githubTokenConfigured(): boolean {
  return !!process.env.GITHUB_TOKEN;
}

/** 그린(staging)에 있고 블루(main)에는 아직 없는 커밋과, 그 안의 supabase/*.sql 파일 목록. */
export async function compareGreenToBlue(): Promise<ReleaseDiff> {
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/compare/${BLUE_BRANCH}...${GREEN_BRANCH}?per_page=100`, {
    headers: headers(),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`GitHub 비교 실패 (${res.status})`);
  const j = (await res.json()) as {
    ahead_by: number;
    base_commit: { sha: string };
    commits: { sha: string; commit: { message: string; committer?: { date?: string } } }[];
    files?: { filename: string }[];
  };
  const commits = (j.commits ?? [])
    .filter((c) => !/^Merge (remote-tracking )?branch/.test(c.commit.message))
    .map((c) => ({ sha: c.sha, message: c.commit.message.split("\n")[0].slice(0, 200), date: c.commit.committer?.date ?? null }))
    .reverse(); // 최신이 위로
  const sqlFiles = (j.files ?? []).map((f) => f.filename).filter((f) => /^supabase\/.*\.sql$/.test(f));
  const greenSha = j.commits?.length ? j.commits[j.commits.length - 1].sha : j.base_commit.sha;
  return { aheadBy: j.ahead_by ?? 0, commits, sqlFiles, greenSha, blueSha: j.base_commit.sha };
}

/** staging을 main에 머지한다(블루 배포 시작). 머지할 게 없으면 null, 성공하면 머지 커밋 sha. */
export async function mergeGreenIntoBlue(message: string): Promise<{ mergeSha: string | null }> {
  if (!process.env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN이 설정되어 있지 않습니다");
  const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/merges`, {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ base: BLUE_BRANCH, head: GREEN_BRANCH, commit_message: message }),
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 204) return { mergeSha: null };
  if (res.status === 201) {
    const j = (await res.json()) as { sha: string };
    return { mergeSha: j.sha };
  }
  if (res.status === 409) throw new Error("그린과 블루가 충돌해 자동으로 합칠 수 없습니다. 안정화 방에 알려 주세요.");
  if (res.status === 401 || res.status === 403) throw new Error(`GitHub 토큰 권한 문제 (${res.status}). 저장소 쓰기 권한이 있는 토큰인지 확인해 주세요.`);
  const text = await res.text().catch(() => "");
  throw new Error(`GitHub 머지 실패 (${res.status}) ${text.slice(0, 120)}`);
}
