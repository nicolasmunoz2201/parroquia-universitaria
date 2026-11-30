export function separarFotos(
  idsActuales: string[],
  valorConservar: unknown
): { idsConservar: string[]; idsQuitar: string[] } | { error: string } {
  if (valorConservar === undefined) {
    return { idsConservar: idsActuales, idsQuitar: [] };
  }

  let lista: unknown;
  try {
    lista = typeof valorConservar === "string" ? JSON.parse(valorConservar) : null;
  } catch {
    lista = null;
  }
  if (!Array.isArray(lista) || !lista.every((id) => typeof id === "string")) {
    return { error: "La lista de fotos a conservar no es válida" };
  }

  const pedidas = new Set(lista);
  return {
    idsConservar: idsActuales.filter((id) => pedidas.has(id)),
    idsQuitar: idsActuales.filter((id) => !pedidas.has(id)),
  };
}
