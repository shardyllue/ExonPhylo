import type { Project } from "../../../interface/project";
import styles from "./dataView.module.css";

interface DataViewProps {
    project: Project
}

const DataView = ({project} : DataViewProps) => {
    const copyFasta = async (taxon: string, fasta: string) => {

        await navigator.clipboard.writeText(`>${taxon.replace(" ", "_")}\n${fasta}`);
    }


    return <>
        <div className={styles.dataview}>
            <div className={styles.control}>
                <button>Copy All</button>
            </div>
            <div>
                {Object.entries(project.current.data).map(
                    ([key, value]) => (
                        <div key={key}>
                            <div>
                                {value.title}
                            </div>
                            <div>
                                <button onClick={() => copyFasta(value.taxon, value.fasta)}>Копировать Fasta</button>
                            </div>
                        </div>
                    )
                )}
            </div>
        </div>
    </>
}


export default DataView;
