export type FastaRecord = {
  id: string;
  description: string;
  header: string;
  sequence: string;
};

export type NcbiFastaHeader = {
  id: string;
  accession: string;
  version: string;
  /** 1-based inclusive coordinates, in ascending order. */
  start: number;
  end: number;
  strand: "plus" | "minus";
  description: string;
};

export type NcbiFastaRecord = NcbiFastaHeader & {
  sequence: string;
};

export interface ParseNcbiFastaHeaderProps {
  header: string;
}

/** Parse an NCBI nucleotide FASTA header, with or without the leading >. */
export function parseNcbiFastaHeader(
  props: ParseNcbiFastaHeaderProps,
): NcbiFastaHeader {
  const line = props.header.trim().replace(/^>/, "");
  if (!line || /[\r\n]/.test(line)) {
    throw new Error("Expected a single non-empty FASTA header");
  }

  const match = /^(\S+)(?:\s+(.*))?$/.exec(line);
  if (!match) {
    throw new Error("Invalid FASTA header");
  }

  const [, id, description] = match;
  if (!description) {
    throw new Error(`FASTA header description is empty: ${id}`);
  }
  const idMatch = /^([A-Za-z][A-Za-z0-9_]*?)(?:\.(\d+))?(?::(c?)(\d+)-(\d+))?$/.exec(id);
  if (!idMatch) {
    throw new Error(`Unsupported NCBI FASTA identifier: ${id}`);
  }

  const [, accession, version, complement, first, last] = idMatch;
  if (!version) {
    throw new Error(`FASTA accession version is missing: ${id}`);
  }
  const firstPosition = first === undefined ? null : Number(first);
  const lastPosition = last === undefined ? null : Number(last);
  if (firstPosition === null || lastPosition === null ||
      !Number.isSafeInteger(firstPosition) || !Number.isSafeInteger(lastPosition) ||
      firstPosition < 1 || lastPosition < 1) {
    throw new Error(`Invalid FASTA coordinates: ${id}`);
  }

  return {
    id,
    accession,
    version,
    start: Math.min(firstPosition, lastPosition),
    end: Math.max(firstPosition, lastPosition),
    strand: complement === "c" ? "minus" : "plus",
    description,
  };
}

export type ParseFastaOptions = {
  /**
   * Если true — одинаковые ID вызывают ошибку.
   * По умолчанию false.
   */
  rejectDuplicateIds?: boolean;
};

export interface ParseFastaProps {
  input: string;
  options?: ParseFastaOptions;
}

export function parseFasta(
  props: ParseFastaProps,
): FastaRecord[] {
  const { input, options = {} } = props;
  const {
    rejectDuplicateIds = false,
  } = options;

  const text = input.replace(/^\uFEFF/, "").trim();

  if (text.length === 0) {
    return [];
  }

  const lines = text.split(/\r?\n/);

  const records: FastaRecord[] = [];

  let currentHeader: string | null = null;
  let currentSequence: string[] = [];

  const ids = new Set<string>();

  function saveCurrentRecord(): void {
    if (currentHeader === null) {
      return;
    }

    const header = currentHeader.trim();

    if (header.length === 0) {
      throw new Error("FASTA header is empty");
    }

    const firstWhitespaceIndex = header.search(/\s/);

    const id =
      firstWhitespaceIndex === -1
        ? header
        : header.slice(0, firstWhitespaceIndex);

    const description =
      firstWhitespaceIndex === -1
        ? ""
        : header.slice(firstWhitespaceIndex).trim();

    if (!description) {
      throw new Error(`FASTA record "${id}" has an empty description`);
    }

    const sequence = currentSequence
      .join("")
      .replace(/\s/g, "");

    if (sequence.length === 0) {
      throw new Error(`FASTA record "${id}" has an empty sequence`);
    }

    if (rejectDuplicateIds && ids.has(id)) {
      throw new Error(`Duplicate FASTA ID: ${id}`);
    }

    ids.add(id);

    records.push({
      id,
      description,
      header,
      sequence,
    });
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // Игнорируем пустые строки
    if (line.length === 0) {
      continue;
    }

    if (line.startsWith(">")) {
      saveCurrentRecord();

      currentHeader = line.slice(1);
      currentSequence = [];

      continue;
    }

    if (currentHeader === null) {
      throw new Error(
        "FASTA sequence was found before the first header",
      );
    }

    currentSequence.push(line);
  }

  saveCurrentRecord();

  return records;
}
