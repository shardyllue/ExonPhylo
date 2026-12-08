import styles from "./window.module.css";
import { isChildrenEmpty } from "./utils";
import type { ReactNode } from "react";

interface WindowProps {
    onExit: () => void;
    children: ReactNode;
}

const Window = ({onExit, children}: WindowProps) => {
    if (isChildrenEmpty(children)) {
        return null;
    }


    return <>
        <div className={styles.window}>
            <div className={styles.header}>
                <button onClick={onExit}>X</button>
            </div>
            <div className={styles.container}>
                {children}
            </div>
        </div>
    </>
}

export default Window;