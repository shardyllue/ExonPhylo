import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import styles from "./createOne.module.css";
import { ApplicationAPI } from "../../../../../api";
import GeneControl from "../components/GeneControl";
import type { Project } from "../../../../interface/project";


interface CreateOneProps{
    project: Project
}

const CreateOne = ({project} : CreateOneProps) => {
    const [organism, setOrganism] = useState("Hemibagrus wyckioides");
    const [gene, setGene] = useState("YjmC");
    const app = new ApplicationAPI();

    const normalizedOrganism = organism.trim();
    const normalizedGene = gene.trim();


    const taxonQuery = useQuery({
        queryKey: ["taxon", normalizedOrganism],
        queryFn: () => app.getTaxonomy({
            organism: normalizedOrganism
        }),
        enabled: Boolean(normalizedOrganism)
    })

    const geneIDsQuery = useQuery({
        queryKey: ["gene-ids", normalizedOrganism, normalizedGene],
        queryFn: () => app.searchGeneIDs({
            organism: normalizedOrganism,
            gene: normalizedGene,
            retmax: 20,
        }),
        enabled: Boolean(normalizedOrganism && normalizedGene),
    });

    const geneInfoQuery = useQuery({
        queryKey: ["gene-info", geneIDsQuery.data?.ids ?? []],
        queryFn: () => app.getGenesInfo({
            geneIDs: geneIDsQuery.data?.ids ?? [],
            concurrency: 2,
        }),
        enabled: Boolean(geneIDsQuery.data?.ids.length),
    });

    useEffect(() => {
        if (geneIDsQuery.isSuccess) {
            console.group("NCBI Gene search result");
            console.log("Organism:", normalizedOrganism);
            console.log("Gene:", normalizedGene);
            console.log("Found GeneIDs:", geneIDsQuery.data.ids);
            console.log("Search response:", geneIDsQuery.data);
            console.groupEnd();
        }
    }, [
        geneIDsQuery.data,
        geneIDsQuery.isSuccess,
        normalizedGene,
        normalizedOrganism,
    ]);

    useEffect(() => {
        if (geneInfoQuery.isSuccess) {
            console.group("NCBI Gene information");
            console.log("Received genes:", geneInfoQuery.data.length);
            console.log("GeneInfo[]:", geneInfoQuery.data);
            console.table(
                geneInfoQuery.data.map((item) => ({
                    geneId: item.geneId,
                    locus: item.locus,
                    organism: item.organism,
                    accession: item.genomicCoordinates.accession,
                    start: item.genomicCoordinates.start,
                    end: item.genomicCoordinates.end,
                    strand: item.genomicCoordinates.strand,
                    transcripts: item.transcripts.length,
                })),
            );
            console.groupEnd();
        }
    }, [geneInfoQuery.data, geneInfoQuery.isSuccess]);

    const isLoading = geneIDsQuery.isLoading || geneInfoQuery.isLoading;
    const error = taxonQuery.error ?? geneIDsQuery.error ?? geneInfoQuery.error;


    return <>
        <div className={styles.createOne}>
            <div className={styles.input}>
                <input
                    type="text"
                    placeholder="organism"
                    value={organism}
                    onChange={(event) => setOrganism(event.target.value)}
                />
                <input
                    type="text"
                    placeholder="gene"
                    value={gene}
                    onChange={(event) => setGene(event.target.value)}
                />
            </div>
            <div className={styles.selectData}>
                {(isLoading || taxonQuery.isLoading) && <div>Loading...</div>}
                {error instanceof Error && <div>{error.message}</div>}
                {geneInfoQuery.data?.map((gene, index) => (
                    <GeneControl 
                        key={gene.geneId}
                        project={project} 
                        title={gene.locus} 
                        taxon={taxonQuery.data
                            ? `${taxonQuery.data.scientificName} · ${taxonQuery.data.className} · ${taxonQuery.data.order}${index+1}`
                            : "Taxonomy is loading..."}
                        id={gene.geneId}
                        genomicCoordinates={gene.genomicCoordinates}
                    />
                ))}
            </div>
        </div>
    </>
}

export default CreateOne;
