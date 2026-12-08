import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseFasta, parseNcbiFastaHeader } from "../src/api/utils/fasta";

test("parses an NCBI reverse-strand FASTA header", () => {
  assert.deepEqual(
    parseNcbiFastaHeader({
      header: ">NC_080723.1:c9799720-9785130 Hemibagrus wyckioides isolate EC202008001 linkage group LG14, SWU_Hwy_1.0, whole genome sequence",
    }),
    {
      id: "NC_080723.1:c9799720-9785130",
      accession: "NC_080723",
      version: "1",
      start: 9785130,
      end: 9799720,
      strand: "minus",
      description: "Hemibagrus wyckioides isolate EC202008001 linkage group LG14, SWU_Hwy_1.0, whole genome sequence",
    },
  );
});

test("parses forward coordinates and IDs without coordinates", () => {
  assert.equal(parseNcbiFastaHeader({ header: "NC_080723.1:1-10 example" }).strand, "plus");
  assert.throws(() => parseNcbiFastaHeader({ header: "NC_080723.1 example" }));
  assert.throws(() => parseNcbiFastaHeader({ header: "NC_080723 example" }));
});

test("works with existing FASTA records and rejects invalid headers", () => {
  const [record] = parseFasta({ input: ">NC_080723.1:1-4 example\nACGT\n" });
  assert.equal(parseNcbiFastaHeader({ header: record.header }).start, 1);
  assert.throws(() => parseNcbiFastaHeader({ header: ">NC_080723.1:0-4 example" }));
  assert.throws(() => parseNcbiFastaHeader({ header: ">NC_080723.1\nACGT" }));
});
