import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { parseFasta, type FastaRecord } from "../../../../api/utils/fasta";
import type { Gene, Project } from "../../../interface/project";
import styles from "./style.module.css";

type Node = { name?: string; length?: string; children?: Node[] };

function geneToRecord(gene: Gene): FastaRecord {
  const originalName = gene.taxon || gene.title || `sequence_${gene.id}`;
  const id = originalName.trim().replace(/[^A-Za-z0-9_.-]+/g, "_");
  const sequence = gene.fasta
    .replace(/^>[^\n]*\n?/, "")
    .replace(/\s/g, "")
    .toUpperCase();

  if (!sequence) throw new Error(`Пустая последовательность: ${originalName}`);
  if (!/^[A-Z*-]+$/.test(sequence))
    throw new Error(`Недопустимые символы: ${originalName}`);

  return {
    id,
    description: gene.title || originalName,
    header: `${id} ${gene.title || originalName}`,
    sequence,
  };
}

function parseNewick(text: string): Node {
  const value = text.trim().replace(/;$/, "");
  const tokens = value
    .split(/([(),:])/)
    .map((token) => token.trim())
    .filter(Boolean);
  let position = 0;

  function readNode(): Node {
    const node: Node = {};

    if (tokens[position] === "(") {
      position += 1;
      node.children = [];
      while (true) {
        node.children.push(readNode());
        if (tokens[position] === ",") {
          position += 1;
          continue;
        }
        if (tokens[position] === ")") {
          position += 1;
          break;
        }
        throw new Error("Некорректный Newick: ожидалась запятая или скобка");
      }
    }

    if (tokens[position] && ![",", ")", ":"].includes(tokens[position]))
      node.name = tokens[position++];
    if (tokens[position] === ":") {
      position += 1;
      node.length = tokens[position++];
      if (!node.length || !Number.isFinite(Number(node.length)))
        throw new Error("Некорректная длина ветви");
    }
    return node;
  }

  if (!value.startsWith("(")) throw new Error("Newick должен начинаться с '('");
  return readNode();
}

function TreeSvg({ root }: { root: Node }): ReactElement {
  const leaves: Node[] = [];
  const collectLeaves = (node: Node) =>
    node.children ? node.children.forEach(collectLeaves) : leaves.push(node);
  collectLeaves(root);

  const rowHeight = 28;
  const height = Math.max(180, leaves.length * rowHeight + 20);
  const elements: ReactElement[] = [];
  let nextY = 20;

  const draw = (node: Node, x: number): number => {
    if (!node.children) {
      const y = nextY;
      nextY += rowHeight;
      elements.push(
        <text key={`leaf-${y}`} x={x + 8} y={y + 4}>
          {node.name || "?"}
        </text>,
      );
      return y;
    }

    const childY = node.children.map((child) => draw(child, x + 120));
    const middleY = (childY[0] + childY[childY.length - 1]) / 2;
    elements.push(
      <line
        key={`vertical-${x}-${middleY}`}
        x1={x}
        y1={childY[0]}
        x2={x}
        y2={childY[childY.length - 1]}
      />,
    );

    childY.forEach((y, index) => {
      elements.push(
        <line key={`horizontal-${x}-${y}`} x1={x} y1={y} x2={x + 120} y2={y} />,
      );
      const childLength = node.children?.[index].length;
      if (childLength)
        elements.push(
          <text
            key={`length-${x}-${y}`}
            x={x + 45}
            y={y - 4}
            className={styles.length}
          >
            {childLength}
          </text>,
        );
    });

    if (node.name)
      elements.push(
        <text
          key={`support-${x}-${middleY}`}
          x={x - 4}
          y={middleY - 5}
          textAnchor="end"
          className={styles.support}
        >
          {node.name}
        </text>,
      );
    return middleY;
  };

  draw(root, 20);
  return (
    <svg className={styles.tree} viewBox={`0 0 760 ${height}`}>
      {elements}
    </svg>
  );
}

export default function Tree({ project }: { project: Project }) {
  const genes = useMemo(
    () => Object.values(project.current.data),
    [project.current.data],
  );
  const records = useMemo(
    () =>
      genes.flatMap((gene) => {
        try {
          return [geneToRecord(gene)];
        } catch {
          return [];
        }
      }),
    [genes],
  );
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [alignment, setAlignment] = useState("");
  const [newick, setNewick] = useState("");
  const [bootstrap, setBootstrap] = useState(0);
  const [model, setModel] = useState<"wag" | "jtt">("wag");
  const [gamma, setGamma] = useState(true);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("Готово");
  const worker = useRef<Worker | null>(null);

  useEffect(() => {
    setSelectedIds(genes.map((gene) => gene.id));
    setAlignment("");
    setNewick("");
  }, [genes]);

  const selectedRecords = records.filter((record) =>
    selectedIds.some((id) => {
      const gene = genes.find((item) => item.id === id);
      return gene ? geneToRecord(gene).id === record.id : false;
    }),
  );

  const inputFasta = selectedRecords
    .map((record) => `>${record.header}\n${record.sequence}`)
    .join("\n");
  const tree = useMemo(() => {
    if (!newick) return null;
    try {
      return parseNewick(newick);
    } catch {
      return null;
    }
  }, [newick]);

  const runFastTree = (fasta: string, remoteAlignment: string) => {
    worker.current?.terminate();
    setAlignment("");
    setNewick("");
    setMessage("Проверка удалённого alignment…");
    const currentWorker = new Worker(
      new URL("./phylo.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.current = currentWorker;
    currentWorker.onmessage = (event) => {
      if (event.data.type === "progress") setMessage(event.data.message);
      if (event.data.type === "alignment") setAlignment(event.data.alignment);
      if (event.data.type === "success") {
        setAlignment(event.data.alignment);
        setNewick(event.data.newick);
        setMessage("Готово");
        currentWorker.terminate();
      }
      if (event.data.type === "error") {
        setMessage(`Ошибка: ${event.data.message}`);
        currentWorker.terminate();
      }
    };
    currentWorker.postMessage({
      type: "run",
      fasta,
      aligned: remoteAlignment,
      bootstrap,
      proteinModel: model,
      gamma,
    });
  };

  const runRemoteAlignment = async () => {
    if (!email.trim()) {
      setMessage("Для Remote mode укажите email для EMBL-EBI");
      return;
    }
    setMessage("Отправка FASTA в EMBL-EBI…");
    try {
      const body = new URLSearchParams({
        email: email.trim(),
        sequence: inputFasta,
        stype: "protein",
        format: "fasta",
        order: "input",
      });
      const submit = await fetch(
        "https://www.ebi.ac.uk/Tools/services/rest/mafft/run",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "text/plain",
          },
          body,
        },
      );
      if (!submit.ok) {
        const details = (await submit.text()).trim().replace(/\s+/g, " ");
        throw new Error(
          `EMBL-EBI submit HTTP ${submit.status}${details ? `: ${details.slice(0, 500)}` : ""}`,
        );
      }
      const jobId = (await submit.text()).trim();
      if (!jobId) throw new Error("EMBL-EBI не вернул ID задания");
      for (;;) {
        await new Promise((resolve) => window.setTimeout(resolve, 3000));
        const statusResponse = await fetch(
          `https://www.ebi.ac.uk/Tools/services/rest/mafft/status/${encodeURIComponent(jobId)}`,
        );
        const status = (await statusResponse.text()).trim();
        if (status === "FINISHED") break;
        if (status === "ERROR" || status === "FAILURE")
          throw new Error(`EMBL-EBI завершил задание со статусом ${status}`);
        setMessage(`EMBL-EBI: ${status || "ожидание"}…`);
      }
      const result = await fetch(
        `https://www.ebi.ac.uk/Tools/services/rest/mafft/result/${encodeURIComponent(jobId)}/aln-fasta`,
      );
      if (!result.ok) throw new Error(`EMBL-EBI result HTTP ${result.status}`);
      const remoteAlignment = (await result.text()).trim();
      if (!remoteAlignment.includes(">"))
        throw new Error("EMBL-EBI вернул пустой alignment");
      runFastTree(inputFasta, remoteAlignment);
    } catch (error) {
      setMessage(
        `Remote error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  const runAnalysis = () => {
    if (selectedRecords.length < 3) {
      setMessage("Выберите минимум 3 последовательности");
      return;
    }

    try {
      parseFasta({ input: inputFasta, options: { rejectDuplicateIds: true } });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
      return;
    }

    void runRemoteAlignment();
  };

  const download = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className={styles.page}>
      <section className={styles.section}>
        <h2>1. Последовательности проекта</h2>
        {genes.length === 0 && (
          <p>В текущем проекте нет последовательностей.</p>
        )}
        {genes.map((gene) => {
          const selected = selectedIds.includes(gene.id);
          const record = records.find((item) => {
            try {
              return item.id === geneToRecord(gene).id;
            } catch {
              return false;
            }
          });
          return (
            <label className={styles.sequence} key={gene.id}>
              <input
                type="checkbox"
                checked={selected}
                onChange={() =>
                  setSelectedIds((ids) =>
                    selected
                      ? ids.filter((id) => id !== gene.id)
                      : [...ids, gene.id],
                  )
                }
              />
              <span>{gene.taxon || gene.title || `Sequence ${gene.id}`}</span>
              <small>
                {record ? `${record.sequence.length} aa` : "ошибка"}
              </small>
            </label>
          );
        })}
        <div className={styles.buttons}>
          <button onClick={() => setSelectedIds(genes.map((gene) => gene.id))}>
            Выбрать все
          </button>
          <button onClick={() => setSelectedIds([])}>Очистить</button>
        </div>
      </section>

      <section className={styles.section}>
        <h2>2. Настройки</h2>
        <p>
          Выравнивание выполняется удалённо через EMBL-EBI MAFFT. FASTA будет
          отправлен на сервер EMBL-EBI.
        </p>
        <label>
          Email{" "}
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            placeholder="you@example.org"
          />
        </label>
        <label>
          Модель белка{" "}
          <select
            value={model}
            onChange={(event) => setModel(event.target.value as "wag" | "jtt")}
          >
            <option value="wag">WAG</option>
            <option value="jtt">JTT</option>
          </select>
        </label>
        <label>
          Bootstrap{" "}
          <select
            value={bootstrap}
            onChange={(event) => setBootstrap(Number(event.target.value))}
          >
            <option value="0">Нет</option>
            <option value="100">100</option>
            <option value="500">500</option>
            <option value="1000">1000</option>
          </select>
        </label>
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={gamma}
            onChange={(event) => setGamma(event.target.checked)}
          />{" "}
          Gamma correction
        </label>
        <button
          className={styles.run}
          disabled={selectedRecords.length < 3}
          onClick={runAnalysis}
        >
          Запустить анализ
        </button>
        <p className={styles.message}>{message}</p>
      </section>

      <section className={styles.section}>
        <h2>3. Результаты</h2>
        {alignment && (
          <div>
            <h3>Выравнивание</h3>
            <pre>{alignment}</pre>
            <button onClick={() => download("aligned.fasta", alignment)}>
              Скачать aligned.fasta
            </button>
          </div>
        )}
        {newick && (
          <div>
            <h3>Дерево</h3>
            <textarea
              className={styles.newick}
              value={newick}
              onChange={(event) => setNewick(event.target.value)}
            />
            <div className={styles.treeBox}>
              {tree ? <TreeSvg root={tree} /> : <p>Ошибка формата Newick</p>}
            </div>
            <button onClick={() => download("tree.nwk", newick)}>
              Скачать tree.nwk
            </button>
          </div>
        )}
        {!alignment && !newick && (
          <p>Здесь появятся выравнивание и дерево после запуска.</p>
        )}
      </section>
    </main>
  );
}
