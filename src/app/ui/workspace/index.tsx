import styles from "./style.module.css";
import type { Project } from "../../interface/project";
import Tree from "./Tree";
import Control from "./Control";
import DataView from "./DataView";

interface WorkspaceProps {
  project: Project;
}

const Workspace = ({ project }: WorkspaceProps) => {
  return (
    <div className={styles.workspace}>
      <Control project={project} />
      <DataView project={project} />
      <Tree project={project} />
    </div>
  );
};

export default Workspace;
