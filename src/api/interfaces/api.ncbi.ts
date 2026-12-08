export interface RawSearchGeneIDsResponse {
  header: {
    type: 'esearch';
    version: string;
  };
  esearchresult: {
    count: string;
    retmax: string;
    retstart: string;
    idlist: string[];
    translationset: Array<{ from: string; to: string }>;
    translationstack: Array<Record<string, unknown> | string>;
    querytranslation: string;
  };
}

export interface SearchGeneIDsProps {
  organism: string;
  gene: string;
  retmax?: number;
}

export interface GetTaxonomyProps {
  organism: string;
}

export interface TaxonomyInfo {
  taxId: string;
  scientificName: string;
  className: string;
  order: string;
  rawXml: string;
}

export interface RawTaxonomySearchResponse {
  esearchresult: {
    count: string;
    idlist: string[];
  };
}

export interface GetGeneInfoProps {
  geneID: string;
}

export interface GetGenesInfoProps {
  geneIDs: string[];
  /** Maximum number of simultaneous NCBI requests. Defaults to 2. */
  concurrency?: number;
}

export interface GetFastaGeneProps {
  id: string;
  seqStart: number;
  seqStop: number;
  strand: GeneStrand;
}

export type GeneStrand = "plus" | "minus";

export interface GeneCoordinates {
  accession: string;
  version: string;
  /** Coordinates are converted from NCBI's 0-based XML values to 1-based inclusive values. */
  start: number;
  end: number;
  strand: GeneStrand;
}

export interface GeneProtein {
  accession: string;
  version: string;
  label: string;
}

export interface GeneTranscript {
  accession: string;
  version: string;
  label: string;
  genomicCoordinates: GeneCoordinates[];
  proteins: GeneProtein[];
}

export interface GeneInfo {
  geneId: string;
  locus: string;
  description: string;
  organism: string;
  taxId: string;
  chromosome: string;
  genomicCoordinates: GeneCoordinates;
  transcripts: GeneTranscript[];
  /** Original NCBI XML response, preserved for fields not normalized above. */
  rawXml: string;
}
