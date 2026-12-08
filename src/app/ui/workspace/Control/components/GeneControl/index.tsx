import { useQuery } from "@tanstack/react-query";
import type { Project } from "../../../../../interface/project";
import styles from "./geneControl.module.css";
import { ApplicationAPI } from "../../../../../../api";
import type { GeneCoordinates } from "../../../../../../api/interfaces/api.ncbi";

interface GeneControlProps {
    title: string,
    taxon: string,
    id: string,
    genomicCoordinates: GeneCoordinates,
    project: Project
}

const GeneControl = ({title, taxon, id, genomicCoordinates, project}: GeneControlProps) => {
    const app = new ApplicationAPI();

    const fastaQuery = useQuery({
        queryKey: [
            "gene-fasta",
            genomicCoordinates.accession,
            genomicCoordinates.start,
            genomicCoordinates.end,
            genomicCoordinates.strand,
        ],
        queryFn: () => app.getFastaGene({
            id: genomicCoordinates.accession,
            seqStart: genomicCoordinates.start,
            seqStop: genomicCoordinates.end,
            strand: genomicCoordinates.strand,
        }),
        enabled: Boolean(genomicCoordinates.accession),
    });

    const Add = () => {
        if (!fastaQuery.data) {
            return;
        }

        project.update({
            ...project.current,
            data: {
                ...project.current.data,
                [id]: {
                    id: Number(id),
                    title: title,
                    taxon: taxon,
                    fasta: fastaQuery.data.sequence,
                },
            },
        });

    }
    
    return <>
        <div className={styles.geneControl}>
            <div className={styles.title}>
                {title}
            </div>
            <div className={styles.taxon}>
                {taxon}
            </div>
            <div className={styles.add}>
                <button onClick={Add} disabled={fastaQuery.isLoading || !fastaQuery.data}>
                    Добавить
                </button>
                {fastaQuery.isError && <div>{fastaQuery.error.message}</div>}
            </div>
        </div>
    </>
}

export default GeneControl;
