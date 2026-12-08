import styles from "./gene.module.css";

interface GeneProps {
    title: string
}

const Gene = (props: GeneProps) => {
    return <>
        <div className={styles.gene}>
            {props.title}
        </div>
    </>
}

export default Gene;