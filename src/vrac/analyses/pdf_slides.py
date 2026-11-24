"""Síntese visual dos resultados e anexo de carga horária."""

import csv
import io
from collections import defaultdict
from datetime import datetime
from xml.sax.saxutils import escape
from zipfile import ZipFile
from zoneinfo import ZoneInfo

from PIL import Image as PILImage
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph, Table

from vrac.analyses.academic import ANALYSIS_NAMES, PAYMENTS_KIND, ResultTable, Scalar, export_folder
from vrac.analyses.academic_export import FILTER_LABELS
from vrac.analyses.student_payments import LEVEL_SCOPE
from vrac.analyses.workload_detail import (
    DISCIPLINE_COLUMNS,
    NO_DISCIPLINES,
    TEACHER_COLUMNS,
    WorkloadDetail,
    workload_details,
    workload_value,
)
from vrac.branding import Branding
from vrac.charts import PANELS_KEY
from vrac.indicators import INDICATORS, TONE_TOKENS
from vrac.provenance import PAYMENTS_SOURCES


def render_slides(
    archive: ZipFile,
    manifest: dict,
    analyses: dict,
    included: tuple[str, ...],
    branding: Branding,
    applicable: dict,
) -> bytes:
    """Composição editorial 16:9; conteúdo exclusivamente dos resultados existentes."""
    for font in branding.tokens["fonts"]:
        name = f"{font['family']}-{font['weight']}"
        if name not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(name, str(branding.root / font["file"])))
    family = branding.tokens["typography"]["body_family"]
    editorial = branding.tokens["typography"]["editorial_family"]
    palette = branding.tokens["colors"]
    output = io.BytesIO()
    canvas = Canvas(output, pagesize=(960, 540))
    canvas.setTitle("Análises acadêmicas | Síntese visual")
    page_count = 0
    footer = "DEMONSTRAÇÃO · DADOS SINTÉTICOS · Sem validade institucional"
    if manifest.get("synthetic") is False:
        sources = {analyses[kind].get("source") for kind in included}
        origin = "INSTITUCIONAL PSEUDONIMIZADA"
        if sources & PAYMENTS_SOURCES:
            origin = "INSTITUCIONAL AGREGADA" if sources <= PAYMENTS_SOURCES else "INSTITUCIONAL"
        footer = f"{origin} · Acesso restrito · Validação pendente"

    def color(key: str):
        return HexColor(palette[key])

    def para(
        value: object,
        x: float,
        top: float,
        width: float,
        size: int = 14,
        bold: bool = False,
        ink: str = "black",
        serif: bool = False,
    ) -> float:
        style = ParagraphStyle(
            "text",
            fontName=f"{editorial if serif else family}-{700 if bold else 400}",
            fontSize=size,
            leading=size * 1.3,
            textColor=color(ink),
        )
        p = Paragraph(escape(str(value)).replace("\n", "<br/>"), style)
        _, height = p.wrap(width, 2000)
        p.drawOn(canvas, x, top - height)
        return top - height

    def page(kicker: str, title: str) -> None:
        nonlocal page_count
        if page_count:
            canvas.showPage()
        page_count += 1
        canvas.setFillColor(color("background"))
        canvas.rect(0, 0, 960, 540, fill=1, stroke=0)
        canvas.setFillColor(color("yellow"))
        canvas.rect(36, 455, 46, 5, fill=1, stroke=0)
        para(kicker.upper(), 36, 512, 780, 11, serif=True)
        para(title, 36, 490, 880, 25, True)
        canvas.setStrokeColor(color("line"))
        canvas.line(36, 33, 924, 33)
        para(footer, 36, 24, 820, 9)
        para(f"{page_count:02}", 889, 24, 35, 10, True)

    def paragraphs(values: list[str], heading: str, kicker: str, top: float = 430) -> float:
        """Quebra por linhas pelo próprio motor tipográfico, sem truncar textos extensos.

        Devolve a altura livre; só abre página de continuação quando ainda há texto.
        """
        style = ParagraphStyle("flow", fontName=f"{family}-400", fontSize=14, leading=19)
        y = top
        for value in values:
            pending = [Paragraph(escape(value), style)]
            while pending:
                p = pending.pop(0)
                _, height = p.wrap(880, 20000)
                if height <= y - 55:
                    p.drawOn(canvas, 36, y - height)
                    y -= height + 12
                    continue
                pieces = p.split(880, y - 55) if y - 55 > 19 else []
                if len(pieces) < 2:
                    # Nada cabe aqui: o parágrafo inteiro segue para a próxima página.
                    page(kicker, heading + " · continuação")
                    y = 430
                    pending.insert(0, p)
                    continue
                first, *rest = pieces
                _, height = first.wrap(880, 20000)
                first.drawOn(canvas, 36, y - height)
                page(kicker, heading + " · continuação")
                y = 430
                pending = rest + pending
        return y

    def chart_panels(data: bytes) -> list[ImageReader]:
        """Um painel por página; gráficos longos chegam empilhados em um único PNG."""
        image = PILImage.open(io.BytesIO(data))
        try:
            panels = max(1, int(image.info.get(PANELS_KEY, "1")))
        except ValueError:
            panels = 1
        if panels == 1 or image.height % panels:
            return [ImageReader(io.BytesIO(data))]
        step = image.height // panels
        return [
            ImageReader(image.crop((0, i * step, image.width, (i + 1) * step)))
            for i in range(panels)
        ]

    def draw_chart(image: ImageReader, top: float = 443) -> None:
        canvas.setFillColor(color("white"))
        canvas.roundRect(36, 45, 888, top - 45, 4, fill=1, stroke=0)
        w, h = image.getSize()
        ratio = min(872 / w, (top - 61) / h)
        canvas.drawImage(
            image,
            480 - w * ratio / 2,
            (top + 45) / 2 - h * ratio / 2,
            width=w * ratio,
            height=h * ratio,
            mask="auto",
        )

    def workload_appendix(result: dict) -> None:
        tables = {
            table["key"]: ResultTable(**table)
            for table in result.get("tables", ())
            if table["key"] in {"workload", "allocation_detail"}
        }
        workload = tables.get("workload")
        if workload is None or not workload.rows:
            return

        by_cadre = defaultdict(list)
        for teacher in workload_details(workload, tables.get("allocation_detail")):
            by_cadre[teacher.cadre].append(teacher)
        semester = result["filters"]["workload_period"]
        # Mesma leitura da tabela da tela: cabeçalho amarelo, professor em colunas e
        # turmas recuadas com cabeçalho neutro. Cores e fontes vêm só dos tokens.
        width, indent, bottom = 888, 24, 47
        teacher_widths = (270, 160, 178, 86, 100, 94)
        discipline_widths = (indent, 420, 62, 58, 80, 135, 109)
        body = ParagraphStyle("discipline", fontName=f"{family}-400", fontSize=11, leading=14)
        header = ParagraphStyle("heading", parent=body, fontName=f"{family}-700")
        number = ParagraphStyle("amount", parent=body, alignment=TA_RIGHT)
        number_heading = ParagraphStyle("amount-heading", parent=header, alignment=TA_RIGHT)
        soft = ParagraphStyle("soft", parent=body, textColor=color("ink_soft"))
        padding = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]
        tones = {
            name: palette[TONE_TOKENS[tone]]
            for name, (_, tone) in INDICATORS.items()
            if tone in TONE_TOKENS
        }

        def cell(value: Scalar, style: ParagraphStyle = body) -> Paragraph:
            return Paragraph(escape(workload_value(value)), style)

        def draw(block: Table, y: float) -> float:
            _, height = block.wrap(width, 20000)
            block.drawOn(canvas, 36, y - height)
            return y - height

        def teacher_row(teacher: WorkloadDetail) -> Table:
            name = Paragraph(
                f'<font name="{family}-700" size="12">{escape(teacher.name)}</font><br/>'
                f'<font size="9" color="{palette["ink_soft"]}">{escape(teacher.department)}'
                "</font>",
                body,
            )
            style = [
                *padding,
                ("BACKGROUND", (0, 0), (-1, -1), color("white")),
                ("LINEABOVE", (0, 0), (-1, 0), 0.6, color("line")),
            ]
            tone = (
                palette[TONE_TOKENS["neutral"]]
                if teacher.indicator is None
                else tones.get(str(teacher.indicator))
            )
            if tone:
                style.append(("BACKGROUND", (2, 0), (2, 0), HexColor(tone)))
            return Table(
                [
                    [
                        name,
                        cell(teacher.category),
                        cell(teacher.indicator),
                        cell(teacher.real_hours, number),
                        cell(teacher.contracted_hours, number),
                        cell(teacher.coverage),
                    ]
                ],
                colWidths=teacher_widths,
                style=style,
            )

        def discipline_table(teacher: WorkloadDetail) -> Table:
            style = [*padding, ("BACKGROUND", (0, 0), (-1, -1), color("white"))]
            if not teacher.disciplines:
                style.append(("SPAN", (1, 0), (-1, 0)))
                blanks = [""] * (len(DISCIPLINE_COLUMNS) - 1)
                return Table(
                    [["", cell(NO_DISCIPLINES, soft), *blanks]],
                    colWidths=discipline_widths,
                    style=style,
                )
            rows = [
                ["", *(cell(v, header if i < 3 else number_heading) for i, v in enumerate(values))]
                for values in (DISCIPLINE_COLUMNS,)
            ]
            rows.extend(
                ["", *(cell(v, body if i < 3 else number) for i, v in enumerate(discipline))]
                for discipline in teacher.disciplines
            )
            style.extend(
                [
                    ("BACKGROUND", (1, 0), (-1, 0), color("surface_hover")),
                    ("LINEBELOW", (1, 0), (-1, -1), 0.4, color("line")),
                ]
            )
            return Table(rows, colWidths=discipline_widths, style=style, repeatRows=1)

        def new_sheet(cadre: str, *, continued: bool = False) -> float:
            caption = "Disciplinas por professor" + (" · continuação" if continued else "")
            page("Anexo · Carga horária", caption)
            y = para(f"Quadro {cadre} · Semestre {semester}", 36, 435, width, 13, True)
            labels = [
                cell(label, number_heading if i in (3, 4) else header)
                for i, label in enumerate(TEACHER_COLUMNS)
            ]
            style = [*padding, ("BACKGROUND", (0, 0), (-1, -1), color("yellow"))]
            return draw(Table([labels], colWidths=teacher_widths, style=style), y - 10)

        for index, (cadre, teachers) in enumerate(by_cadre.items()):
            y = new_sheet(cadre)
            fresh = True
            if index == 0:
                canvas.bookmarkPage("workload-detail")
                canvas.addOutlineEntry("Disciplinas por professor", "workload-detail")
            for teacher in teachers:
                block = discipline_table(teacher)
                while block is not None:
                    # O nome reaparece em cada página, sempre com ao menos uma turma abaixo.
                    row = teacher_row(teacher)
                    room = y - bottom - row.wrap(width, 20000)[1]
                    pieces = block.split(width, room) if room > 0 else []
                    if not pieces:
                        if fresh:
                            raise ValueError("O detalhe do professor excede o espaço da página.")
                        y, fresh = new_sheet(cadre, continued=True), True
                        continue
                    y = draw(pieces[0], draw(row, y))
                    fresh = False
                    block = pieces[1] if len(pieces) > 1 else None
                # Respiro branco sob as turmas, como o cartão da tela.
                if y - 6 >= bottom:
                    canvas.setFillColor(color("white"))
                    canvas.rect(36, y - 6, width, 6, fill=1, stroke=0)
                    y -= 6

    context = manifest.get("context", {})

    def name_of(kind: str) -> str:
        return analyses[kind].get("title") or ANALYSIS_NAMES.get(kind, "Análise")

    def area_of(kind: str) -> str:
        return "Alunos" if kind in {"R06", PAYMENTS_KIND} else "Docentes"

    page("PUC-Rio · Análises acadêmicas", "Síntese visual dos resultados")
    canvas.setFillColor(color("yellow"))
    canvas.roundRect(36, 75, 555, 345, 4, fill=1, stroke=0)
    cover_title = (
        "Pagantes x Bolsistas"
        if included == (PAYMENTS_KIND,)
        else "Docentes, carga horária\ne matrículas"
    )
    para(cover_title, 60, 385, 490, 38, True)
    para("Resultados consolidados e gráficos", 60, 230, 490, 20, serif=True)
    para(f"{len(included)} análise(s) neste relatório", 60, 173, 490, 16, True)
    para("Tabelas detalhadas disponíveis na aplicação e no ZIP.", 60, 126, 490, 14)
    canvas.drawImage(
        str(branding.logo),
        640,
        314,
        width=220,
        height=105,
        preserveAspectRatio=True,
        anchor="c",
        mask="auto",
    )
    para("Recorte", 630, 280, 285, 13, serif=True)
    para(
        context.get(
            "Departamentos efetivos",
            context.get(
                "Departamentos", context.get("Departamento", "Conforme filtros das análises")
            ),
        ),
        630,
        252,
        285,
        18,
        True,
    )
    generated = datetime.fromisoformat(manifest["generated_at_utc"]).astimezone(
        ZoneInfo("America/Sao_Paulo")
    )
    para("Gerado em\n" + generated.strftime("%d/%m/%Y às %Hh%M") + " (Brasília)", 630, 170, 285, 12)
    para("Aplicação visual sujeita à revisão institucional.", 630, 100, 285, 11)

    page("Roteiro de leitura", "Análises deste relatório")
    row_step = 54 if len(included) > 6 else 58
    for index, kind in enumerate(included):
        y = 420 - index * row_step
        canvas.setFillColor(color("yellow"))
        canvas.roundRect(36, y - 38, 62, 38, 3, fill=1, stroke=0)
        para(f"{index + 1:02}", 52, y - 7, 40, 17, True)
        para(name_of(kind), 118, y - 5, 640, 19)
        para(area_of(kind), 780, y - 9, 140, 12, serif=True)

    appendices = []
    for kind in included:
        result = analyses[kind]
        title = name_of(kind)
        kicker = f"{area_of(kind)} · {included.index(kind) + 1:02}"
        metrics = list(result.get("metrics", []))
        narrative = result.get("narrative", "")
        notes = list(result.get("notes", []))
        filters = []
        provenance = []
        if kind == "R01":
            filename = f"{export_folder('R01')}/resumo.csv"
            if filename in archive.namelist():
                rows = csv.reader(
                    io.StringIO(archive.read(filename).decode("utf-8-sig")), delimiter=";"
                )
                for row in rows:
                    if len(row) < 3:
                        continue
                    group, label, value = row[:3]
                    if group == "Resultado" and label == "Total":
                        metrics.append(
                            {
                                "label": "Quantidade de professores",
                                "value": value,
                                "unit": "matrículas funcionais distintas",
                                "status": "Cadastro atual",
                            }
                        )
                    elif group == "Texto" or (group == "Resultado" and label == "Situação"):
                        narrative = value
                    elif group == "Filtro":
                        filters.append((label, value))
                    elif group == "Aviso":
                        notes.append(value)
                    elif group == "Identificação" and label in {
                        "Origem",
                        "Versão dos dados",
                        "Snapshot",
                        "Departamento",
                    }:
                        provenance.append(f"{label}: {value}")
            else:
                for name in archive.namelist():
                    if name.startswith(f"{export_folder('R01')}/") and name.endswith(".txt"):
                        notes.append(archive.read(name).decode("utf-8-sig"))
        else:
            if kind == PAYMENTS_KIND:
                filters.extend(
                    (
                        ("Centro", context.get("Centro", "Conforme recorte")),
                        ("Departamentos", result["department"]),
                    )
                )
                if result["status"] == "Calculado":
                    narrative = (
                        "As barras empilham pagantes integrais, bolsistas integrais e bolsistas "
                        "parciais. O total de referência de cada semestre aparece acima da barra."
                    )
                elif result["status"] == "Sem eventos no recorte":
                    narrative = "A fonte não trouxe contagens para os semestres selecionados."
            for key, value in result["filters"].items():
                label = FILTER_LABELS[key]
                if label in applicable[kind]:
                    shown = ", ".join(value) if isinstance(value, list) else str(value)
                    if kind == PAYMENTS_KIND and result["status"] == "Bloqueado":
                        continue
                    if kind == PAYMENTS_KIND and key == "courses":
                        filters.append(("Curso/Programa", shown or "Todos no extrato"))
                    else:
                        filters.append((label, shown or "Todos (sem restrição)"))
            if kind == PAYMENTS_KIND and result["status"] != "Bloqueado":
                filters.append(("Nível", LEVEL_SCOPE))
            provenance = [
                f"{label}: {result.get(key, 'Não disponível')}"
                for label, key in (
                    ("Origem", "source"),
                    ("Versão dos dados", "version"),
                    ("Versão do cálculo", "calculation_version"),
                    ("Snapshot", "fingerprint"),
                    ("Departamento", "department"),
                )
            ]
            notes += [m["note"] for m in metrics if m.get("note")]
            notes += [t["note"] for t in result.get("tables", []) if t.get("note")]

        folder = export_folder(kind) + "/"
        charts = [n for n in archive.namelist() if n.startswith(folder) and n.endswith(".png")]
        chart_pages = []
        for index, name in enumerate(charts):
            panels = chart_panels(archive.read(name))
            for part, image in enumerate(panels):
                label = f"Gráfico {index + 1} de {len(charts)}"
                if len(panels) > 1:
                    label += f" · parte {part + 1} de {len(panels)}"
                chart_pages.append((label, image))

        page(f"{kicker} · Resultados calculados", title)
        status = {"valid": "Calculado", "partial": "Parcial", "empty": "Sem dados"}.get(
            result["status"], result["status"]
        )
        para("Situação: " + status, 36, 433, 880, 13, serif=True)
        if not metrics and (narrative or chart_pages):
            # Sem cartões: texto no topo e o primeiro gráfico logo abaixo, sem página vazia.
            y = paragraphs([narrative], title, kicker, 405) if narrative else 405
            if chart_pages and y - 45 >= 250:
                draw_chart(chart_pages.pop(0)[1], top=y - 4)
        # Resultados existentes, sem médias ou totais novos.
        for start in range(0, len(metrics), 6) if metrics else ():
            if start:
                page(f"{kicker} · Resultados", title)
            batch = metrics[start : start + 6]
            count = min(3, max(1, len(batch)))
            width = (888 - (count - 1) * 16) / count
            for i, metric in enumerate(batch):
                x = 36 + (i % 3) * (width + 16)
                y = 400 - (i // 3) * 146
                canvas.setFillColor(color("yellow" if i == 0 else "white"))
                canvas.roundRect(x, y - 134, width, 134, 4, fill=1, stroke=0)
                value = metric["value"]
                shown = (
                    "Ausente"
                    if value is None
                    else (
                        f"{value:.2f}".rstrip("0").rstrip(".")
                        if isinstance(value, float)
                        else str(value)
                    ).replace(".", ",")
                )
                if metric.get("unit") == "%" and value is not None:
                    shown = f"{value:.1f}".replace(".", ",") + "%"
                bottom = para(shown, x + 14, y - 12, width - 28, 30, True)
                bottom = para(metric["label"], x + 14, bottom - 6, width - 28, 14, True)
                status = metric.get("status", "")
                detail = metric["unit"] if metric.get("unit") != "%" else ""
                if status and status != "Calculado":
                    detail = f"{detail} · {status}" if detail else status
                if detail:
                    para(detail, x + 14, bottom - 4, width - 28, 10)
            top = 245 if len(batch) <= 3 else 100
            if narrative and start == 0:
                # Textos extensos continuam em páginas próprias, nunca são reduzidos ou cortados.
                paragraphs([narrative], title, kicker, top)
        if not metrics and not narrative and not charts:
            para(
                "Sem resultados disponíveis. Consulte a situação e as limitações deste recorte.",
                36,
                360,
                850,
                20,
            )

        for label, image in chart_pages:
            page(f"{kicker} · {label}", title)
            draw_chart(image)
        if not charts:
            notes.append("Sem gráfico disponível para este recorte; ausência não representa zero.")
        appendices.append((kind, kicker, filters, provenance, list(dict.fromkeys(notes))))

    # Filtros em tabela; referências e avisos preservados fora da sequência visual principal.
    for kind, kicker, filters, _provenance, _notes in appendices:
        heading = f"Filtros e referências · {name_of(kind)}"
        page(f"{kicker} · Contexto de leitura", heading)
        y = 430
        for label, value in [("Filtro aplicável", "Valor efetivo"), *filters]:
            style = ParagraphStyle("cell", fontName=f"{family}-400", fontSize=13, leading=17)
            cells = [Paragraph(escape(str(v)), style) for v in (label, value)]
            heights = [p.wrap(w, 20000)[1] for p, w in zip(cells, (260, 580), strict=True)]
            height = max(heights) + 16
            if height > 350:
                # Lista longa (por exemplo, cursos) corre como texto; a próxima linha da
                # tabela segue logo abaixo, sem abrir página em branco.
                y = paragraphs([f"{label}: {value}"], heading, kicker, y - 6)
                continue
            if y - height < 65:
                page(kicker, heading + " · continuação")
                y = 430
            canvas.setFillColor(color("white"))
            canvas.rect(36, y - height, 888, height - 2, fill=1, stroke=0)
            for p, x, h in zip(cells, (48, 324), heights, strict=True):
                p.drawOn(canvas, x, y - 8 - h)
            y -= height
        # Identificadores técnicos e notas integrais permanecem no pacote ZIP.
        if kind == "R02":
            y = paragraphs(
                [
                    "Cada grupo é definido pelos quadros e categorias acima, como o filtro "
                    "Quadro/Categoria Funcional do painel. QP corresponde a PROF PRINCIPAL."
                ],
                heading,
                kicker,
                y - 12,
            )
        if analyses[kind].get("status") in {"Parcial", "Bloqueado", "Sem dados", "indisponível"}:
            paragraphs(
                [
                    "Há resultados indisponíveis neste recorte. Ausência não significa zero. "
                    "Consulte os avisos da análise na aplicação."
                ],
                heading,
                kicker,
                y - 12,
            )
    if "R04" in included:
        workload_appendix(analyses["R04"])
    canvas.save()
    return output.getvalue()
