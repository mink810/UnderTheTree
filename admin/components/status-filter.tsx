type Props = {
  options: readonly string[];
  labels: Record<string, string>;
  current: string | null;
  /** 함께 유지할 다른 쿼리 파라미터 */
  extra?: Record<string, string | undefined>;
};

/** 상태 필터(GET 폼). JS 없이 동작한다. */
export function StatusFilter({ options, labels, current, extra }: Props) {
  return (
    <form method="get" className="filter">
      {extra &&
        Object.entries(extra).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <label>
        상태{" "}
        <select name="status" defaultValue={current ?? ""}>
          <option value="">전체</option>
          {options.map((s) => (
            <option key={s} value={s}>
              {labels[s] ?? s}
            </option>
          ))}
        </select>
      </label>
      <button type="submit">조회</button>
    </form>
  );
}
