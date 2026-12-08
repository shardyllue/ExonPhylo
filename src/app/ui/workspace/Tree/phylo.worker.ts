import Aioli from "@biowasm/aioli";

type Request = {
  type: "run";
  fasta: string;
  bootstrap: number;
  proteinModel: "wag" | "jtt";
  gamma: boolean;
  aligned: string;
};

type CommandResult = string | { stdout: string; stderr?: string };

type ProgressStage =
  | "validating"
  | "initializing"
  | "aligning"
  | "checking-alignment"
  | "building-tree"
  | "newick";

type WorkerMessage =
  | { type: "progress"; stage: ProgressStage; message: string }
  | { type: "alignment"; alignment: string }
  | { type: "success"; alignment: string; newick: string }
  | { type: "error"; message: string };

// FastTree remains local in the browser. Alignment is produced remotely by
// EMBL-EBI MAFFT and passed to this worker after the client validates it.
const tools = new Aioli([
  { tool: "fasttree", version: "2.2.0", loading: "lazy" },
], { printInterleaved: false });

function output(result: CommandResult): string {
  return typeof result === "string" ? result : result.stdout;
}

function errorOutput(result: CommandResult): string {
  return typeof result === "string" ? "" : result.stderr || "";
}

function send(message: WorkerMessage): void {
  self.postMessage(message);
}

function parseFastaStrict(text: string): Array<{ id: string; sequence: string }> {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r/g, "").trim();
  if (!normalized) throw new Error("FASTA пуст");
  if (!normalized.startsWith(">")) throw new Error("FASTA должен начинаться с '>'");

  const records: Array<{ id: string; sequence: string }> = [];
  const seen = new Set<string>();
  let current: { id: string; sequenceParts: string[] } | null = null;

  const save = () => {
    if (!current) return;
    const sequence = current.sequenceParts.join("").replace(/\s/g, "").toUpperCase();
    if (!sequence) throw new Error(`Пустая последовательность: ${current.id}`);
    if (!/^[ABCDEFGHIKLMNPQRSTVWXYZJUO*-]+$/.test(sequence)) {
      throw new Error(`Недопустимые аминокислотные символы: ${current.id}`);
    }
    records.push({ id: current.id, sequence });
  };

  for (const rawLine of normalized.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith(">")) {
      save();
      const header = line.slice(1).trim();
      const id = header.split(/\s+/)[0];
      if (!id) throw new Error("Пустой FASTA-заголовок");
      if (seen.has(id)) throw new Error(`Повторяющийся FASTA ID: ${id}`);
      seen.add(id);
      current = { id, sequenceParts: [] };
    } else {
      if (!current) throw new Error("Последовательность найдена до FASTA-заголовка");
      current.sequenceParts.push(line);
    }
  }
  save();
  if (records.length < 2) throw new Error("Нужно минимум 2 последовательности");
  return records;
}

function validateAlignment(alignment: string, input: Array<{ id: string }>): void {
  const records = parseFastaStrict(alignment);
  if (records.length !== input.length) {
    throw new Error(`Alignment содержит ${records.length} записей вместо ${input.length}`);
  }

  const inputIds = new Set(input.map(record => record.id));
  const alignmentIds = new Set(records.map(record => record.id));
  for (const id of inputIds) {
    if (!alignmentIds.has(id)) throw new Error(`В alignment отсутствует последовательность: ${id}`);
  }

  const length = records[0].sequence.length;
  if (length === 0) throw new Error("Alignment содержит пустую последовательность");
  if (records.some(record => record.sequence.length !== length)) {
    throw new Error("Выровненные последовательности имеют разную длину");
  }
  if (records.some(record => !/^[ABCDEFGHIKLMNPQRSTVWXYZJUO*-]+$/.test(record.sequence))) {
    throw new Error("Alignment содержит недопустимые символы");
  }
}

function extractNewick(result: CommandResult): string {
  const raw = output(result);
  const start = raw.indexOf("(");
  const end = raw.lastIndexOf(";");
  if (start < 0 || end <= start) {
    const details = errorOutput(result);
    throw new Error(`FastTree не вернул Newick${details ? `: ${details}` : ""}`);
  }
  return raw.slice(start, end + 1).trim();
}

self.onmessage = async (event: MessageEvent<Request>) => {
  if (event.data.type !== "run") return;
  const id = Date.now().toString(36);
  const aligned = `aligned-${id}.fasta`;

  try {
    send({ type: "progress", stage: "validating", message: "Проверка FASTA" });
    const inputRecords = parseFastaStrict(event.data.fasta);

    send({ type: "progress", stage: "initializing", message: "Инициализация FastTree WASM" });
    const cli = await tools;
    const alignment = event.data.aligned.trim();

    await cli.mount({ name: aligned, data: alignment });

    send({ type: "progress", stage: "checking-alignment", message: "Проверка alignment" });
    validateAlignment(alignment, inputRecords);
    send({ type: "alignment", alignment });

    send({ type: "progress", stage: "building-tree", message: "FastTree строит дерево" });
    const args: string[] = [];
    if (event.data.proteinModel === "wag") args.push("-wag");
    // FastTree uses its default protein model for the non-WAG option.
    if (event.data.gamma) args.push("-gamma");
    if (event.data.bootstrap > 0) args.push("-boot", String(event.data.bootstrap));
    const treeResult = await cli.exec("fasttree", [...args, aligned]);

    send({ type: "progress", stage: "newick", message: "Получение Newick" });
    const newick = extractNewick(treeResult);
    send({ type: "success", alignment, newick });
  } catch (error) {
    send({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
};

export {};
