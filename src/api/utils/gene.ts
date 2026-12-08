import { XMLParser } from "fast-xml-parser";
import type {
  GeneCoordinates,
  GeneInfo,
  GeneProtein,
  GeneTranscript,
} from "../interfaces/api.ncbi";

type XmlObject = Record<string, unknown>;

export interface ParseGeneInfoProps {
  xml: string;
}

function asObject(value: unknown): XmlObject | null {
  if (Array.isArray(value)) {
    return asObject(value[0]);
  }

  return typeof value === "object" && value !== null
    ? (value as XmlObject)
    : null;
}

function asArray(value: unknown): XmlObject[] {
  if (value === undefined || value === null) {
    return [];
  }

  const values = Array.isArray(value) ? value : [value];
  return values
    .map(asObject)
    .filter((item): item is XmlObject => item !== null);
}

function child(object: XmlObject | null, name: string): XmlObject | null {
  return asObject(object?.[name]);
}

function children(object: XmlObject | null, name: string): XmlObject[] {
  return asArray(object?.[name]);
}

function text(object: XmlObject | null, name: string): string | null {
  const value = object?.[name];
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  const valueObject = asObject(value);
  const textValue = valueObject?.["#text"];
  return typeof textValue === "string" || typeof textValue === "number"
    ? String(textValue)
    : null;
}

function requiredText(object: XmlObject | null, name: string): string {
  const value = text(object, name)?.trim();
  if (!value) {
    throw new Error(`Required NCBI Gene field is missing: ${name}`);
  }

  return value;
}

function firstRequiredText(object: XmlObject | null, names: string[]): string {
  for (const name of names) {
    const value = text(object, name)?.trim();
    if (value) {
      return value;
    }
  }

  throw new Error(`Required NCBI Gene field is missing: ${names.join(" or ")}`);
}

function attribute(object: XmlObject | null, name: string): string | null {
  const value = object?.[`@_${name}`];
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : null;
}

function typeValue(object: XmlObject | null): string | null {
  return attribute(object, "value") ?? text(object, "Gene-commentary_type");
}

function firstText(object: XmlObject | null, names: string[]): string | null {
  for (const name of names) {
    const value = text(object, name);
    if (value !== null) {
      return value;
    }
  }

  return null;
}

function nullableNumber(value: string | null): number | null {
  if (value === null) {
    return null;
  }

  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

function parseCoordinates(
  sequenceInterval: XmlObject,
  fallbackAccession: string,
  fallbackVersion: string,
): GeneCoordinates {
  const location = child(sequenceInterval, "Seq-loc") ?? sequenceInterval;
  const interval = child(location, "Seq-loc_int");
  const sequence = child(interval, "Seq-interval");
  const start = nullableNumber(text(sequence, "Seq-interval_from"));
  const end = nullableNumber(text(sequence, "Seq-interval_to"));

  if (start === null || end === null) {
    throw new Error("NCBI Gene coordinates are incomplete");
  }

  const sequenceId = child(sequence, "Seq-interval_id");
  const accession = firstText(sequenceId, ["Seq-id_accession"]) ?? fallbackAccession;
  const strandValue = attribute(
    child(sequence, "Seq-interval_strand")?.["Na-strand"] as XmlObject | null,
    "value",
  );

  return {
    accession,
    version: fallbackVersion,
    // NCBI Gene XML uses 0-based, inclusive coordinates.
    start: start + 1,
    end: end + 1,
    strand: strandValue === "minus" ? "minus" : "plus",
  };
}

function parseProtein(commentary: XmlObject): GeneProtein {
  const accession = requiredText(commentary, "Gene-commentary_accession");
  return {
    accession,
    version: requiredText(commentary, "Gene-commentary_version"),
    label: text(commentary, "Gene-commentary_label")?.trim() || accession,
  };
}

function parseTranscript(
  commentary: XmlObject,
  genomicAccession: string,
  genomicVersion: string,
): GeneTranscript {
  const accession = requiredText(commentary, "Gene-commentary_accession");

  const coordinateContainer = child(commentary, "Gene-commentary_genomic-coords");
  const coordinateLocation = child(coordinateContainer, "Seq-loc");
  const genomicCoordinates = children(
    child(coordinateLocation, "Seq-loc_mix"),
    "Seq-loc-mix",
  )
    .flatMap((mix) => children(mix, "Seq-loc"))
    .map((location) =>
      parseCoordinates(location, genomicAccession, genomicVersion),
    )
    .filter((coordinate): coordinate is GeneCoordinates => coordinate !== null);

  const productContainer = child(commentary, "Gene-commentary_products");
  const proteins = children(productContainer, "Gene-commentary")
    .filter((product) => typeValue(child(product, "Gene-commentary_type")) === "peptide")
    .map(parseProtein);

  return {
    accession,
    version: requiredText(commentary, "Gene-commentary_version"),
    label: text(commentary, "Gene-commentary_label")?.trim() || accession,
    genomicCoordinates,
    proteins,
  };
}

export function parseGeneInfo(props: ParseGeneInfoProps): GeneInfo {
  const { xml } = props;
  const parser = new XMLParser({
    ignoreAttributes: false,
    isArray: (name) =>
      name === "Entrezgene" ||
      name === "Gene-commentary",
  });
  const parsed = parser.parse(xml) as XmlObject;
  const record = asArray(
    child(parsed, "Entrezgene-Set")?.["Entrezgene"],
  )[0];

  if (!record) {
    throw new Error("NCBI Gene record not found");
  }

  const source = child(child(record, "Entrezgene_source"), "BioSource");
  const organism = child(child(source, "BioSource_org"), "Org-ref");
  const geneRef = child(record, "Entrezgene_gene");
  const geneReference = child(geneRef, "Gene-ref");
  const locus = child(record, "Entrezgene_locus");
  const genomic = children(locus, "Gene-commentary").find(
    (item) => typeValue(child(item, "Gene-commentary_type")) === "genomic",
  ) ?? children(locus, "Gene-commentary")[0];

  if (!genomic) {
    throw new Error("Genomic location not found in NCBI Gene record");
  }

  const accession = requiredText(genomic, "Gene-commentary_accession");

  const version = requiredText(genomic, "Gene-commentary_version");
  const genomicCoordinates = children(genomic, "Gene-commentary_seqs")
    .map((sequence) => parseCoordinates(sequence, accession, version))
    .find((coordinate): coordinate is GeneCoordinates => coordinate !== null);

  if (!genomicCoordinates) {
    throw new Error("Genomic coordinates not found in NCBI Gene record");
  }

  const transcripts = children(child(genomic, "Gene-commentary_products"), "Gene-commentary")
    .filter((item) => typeValue(child(item, "Gene-commentary_type")) === "mRNA")
    .map((item) => parseTranscript(item, accession, version));

  return {
    geneId: requiredText(
      child(child(record, "Entrezgene_track-info"), "Gene-track"),
      "Gene-track_geneid",
    ),
    locus: firstRequiredText(geneReference, ["Gene-ref_locus", "Gene-ref_locus-tag"]),
    description: firstRequiredText(
      geneReference,
      ["Gene-ref_desc", "Gene-ref_locus", "Gene-ref_locus-tag"],
    ),
    organism: requiredText(organism, "Org-ref_taxname"),
    taxId: requiredText(
      child(
        child(
          child(child(organism, "Org-ref_db"), "Dbtag"),
          "Dbtag_tag",
        ),
        "Object-id",
      ),
      "Object-id_id",
    ),
    chromosome:
      text(
        child(child(source, "BioSource_subtype"), "SubSource"),
        "SubSource_name",
      )?.trim() || accession,
    genomicCoordinates,
    transcripts,
    rawXml: xml,
  };
}
