import { useState } from "react";
import styles from "./style.module.css";
import Workspace from "./ui/workspace";
import type { ProjectInterface } from "./interface/project";
import Explorer from "./ui/explorer";


const App = () => {
    const [projects, setProjects] = useState<Array<ProjectInterface>>([
        {
            title: "Test Project #1",
            id: 0,
            data: {}
        },
        {
            title: "Test Project #2",
            id: 1,
            data: {}
        }
    ]);
    const [selectedProject, setSelectedProject] = useState<number>(0);

    const updateProject = (updatedProject: ProjectInterface) => {
    setProjects((prevProjects) =>
        prevProjects.map((item) =>
        item.id === selectedProject ? updatedProject : item
        )
    );
    };

    const project = {
        current: projects[selectedProject], // или projects.find(p => p.id === selectedProject)
        update: updateProject,
    };


    return <>
        <div className={styles.app}>
            <Explorer 
                projects={projects} 
                selectedProject={selectedProject} 
                setSelectedProject={setSelectedProject}
            />
            <Workspace project={project}/>
        </div>
    </>
}

export default App;