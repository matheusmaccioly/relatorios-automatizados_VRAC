"""Reúne os dois extratos DAX agregados e valida os totais antes da troca do arquivo."""

import argparse
import csv
from collections.abc import Iterator
from pathlib import Path
from tempfile import NamedTemporaryFile

from vrac.analyses.student_payments import COURSE_FIELDS, FIELDS, PaymentsError, read_payments


def exported_rows(path: Path, fields: tuple[str, ...]) -> Iterator[list[str]]:
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, delimiter="\t", strict=True)
        header = tuple(value.removeprefix("[").removesuffix("]") for value in next(reader, ()))
        if fields != header:
            raise PaymentsError("Confira o cabeçalho e o separador do TSV exportado do modelo.")
        for row in reader:
            if len(row) != len(fields):
                raise PaymentsError("Quantidade de colunas inesperada no TSV exportado.")
            yield row


def prepare(totals: Path, courses: Path, output: Path) -> int:
    if output.resolve() in {totals.resolve(), courses.resolve()}:
        raise PaymentsError("Escolha um arquivo de saída diferente dos extratos de origem.")
    with NamedTemporaryFile(
        mode="w", encoding="utf-8", newline="", dir=output.parent, suffix=".tsv", delete=False
    ) as stream:
        temp = Path(stream.name)
    try:
        with temp.open("w", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream, delimiter="\t")
            writer.writerow(COURSE_FIELDS)
            for scope, semester, *counts in exported_rows(totals, FIELDS):
                writer.writerow((scope, semester, "", *counts))
            course_header = ("departamento", "curso", "semestre", *FIELDS[2:])
            for department, course, semester, *counts in exported_rows(courses, course_header):
                writer.writerow((department, semester, course, *counts))
        validated = read_payments(temp)
        if not validated.course_rows:
            raise PaymentsError("O extrato por curso está vazio.")
        temp.replace(output)
        return sum(len(rows) for rows in validated.course_rows.values())
    finally:
        temp.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("totais", type=Path)
    parser.add_argument("cursos", type=Path)
    parser.add_argument("saida", type=Path)
    args = parser.parse_args()
    try:
        count = prepare(args.totais, args.cursos, args.saida)
    except (OSError, ValueError, csv.Error) as error:
        parser.exit(1, f"{error}\n")
    print(f"Extrato validado com {count} linhas agregadas por curso.")
