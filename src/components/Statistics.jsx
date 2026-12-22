// How large the family is, and how much of each kind of information is recorded.
export function Statistics({ family }) {
  const line = family.members.filter(member => !member.spouseOf);
  const count = test => family.members.filter(test).length;
  const generations = Array.from({ length: family.generations }, (_, index) => {
    const people = line.filter(member => family.generationOf(member.id) === index + 1);
    return { number: index + 1, people: people.length, parents: people.filter(member => family.childrenOf(member.id).length).length };
  });
  return (
    <details className="statistics">
      <summary>Thống kê</summary>
      <div>
        <table>
          <thead><tr><th>Đời</th><th>Số người</th><th>Có con</th></tr></thead>
          <tbody>
            {generations.map(({ number, people, parents }) => <tr key={number}><th>{number}</th><td>{people}</td><td>{parents}</td></tr>)}
          </tbody>
        </table>
        <dl>
          <div><dt>Người trong họ</dt><dd>{line.length}</dd></div>
          <div><dt>Vợ, chồng</dt><dd>{count(member => member.spouseOf)}</dd></div>
          <div><dt>Đã có ngày giỗ</dt><dd>{count(member => member.deathDay)}</dd></div>
          <div><dt>Đã có tên tự, hiệu</dt><dd>{count(member => member.alias)}</dd></div>
          <div><dt>Đã có năm sinh hoặc năm mất</dt><dd>{count(member => member.birthYear || member.deathYear)}</dd></div>
          <div><dt>Đã có nơi an táng</dt><dd>{count(member => member.burialPlace)}</dd></div>
        </dl>
      </div>
    </details>
  );
}
