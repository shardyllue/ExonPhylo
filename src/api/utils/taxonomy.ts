import { XMLParser } from "fast-xml-parser";
import type { TaxonomyInfo } from "../interfaces/api.ncbi";

type XmlObject = Record<string, unknown>;

export interface ParseTaxonomyProps {
  xml: string;
}

function object(value: unknown): XmlObject | null {
  if (Array.isArray(value)) {
    return object(value[0]);
  }

  return typeof value === "object" && value !== null
    ? value as XmlObject
    : null;
}

function text(value: unknown): string | null {
  if (typeof value === "string" || typeof value === "number") {
    return String(value).trim() || null;
  }

  const parsed = object(value)?.["#text"];
  return typeof parsed === "string" || typeof parsed === "number"
    ? String(parsed).trim() || null
    : null;
}

function required(value: unknown, field: string): string {
  const result = text(value);
  if (!result) {
    throw new Error(`Required taxonomy field is missing: ${field}`);
  }

  return result;
}

export function parseTaxonomy(props: ParseTaxonomyProps): TaxonomyInfo {
  const parser = new XMLParser({
    ignoreAttributes: false,
    isArray: (name) => name === "Taxon",
  });
  const parsed = parser.parse(props.xml) as XmlObject;
  const taxaSet = object(parsed["TaxaSet"]);
  const taxon = object(taxaSet?.["Taxon"]);

  if (!taxon) {
    throw new Error("NCBI taxonomy record not found");
  }

  const lineage = Array.isArray(taxon["LineageEx"])
    ? taxon["LineageEx"][0]
    : taxon["LineageEx"];
  const lineageObject = object(lineage);
  const lineageTaxa = lineageObject?.["Taxon"];
  const taxa = (Array.isArray(lineageTaxa) ? lineageTaxa : [lineageTaxa])
    .map(object)
    .filter((item): item is XmlObject => item !== null);

  const byRank = (rank: string): string => {
    const item = taxa.find((entry) => text(entry["Rank"]) === rank);
    return required(item?.["ScientificName"], rank);
  };

  return {
    taxId: required(taxon["TaxId"], "TaxId"),
    scientificName: required(taxon["ScientificName"], "ScientificName"),
    className: byRank("class"),
    order: byRank("order"),
    rawXml: props.xml,
  };
}
