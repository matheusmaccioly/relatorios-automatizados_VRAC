"""Identificação única da origem nas telas e nos arquivos."""

INSTITUTIONAL_SOURCE = "Supabase · origem institucional pseudonimizada"
LOCAL_SCHOLARSHIPS_SOURCE = "Extrato local de bolsas · origem institucional pseudonimizada"
LOCAL_PAYMENTS_SOURCE = "Extrato agregado local de Pagantes x Bolsistas · origem institucional"


def is_institutional(source: str) -> bool:
    return source in {INSTITUTIONAL_SOURCE, LOCAL_SCHOLARSHIPS_SOURCE, LOCAL_PAYMENTS_SOURCE}


def nature(source: str) -> str:
    if source == LOCAL_PAYMENTS_SOURCE:
        return "DADOS INSTITUCIONAIS AGREGADOS · acesso restrito · validação pendente"
    if is_institutional(source):
        return "DADOS INSTITUCIONAIS PSEUDONIMIZADOS · acesso restrito · validação pendente"
    return "DEMONSTRAÇÃO — DADOS SINTÉTICOS, sem validade institucional"
