/** Unidade de cotacao de cada contrato futuro, conforme a bolsa. */
const CONTRACT_UNITS: Record<string, string> = {
  ACUCAR: "¢US$/lb",
  ALGODAO: "¢US$/lb",
  BOI_GORDO_BRASIL: "R$/@",
  BOI_GORDO_BRASIL2: "R$/@",
  BOI_VIVO_EUA: "¢US$/lb",
  CAFE_BRASIL: "US$/saca 60 kg",
  CAFE_EUA: "¢US$/lb",
  ETANOL_BRASIL: "R$/m³",
  MILHO_BRASIL: "R$/saca 60 kg",
  MILHO_EUA: "¢US$/bushel",
  OLEO_PALMA: "MYR/t",
  SOJA_BRASIL: "US$/saca 60 kg",
  SOJA_EUA: "¢US$/bushel",
  TRIGO_SRW: "¢US$/bushel",
};

/** Nomes exibidos; o banco guarda sem acento e com abreviacoes. */
const CONTRACT_NAMES: Record<string, string> = {
  ACUCAR: "Açúcar",
  ALGODAO: "Algodão",
  BOI_GORDO_BRASIL2: "Boi Gordo (próximo contrato)",
  BOI_VIVO_EUA: "Boi Vivo EUA",
  CAFE_BRASIL: "Café Brasil",
  CAFE_EUA: "Café Arábica NY",
  MILHO_EUA: "Milho Chicago",
  OLEO_PALMA: "Óleo de Palma",
  SOJA_EUA: "Soja Chicago",
  TRIGO_SRW: "Trigo Chicago",
};

export const withContractNames = <T extends { asset: string; name: string }>(items: T[]): T[] =>
  items.map((item) => ({ ...item, name: CONTRACT_NAMES[item.asset] || item.name }));

export const contractUnit = (asset: string) => CONTRACT_UNITS[asset] || "";
