// 담당자 고르기 목록 — 소속(이 매장 · 본사 · 다른 매장)별로 묶어 보여 준다.
export type AssigneeMember = { id: string; name: string; group?: string };

export default function AssigneeOptions({ members, meId }: { members: AssigneeMember[]; meId: string }) {
  const groups: { label: string; items: AssigneeMember[] }[] = [];
  for (const m of members) {
    const label = m.group ?? "";
    const g = groups.find((x) => x.label === label);
    if (g) g.items.push(m);
    else groups.push({ label, items: [m] });
  }
  const option = (m: AssigneeMember) => (
    <option key={m.id} value={m.id}>
      {m.id === meId ? "나" : m.name}
    </option>
  );
  if (groups.length <= 1) return <>{members.map(option)}</>;
  return (
    <>
      {groups.map((g) => (
        <optgroup key={g.label} label={g.label || "기타"}>
          {g.items.map(option)}
        </optgroup>
      ))}
    </>
  );
}
