export interface Gene {
    id: number
    title: string
    taxon: string
    fasta: string
}

export interface ProjectInterface {
    title: string,
    id: number,
    data: Record<string, Gene>
}


export interface Project {
    current: ProjectInterface,
    update: (project: ProjectInterface) => void,
}
