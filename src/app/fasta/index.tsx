import { useState } from "react";
import styles from "./style.module.css";
const Fasta = () => {
    const [value, setValue] = useState(">example\nMKTAYIAKQRQISFVKSHFSRQ");
    return <div className={styles.fasta}><textarea value={value} onChange={(event) => setValue(event.target.value)} /><p>Use the Tree workspace for local MAFFT/WASM analysis.</p></div>;
}

export default Fasta;
