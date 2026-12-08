import { useState } from "react";
import styles from "./control.module.css";
import Window from "./components/Window";
import CreateOne from "./CreateOne";
import type { Project } from "../../../interface/project";

enum ActionEnum {
    nothing,
    createOne,
    createGroup,
}

interface ControlProps {
    project: Project,
}

const Control = ({project}: ControlProps) => {
    const [action, setAction] = useState(ActionEnum.nothing);

    const getAction = (action: ActionEnum) => {
        switch (action) {
            case ActionEnum.nothing:
                return <></>;
            case ActionEnum.createOne:
                return <><CreateOne project={project}/></>;
            case ActionEnum.createGroup:
                return <>CreateGroup</>;
            default:
                return <></>;
        }
    }

    return <>
        <div className={styles.control}>
            <div className={styles.panel}>
                <button 
                    onClick={() => setAction(ActionEnum.createOne)} 
                >
                    Добавить
                </button>
                <button 
                    onClick={() => setAction(ActionEnum.createGroup)} 
                >
                    Добавить группу
                </button>
            </div>
            <div className={styles.container}>
                <Window onExit={() => setAction(ActionEnum.nothing)}>
                    {getAction(action)}
                </Window>
            </div>
        </div>
    </>
}


export default Control;