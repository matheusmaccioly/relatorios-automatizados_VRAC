const number = new Intl.NumberFormat("pt-BR");

export const workloadValue = (amount: number | string | null) => amount === null
  ? "Ausente"
  : typeof amount === "number" ? number.format(amount) : amount;

export function DataTable({ label, headers, rows, barMax }: {
  label: string; headers: string[]; rows: (string | number | null)[][]; barMax?: number;
}) {
  return (
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => (
          <tr key={index}>{row.map((cell, column) =>
            barMax && column === headers.length - 1 && typeof cell === "number" ? (
              <td className="table-number" key={headers[column]}>
                <span className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${100 * cell / barMax}%` }} />
                </span><span>{workloadValue(cell)}</span>
              </td>
            ) : <td key={headers[column]}>{workloadValue(cell)}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}
