import assert from "node:assert/strict";
import { test } from "node:test";
import { ApplicationAPI } from "../src/api";

const organisms = [
  "Eleginops maclovinus",
  "Embiotoca jacksoni",
  "Engraulis encrasicolus",
  "Enoplosus armatus",
  "Entelurus aequoreus",
  "Epinephelus fuscoguttatus",
  "Epinephelus lanceolatus",
  "Epinephelus moara",
  "Erpetoichthys calabaricus",
  "Esox lucius",
  "Etheostoma cragini",
  "Etheostoma spectabile",
  "Eucyclogobius newberryi",
  "Eutrigla gurnardus",
  "Festucalex cinctus",
  "Fundulus heteroclitus",
  "Gadus chalcogrammus",
  "Gadus macrocephalus",
  "Gadus morhua",
  "Gasterosteus aculeatus",
  "Methanobacterium nebraskense",
  "Methanobacterium paludis",
  "Methanobacterium petrolearium",
] as const;

const api = new ApplicationAPI();

for (const organism of organisms) {
  test(`returns YjmC FASTA for ${organism}`, { concurrency: false }, async () => {
    const search = await api.searchGeneIDs({
      organism,
      gene: "YjmC OR oxidoreductase",
    });
    assert.ok(search.ids.length > 0, `${organism}: GeneID was not found`);

    let lastError: unknown = null;
    for (const geneID of search.ids) {
      try {
        const gene = await api.getGeneInfo({ geneID });
        const fasta = await api.getFastaGene({
          id: gene.genomicCoordinates.version
            ? `${gene.genomicCoordinates.accession}.${gene.genomicCoordinates.version}`
            : gene.genomicCoordinates.accession,
          seqStart: gene.genomicCoordinates.start,
          seqStop: gene.genomicCoordinates.end,
          strand: gene.genomicCoordinates.strand,
        });

        assert.equal(fasta.sequence.length > 0, true);
        assert.equal(fasta.accession, gene.genomicCoordinates.accession);
        return;
      } catch (error) {
        lastError = error;
      }
    }

    throw new Error(`${organism}: no usable gene record. ${String(lastError)}`);
  });
}
